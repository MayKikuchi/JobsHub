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


def add_resume(client: TestClient, name: str = "Main", **changes: object) -> int:
    body = {"name": name, "data": RESUME.model_copy(update=changes).model_dump()}
    response = client.post("/api/resumes", json=body)
    assert response.status_code == 201, response.text
    return response.json()["id"]


def test_tex_escape_handles_special_characters() -> None:
    assert tex_escape("R&D 100% $5 #1 a_b {x} ~ ^ \\") == (
        r"R\&D 100\% \$5 \#1 a\_b \{x\} \textasciitilde{} \textasciicircum{} \textbackslash{}"
    )


def test_generate_requires_a_resume(client: TestClient, fake_ai: list[str]) -> None:
    job_id = make_job(client)
    response = client.post(f"/api/jobs/{job_id}/documents")
    assert response.status_code == 400
    assert "Upload or make a resume" in response.json()["detail"]


def test_missing_api_key_is_a_clear_error(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(ai.settings, "anthropic_api_key", None)
    add_resume(client)
    response = client.post(f"/api/jobs/{make_job(client)}/documents")
    assert response.status_code == 503
    assert "ANTHROPIC_API_KEY" in response.json()["detail"]


@needs_tectonic
def test_generate_renders_all_files_and_zip(client: TestClient, fake_ai: list[str]) -> None:
    add_resume(client)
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
    add_resume(client)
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


def test_generate_uses_default_or_picked_resume(
    client: TestClient, monkeypatch: pytest.MonkeyPatch, make_client
) -> None:
    used: list[str] = []

    def tailor_documents(**kwargs: object) -> TailoredDocuments:
        used.append(kwargs["master"].summary)  # type: ignore[attr-defined]
        return TAILORED

    monkeypatch.setattr(ai, "tailor_documents", tailor_documents)
    monkeypatch.setattr("app.routers.documents._render_files", lambda *a: {})
    add_resume(client, "Backend", summary="Backend summary")  # first = default
    frontend = add_resume(client, "Frontend", summary="Frontend summary")
    job_id = make_job(client)

    assert client.post(f"/api/jobs/{job_id}/documents").status_code == 200
    body = {"resume_id": frontend}
    assert client.post(f"/api/jobs/{job_id}/documents", json=body).status_code == 200
    assert used == ["Backend summary", "Frontend summary"]

    other = make_client("other")
    other_job = make_job(other)
    response = other.post(f"/api/jobs/{other_job}/documents", json=body)
    assert response.status_code == 404  # can't tailor from someone else's resume


PROMOTED = RESUME.model_copy(
    update={
        "experience": [
            RESUME.experience[0].model_copy(
                update={"progression": "Associate SE (Jul 2021) → SE I (Feb 2022)"}
            )
        ]
    }
)


def test_old_resume_data_without_progression_still_loads() -> None:
    data = RESUME.model_dump()
    del data["experience"][0]["progression"]  # stored before the field existed
    assert ResumeData.model_validate(data).experience[0].progression == ""


def test_progression_shown_with_location_in_docx() -> None:
    from app.documents import render_resume_docx

    d = docx.Document(io.BytesIO(render_resume_docx(PROMOTED)))
    texts = [p.text for p in d.paragraphs]
    assert "Vancouver, BC · Associate SE (Jul 2021) → SE I (Feb 2022)" in texts


@needs_tectonic
def test_progression_shown_with_location_in_pdf() -> None:
    from app.documents import compile_pdf, render_resume_tex

    pdf = compile_pdf(render_resume_tex(PROMOTED))
    text = PdfReader(io.BytesIO(pdf)).pages[0].extract_text()
    assert "Vancouver, BC · Associate SE (Jul 2021) → SE I (Feb 2022)" in text
    assert "• Associate SE" not in text  # not a bullet
