import re
from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import ai
from app.auth import CurrentUser
from app.db import get_db
from app.documents import (
    DocumentError,
    compile_pdf,
    job_description_markdown,
    render_cover_letter_docx,
    render_cover_letter_tex,
    render_resume_docx,
    render_resume_tex,
    zip_files,
)
from app.models import DocumentFile, Job, JobDocuments
from app.resume_schema import CoverLetter, KeywordReport, ResumeData
from app.routers.resumes import get_default_resume, get_resume_or_404

router = APIRouter(prefix="/api/jobs/{job_id}/documents", tags=["documents"])

DbSession = Annotated[Session, Depends(get_db)]

MEDIA_TYPES = {
    ".pdf": "application/pdf",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".tex": "application/x-tex",
    ".md": "text/markdown; charset=utf-8",
}
FILE_ORDER = [
    "resume.pdf",
    "cover_letter.pdf",
    "resume.docx",
    "cover_letter.docx",
    "resume.tex",
    "cover_letter.tex",
    "job_description.md",
]


class FileInfo(BaseModel):
    name: str
    download_name: str
    media_type: str
    size: int
    updated_at: datetime


class JobDocumentsOut(BaseModel):
    resume: ResumeData
    cover_letter: CoverLetter
    keyword_report: KeywordReport
    notes: str
    files: list[FileInfo]
    updated_at: datetime


class GenerateIn(BaseModel):
    resume_id: int | None = None  # None = the user's default resume


class JobDocumentsIn(BaseModel):
    resume: ResumeData
    cover_letter: CoverLetter


def _slug(value: str) -> str:
    return re.sub(r"[^A-Za-z0-9]+", "_", value).strip("_") or "Document"


def download_name(person: str, name: str) -> str:
    """Recruiter-friendly file names, e.g. Jane_Doe_Resume.pdf."""
    stem, ext = name.rsplit(".", 1)
    if stem == "job_description":
        return name
    label = "Resume" if stem == "resume" else "Cover_Letter"
    return f"{_slug(person)}_{label}.{ext}"


def _job_or_404(db: Session, job_id: int, user_id: int) -> Job:
    """Another user's job is reported as not found."""
    job = db.get(Job, job_id)
    if job is None or job.user_id != user_id:
        raise HTTPException(status_code=404, detail="Job not found")
    return job


def _docs(db: Session, job_id: int) -> JobDocuments | None:
    return db.scalars(select(JobDocuments).where(JobDocuments.job_id == job_id)).first()


def _files(db: Session, job_id: int) -> list[DocumentFile]:
    files = list(db.scalars(select(DocumentFile).where(DocumentFile.job_id == job_id)))
    return sorted(files, key=lambda f: FILE_ORDER.index(f.name) if f.name in FILE_ORDER else 99)


def _out(db: Session, docs: JobDocuments) -> JobDocumentsOut:
    resume = ResumeData.model_validate(docs.resume)
    return JobDocumentsOut(
        resume=resume,
        cover_letter=CoverLetter.model_validate(docs.cover_letter),
        keyword_report=KeywordReport.model_validate(docs.keyword_report),
        notes=docs.notes,
        files=[
            FileInfo(
                name=f.name,
                download_name=download_name(resume.name, f.name),
                media_type=f.media_type,
                size=len(f.content),
                updated_at=f.updated_at,
            )
            for f in _files(db, docs.job_id)
        ],
        updated_at=docs.updated_at,
    )


def _render_files(job: Job, resume: ResumeData, letter: CoverLetter) -> dict[str, bytes]:
    resume_tex = render_resume_tex(resume)
    letter_tex = render_cover_letter_tex(resume, letter, job.company)
    return {
        "resume.tex": resume_tex.encode(),
        "resume.pdf": compile_pdf(resume_tex),
        "resume.docx": render_resume_docx(resume),
        "cover_letter.tex": letter_tex.encode(),
        "cover_letter.pdf": compile_pdf(letter_tex),
        "cover_letter.docx": render_cover_letter_docx(resume, letter, job.company),
        "job_description.md": job_description_markdown(
            job.title, job.company, job.location, job.url, job.description
        ).encode(),
    }


