from collections.abc import Callable

import pytest
from fastapi.testclient import TestClient

from app import ai
from app.documents import compile_pdf, render_resume_tex
from tests.test_documents import (
    RESUME,
    TAILORED,
    add_resume,
    docx_upload,
    fake_ai,
    make_job,
    needs_tectonic,
)

__all__ = ["fake_ai"]  # fixture re-used from test_documents


def summaries(client: TestClient) -> list[tuple[str, bool]]:
    return [(r["name"], r["is_default"]) for r in client.get("/api/resumes").json()]


def test_no_resumes_at_first(client: TestClient) -> None:
    assert client.get("/api/resumes").json() == []


def test_first_resume_is_default_and_later_ones_are_not(client: TestClient) -> None:
    add_resume(client, "Backend")
    add_resume(client, "Frontend")
    assert summaries(client) == [("Backend", True), ("Frontend", False)]


def test_create_validates_name(client: TestClient) -> None:
    response = client.post("/api/resumes", json={"name": "  ", "data": RESUME.model_dump()})
    assert response.status_code == 422


def test_get_and_update_resume(client: TestClient) -> None:
    resume_id = add_resume(client)
    body = {"name": "Renamed", "additional_context": "Also know Go."}
    response = client.patch(f"/api/resumes/{resume_id}", json=body)
    assert response.status_code == 200
    got = client.get(f"/api/resumes/{resume_id}").json()
    assert got["name"] == "Renamed"
    assert got["additional_context"] == "Also know Go."
    assert got["data"]["name"] == "Jane Doe"  # untouched fields are kept


def test_set_default_moves_the_flag(client: TestClient) -> None:
    add_resume(client, "Backend")
    frontend = add_resume(client, "Frontend")
    assert client.post(f"/api/resumes/{frontend}/default").json()["is_default"] is True
    assert summaries(client) == [("Frontend", True), ("Backend", False)]


def test_deleting_the_default_promotes_another(client: TestClient) -> None:
    backend = add_resume(client, "Backend")
    add_resume(client, "Frontend")
    assert client.delete(f"/api/resumes/{backend}").status_code == 204
    assert summaries(client) == [("Frontend", True)]


def test_upload_adds_a_resume_named_after_the_file(client: TestClient, fake_ai: list[str]) -> None:
    add_resume(client, "Existing")
    files = {"file": ("Jane Resume.docx", docx_upload(), "application/octet-stream")}
    response = client.post("/api/resumes/upload", files=files)
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["name"] == "Jane Resume"
    assert body["source_filename"] == "Jane Resume.docx"
    assert body["is_default"] is False
    assert "built APIs in Python" in fake_ai[0]  # extracted text was sent to the parser


def test_upload_uses_given_name(client: TestClient, fake_ai: list[str]) -> None:
    files = {"file": ("r.docx", docx_upload(), "application/octet-stream")}
    response = client.post("/api/resumes/upload", files=files, data={"name": "Backend"})
    assert response.json()["name"] == "Backend"
    assert response.json()["is_default"] is True


def test_upload_rejects_unsupported_file(client: TestClient, fake_ai: list[str]) -> None:
    files = {"file": ("resume.txt", b"x" * 100, "text/plain")}
    assert client.post("/api/resumes/upload", files=files).status_code == 400
    assert fake_ai == []


@needs_tectonic
def test_preview_unsaved_resume(client: TestClient) -> None:
    response = client.post("/api/resumes/preview.pdf", json=RESUME.model_dump())
    assert response.status_code == 200
    assert response.headers["content-type"] == "application/pdf"


@pytest.mark.parametrize(
    ("method", "suffix"),
    [
        ("GET", ""),
        ("PATCH", ""),
        ("DELETE", ""),
        ("POST", "/default"),
        ("GET", "/preview.pdf"),
        ("GET", "/original"),
        ("POST", "/convert"),
    ],
)
def test_other_users_resumes_are_not_found(
    client: TestClient, make_client: Callable[[str], TestClient], method: str, suffix: str
) -> None:
    resume_id = add_resume(client)
    other = make_client("other")
    kwargs = {"json": {"name": "Mine now"}} if method == "PATCH" else {}
    response = other.request(method, f"/api/resumes/{resume_id}{suffix}", **kwargs)
    assert response.status_code == 404
    assert other.get("/api/resumes").json() == []
    assert summaries(client) == [("Main", True)]  # unchanged


def upload_as_is(client: TestClient, filename: str, content: bytes) -> dict:
    files = {"file": (filename, content, "application/octet-stream")}
    response = client.post("/api/resumes/upload", files=files, data={"parse": "false"})
    assert response.status_code == 201, response.text
    return response.json()


def test_upload_as_is_skips_claude_and_keeps_the_file(
    client: TestClient, fake_ai: list[str]
) -> None:
    content = docx_upload()
    body = upload_as_is(client, "Mine.docx", content)
    assert fake_ai == []  # nothing sent to Claude
    assert body["parsed"] is False
    assert body["data"] is None
    assert body["original_media_type"].endswith("wordprocessingml.document")

    original = client.get(f"/api/resumes/{body['id']}/original?download=true")
    assert original.content == content  # byte for byte
    assert original.headers["content-disposition"] == 'attachment; filename="Mine.docx"'
    # A Word file can't be shown inline as a PDF preview.
    assert client.get(f"/api/resumes/{body['id']}/preview.pdf").status_code == 409


def test_parsed_upload_also_keeps_the_original(client: TestClient, fake_ai: list[str]) -> None:
    content = docx_upload()
    files = {"file": ("r.docx", content, "application/octet-stream")}
    body = client.post("/api/resumes/upload", files=files).json()
    assert body["parsed"] is True
    assert client.get(f"/api/resumes/{body['id']}/original").content == content


def test_made_resume_has_no_original(client: TestClient) -> None:
    resume_id = add_resume(client)
    assert client.get(f"/api/resumes/{resume_id}").json()["original_media_type"] == ""
    assert client.get(f"/api/resumes/{resume_id}/original").status_code == 404


@needs_tectonic
def test_as_is_pdf_previews_as_the_original(client: TestClient) -> None:
    pdf = compile_pdf(render_resume_tex(RESUME))
    body = upload_as_is(client, "Mine.pdf", pdf)
    assert client.get(f"/api/resumes/{body['id']}/preview.pdf").content == pdf


def test_convert_with_claude_makes_it_editable(client: TestClient, fake_ai: list[str]) -> None:
    body = upload_as_is(client, "Mine.docx", docx_upload())
    converted = client.post(f"/api/resumes/{body['id']}/convert")
    assert converted.status_code == 200
    assert converted.json()["parsed"] is True
    assert converted.json()["data"]["name"] == "Jane Doe"
    assert "built APIs in Python" in fake_ai[0]  # Claude read the stored text
    assert client.get(f"/api/resumes/{body['id']}/original").status_code == 200  # still kept


def test_tailoring_an_as_is_resume_uses_its_text(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    received: list[object] = []

    def tailor_documents(**kwargs: object) -> object:
        received.append(kwargs["master"])
        return TAILORED

    monkeypatch.setattr(ai, "tailor_documents", tailor_documents)
    monkeypatch.setattr("app.routers.documents._render_files", lambda *a: {})
    upload_as_is(client, "Mine.docx", docx_upload())  # first resume = default
    response = client.post(f"/api/jobs/{make_job(client)}/documents")
    assert response.status_code == 200, response.text
    assert isinstance(received[0], str) and "built APIs in Python" in received[0]
