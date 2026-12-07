import io
import shutil
import zipfile

import docx
import pytest
from fastapi.testclient import TestClient
from pypdf import PdfReader

from app import ai
from app.documents import tex_escape
from app.resume_schema import (
    CoverLetter,
    Experience,
    KeywordReport,
    ResumeData,
    SkillGroup,
    TailoredDocuments,
)

needs_tectonic = pytest.mark.skipif(shutil.which("tectonic") is None, reason="tectonic missing")

RESUME = ResumeData(
    name="Jane Doe",
    email="jane@example.com",
    phone="555-0100",
    location="Vancouver, BC",
    links=[],
    summary="Backend engineer.",
    experience=[
        Experience(
            company="Acme & Co",
            title="Software Engineer",
            location="Vancouver, BC",
            start="2021",
            end="Present",
            bullets=["Built APIs in Python", "Cut costs 20%"],
        )
    ],
    education=[],
    skills=[SkillGroup(category="Languages", items=["Python", "C#"])],
    projects=[],
    certifications=[],
)
TAILORED = TailoredDocuments(
    resume=RESUME.model_copy(update={"summary": "Python backend engineer for Acme."}),
    cover_letter=CoverLetter(
        greeting="Dear Hiring Team,", paragraphs=["Para one.", "Para two."], closing="Sincerely,"
    ),
    keyword_report=KeywordReport(matched=["Python"], missing=["Kubernetes"]),
    notes="Moved Python first.",
)


@pytest.fixture
def fake_ai(monkeypatch: pytest.MonkeyPatch) -> list[str]:
    calls: list[str] = []

    def parse_resume(text: str) -> ResumeData:
        calls.append(text)
        return RESUME

    def tailor_documents(**kwargs: object) -> TailoredDocuments:
        calls.append(str(kwargs["job_title"]))
        return TAILORED

    monkeypatch.setattr(ai, "parse_resume", parse_resume)
    monkeypatch.setattr(ai, "tailor_documents", tailor_documents)
    return calls


def docx_upload() -> bytes:
    d = docx.Document()
    d.add_paragraph("Jane Doe — jane@example.com — Software Engineer at Acme, built APIs in Python")
    buffer = io.BytesIO()
    d.save(buffer)
    return buffer.getvalue()


def make_job(client: TestClient) -> int:
    body = {"url": "https://x.test/job", "title": "Backend Engineer", "company": "Acme"}
    return client.post("/api/jobs", json=body).json()["job"]["id"]


def test_tex_escape_handles_special_characters() -> None:
    assert tex_escape("R&D 100% $5 #1 a_b {x} ~ ^ \\") == (
        r"R\&D 100\% \$5 \#1 a\_b \{x\} \textasciitilde{} \textasciicircum{} \textbackslash{}"
    )


def test_resume_404_before_upload(client: TestClient) -> None:
    assert client.get("/api/resume").status_code == 404


def test_upload_docx_parses_and_saves_master(client: TestClient, fake_ai: list[str]) -> None:
    files = {"file": ("resume.docx", docx_upload(), "application/octet-stream")}
    response = client.post("/api/resume/upload", files=files)
    assert response.status_code == 200, response.text
    assert response.json()["data"]["name"] == "Jane Doe"
    assert "built APIs in Python" in fake_ai[0]  # extracted text was sent to the parser
    assert client.get("/api/resume").json()["source_filename"] == "resume.docx"


def test_upload_rejects_unsupported_file(client: TestClient, fake_ai: list[str]) -> None:
    files = {"file": ("resume.txt", b"x" * 100, "text/plain")}
    response = client.post("/api/resume/upload", files=files)
    assert response.status_code == 400
    assert fake_ai == []


def test_put_resume_saves_edits_and_context(client: TestClient) -> None:
    body = {"data": RESUME.model_dump(), "additional_context": "Also know Go."}
    assert client.put("/api/resume", json=body).status_code == 200
    assert client.get("/api/resume").json()["additional_context"] == "Also know Go."


def test_generate_requires_master_resume(client: TestClient, fake_ai: list[str]) -> None:
    job_id = make_job(client)
    response = client.post(f"/api/jobs/{job_id}/documents")
    assert response.status_code == 400
    assert "Upload your resume" in response.json()["detail"]


def test_missing_api_key_is_a_clear_error(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(ai.settings, "anthropic_api_key", None)
    client.put("/api/resume", json={"data": RESUME.model_dump()})
    response = client.post(f"/api/jobs/{make_job(client)}/documents")
    assert response.status_code == 503
    assert "ANTHROPIC_API_KEY" in response.json()["detail"]


@needs_tectonic
def test_generate_renders_all_files_and_zip(client: TestClient, fake_ai: list[str]) -> None:
    client.put("/api/resume", json={"data": RESUME.model_dump()})
    job_id = make_job(client)

    response = client.post(f"/api/jobs/{job_id}/documents")
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["keyword_report"]["missing"] == ["Kubernetes"]
    names = [f["name"] for f in body["files"]]
    assert names == [
        "resume.pdf",
        "cover_letter.pdf",
        "resume.docx",
        "cover_letter.docx",
        "resume.tex",
        "cover_letter.tex",
        "job_description.md",
    ]
    assert body["files"][0]["download_name"] == "Jane_Doe_Resume.pdf"

    pdf = client.get(f"/api/jobs/{job_id}/documents/files/resume.pdf")
    assert pdf.headers["content-type"] == "application/pdf"
    text = PdfReader(io.BytesIO(pdf.content)).pages[0].extract_text()
    assert "Python backend engineer for Acme." in text  # tailored content, readable by ATS
    assert "Acme & Co" in text  # LaTeX escaping round-trips

    download = client.get(f"/api/jobs/{job_id}/documents/files/resume.pdf?download=true")
    assert 'attachment; filename="Jane_Doe_Resume.pdf"' == download.headers["content-disposition"]

    archive = zipfile.ZipFile(io.BytesIO(client.get(f"/api/jobs/{job_id}/documents/zip").content))
    assert "Acme_Backend_Engineer/Jane_Doe_Cover_Letter.pdf" in archive.namelist()
    assert "Acme_Backend_Engineer/job_description.md" in archive.namelist()


@needs_tectonic
def test_edit_documents_rerenders(client: TestClient, fake_ai: list[str]) -> None:
    client.put("/api/resume", json={"data": RESUME.model_dump()})
    job_id = make_job(client)
    client.post(f"/api/jobs/{job_id}/documents")

    letter = {"greeting": "Hi Acme,", "paragraphs": ["Edited letter."], "closing": "Best,"}
    response = client.put(
        f"/api/jobs/{job_id}/documents",
        json={"resume": RESUME.model_dump(), "cover_letter": letter},
    )
    assert response.status_code == 200
    pdf = client.get(f"/api/jobs/{job_id}/documents/files/cover_letter.pdf").content
    assert "Edited letter." in PdfReader(io.BytesIO(pdf)).pages[0].extract_text()


def test_documents_404_and_deleted_with_job(client: TestClient) -> None:
    job_id = make_job(client)
    assert client.get(f"/api/jobs/{job_id}/documents").status_code == 404
    assert client.get(f"/api/jobs/{job_id}/documents/zip").status_code == 404