def _store_files(db: Session, job_id: int, files: dict[str, bytes]) -> None:
    existing = {f.name: f for f in _files(db, job_id)}
    for name, content in files.items():
        media_type = MEDIA_TYPES["." + name.rsplit(".", 1)[1]]
        if name in existing:
            existing[name].content = content
            existing[name].media_type = media_type
        else:
            db.add(DocumentFile(job_id=job_id, name=name, media_type=media_type, content=content))


@router.get("", response_model=JobDocumentsOut)
def get_documents(job_id: int, db: DbSession, user: CurrentUser) -> JobDocumentsOut:
    _job_or_404(db, job_id, user.id)
    docs = _docs(db, job_id)
    if docs is None:
        raise HTTPException(status_code=404, detail="No documents generated yet")
    return _out(db, docs)


@router.post("", response_model=JobDocumentsOut)
def generate_documents(
    job_id: int, db: DbSession, user: CurrentUser, body: GenerateIn | None = None
) -> JobDocumentsOut:
    """Tailor a resume (default unless one is picked) + write a cover letter with Claude, then
    render all files."""
    job = _job_or_404(db, job_id, user.id)
    resume_id = body.resume_id if body else None
    if resume_id is not None:
        master = get_resume_or_404(db, resume_id, user.id)
    else:
        master = get_default_resume(db, user.id)
    if master is None:
        raise HTTPException(
            status_code=400, detail="Upload or make a resume in Profile & settings first."
        )
    try:
        tailored = ai.tailor_documents(
            # As-is uploads have no structured data: tailor from the file's text instead.
            master=ResumeData.model_validate(master.data) if master.parsed else master.source_text,
            additional_context=master.additional_context,
            job_title=job.title,
            company=job.company,
            location=job.location,
            job_description=job.description,
        )
        files = _render_files(job, tailored.resume, tailored.cover_letter)
    except ai.AIError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except DocumentError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    docs = _docs(db, job_id) or JobDocuments(job_id=job_id)
    docs.resume = tailored.resume.model_dump()
    docs.cover_letter = tailored.cover_letter.model_dump()
    docs.keyword_report = tailored.keyword_report.model_dump()
    docs.notes = tailored.notes
    db.add(docs)
    _store_files(db, job_id, files)
    db.commit()
    db.refresh(docs)
    return _out(db, docs)


@router.put("", response_model=JobDocumentsOut)
def update_documents(
    job_id: int, body: JobDocumentsIn, db: DbSession, user: CurrentUser
) -> JobDocumentsOut:
    """Save hand edits to the tailored resume / cover letter and re-render the files."""
    job = _job_or_404(db, job_id, user.id)
    docs = _docs(db, job_id)
    if docs is None:
        raise HTTPException(status_code=404, detail="No documents generated yet")
    try:
        files = _render_files(job, body.resume, body.cover_letter)
    except DocumentError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    docs.resume = body.resume.model_dump()
    docs.cover_letter = body.cover_letter.model_dump()
    _store_files(db, job_id, files)
    db.commit()
    db.refresh(docs)
    return _out(db, docs)


@router.get("/files/{name}")
def get_file(
    job_id: int,
    name: str,
    db: DbSession,
    user: CurrentUser,
    download: Annotated[bool, Query()] = False,
) -> Response:
    _job_or_404(db, job_id, user.id)
    docs = _docs(db, job_id)
    file = next((f for f in _files(db, job_id) if f.name == name), None)
    if docs is None or file is None:
        raise HTTPException(status_code=404, detail="File not found")
    filename = download_name(docs.resume.get("name", ""), name)
    disposition = "attachment" if download else "inline"
    return Response(
        file.content,
        media_type=file.media_type,
        headers={"Content-Disposition": f'{disposition}; filename="{filename}"'},
    )


@router.get("/zip")
def get_zip(job_id: int, db: DbSession, user: CurrentUser) -> Response:
    job = _job_or_404(db, job_id, user.id)
    docs = _docs(db, job_id)
    if docs is None:
        raise HTTPException(status_code=404, detail="No documents generated yet")
    folder = _slug(f"{job.company} {job.title}")
    person = docs.resume.get("name", "")
    content = zip_files(
        {f"{folder}/{download_name(person, f.name)}": f.content for f in _files(db, job_id)}
    )
    return Response(
        content,
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{folder}.zip"'},
    )
