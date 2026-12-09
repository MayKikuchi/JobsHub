"""A user's resumes: upload (Claude parses it), make/edit in the app, pick a default, preview."""

from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Form, HTTPException, Response, UploadFile
from pydantic import BaseModel, StringConstraints
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app import ai
from app.auth import CurrentUser
from app.db import get_db
from app.documents import DocumentError, compile_pdf, extract_text, render_resume_tex
from app.models import MasterResume
from app.resume_schema import ResumeData

router = APIRouter(prefix="/api/resumes", tags=["resumes"])

DbSession = Annotated[Session, Depends(get_db)]
MAX_UPLOAD_BYTES = 10 * 1024 * 1024
ResumeName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]


class ResumeSummary(BaseModel):
    id: int
    name: str
    is_default: bool
    source_filename: str
    created_at: datetime
    updated_at: datetime


class ResumeOut(ResumeSummary):
    data: ResumeData
    additional_context: str


class ResumeCreate(BaseModel):
    name: ResumeName
    data: ResumeData
    additional_context: str = ""


class ResumeUpdate(BaseModel):
    name: ResumeName | None = None
    data: ResumeData | None = None
    additional_context: str | None = None


def get_default_resume(db: Session, user_id: int) -> MasterResume | None:
    return db.scalars(
        select(MasterResume).where(MasterResume.user_id == user_id, MasterResume.is_default)
    ).first()


def get_resume_or_404(db: Session, resume_id: int, user_id: int) -> MasterResume:
    """Another user's resume is reported as not found."""
    resume = db.get(MasterResume, resume_id)
    if resume is None or resume.user_id != user_id:
        raise HTTPException(status_code=404, detail="Resume not found")
    return resume


def _set_default(db: Session, resume: MasterResume) -> None:
    # Clear the old default first: the partial unique index allows one default per user.
    db.execute(
        update(MasterResume)
        .where(MasterResume.user_id == resume.user_id, MasterResume.id != resume.id)
        .values(is_default=False)
    )
    db.flush()
    resume.is_default = True


def _add(db: Session, resume: MasterResume) -> MasterResume:
    """Save a new resume; a user's first resume becomes their default."""
    resume.is_default = get_default_resume(db, resume.user_id) is None
    db.add(resume)
    db.commit()
    db.refresh(resume)
    return resume


def _out(r: MasterResume) -> ResumeOut:
    return ResumeOut(
        id=r.id,
        name=r.name,
        is_default=r.is_default,
        source_filename=r.source_filename,
        created_at=r.created_at,
        updated_at=r.updated_at,
        data=ResumeData.model_validate(r.data),
        additional_context=r.additional_context,
    )


def _pdf(data: ResumeData) -> Response:
    try:
        pdf = compile_pdf(render_resume_tex(data))
    except DocumentError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    return Response(pdf, media_type="application/pdf")


@router.get("", response_model=list[ResumeSummary])
def list_resumes(db: DbSession, user: CurrentUser) -> list[MasterResume]:
    """Default first, then most recently updated."""
    return list(
        db.scalars(
            select(MasterResume)
            .where(MasterResume.user_id == user.id)
            .order_by(
                MasterResume.is_default.desc(),
                MasterResume.updated_at.desc(),
                MasterResume.id.desc(),
            )
        )
    )


@router.post("", response_model=ResumeOut, status_code=201)
def create_resume(body: ResumeCreate, db: DbSession, user: CurrentUser) -> ResumeOut:
    """A resume made in the app (Make Resume)."""
    resume = MasterResume(
        user_id=user.id,
        name=body.name,
        data=body.data.model_dump(),
        additional_context=body.additional_context,
        source_filename="",
        source_text="",
    )
    return _out(_add(db, resume))


@router.post("/upload", response_model=ResumeOut, status_code=201)
def upload_resume(
    file: UploadFile,
    db: DbSession,
    user: CurrentUser,
    name: Annotated[str | None, Form(max_length=100)] = None,
) -> ResumeOut:
    """Upload a PDF/DOCX resume; Claude converts it to structured data (adds a new resume)."""
    content = file.file.read(MAX_UPLOAD_BYTES + 1)
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=400, detail="File is larger than 10 MB.")
    filename = file.filename or "resume"
    try:
        text = extract_text(filename, content)
        data = ai.parse_resume(text)
    except DocumentError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ai.AIError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    resume = MasterResume(
        user_id=user.id,
        name=(name or "").strip() or filename.rsplit(".", 1)[0][:100],
        source_filename=filename,
        source_text=text,
        data=data.model_dump(),
        additional_context="",
    )
    return _out(_add(db, resume))


@router.post("/preview.pdf")
def preview_unsaved(data: ResumeData, user: CurrentUser) -> Response:
    """Render resume data that isn't saved yet (the Make Resume review step)."""
    return _pdf(data)


@router.get("/{resume_id}", response_model=ResumeOut)
def get_resume(resume_id: int, db: DbSession, user: CurrentUser) -> ResumeOut:
    return _out(get_resume_or_404(db, resume_id, user.id))


@router.patch("/{resume_id}", response_model=ResumeOut)
def update_resume(
    resume_id: int, body: ResumeUpdate, db: DbSession, user: CurrentUser
) -> ResumeOut:
    resume = get_resume_or_404(db, resume_id, user.id)
    if body.name is not None:
        resume.name = body.name
    if body.data is not None:
        resume.data = body.data.model_dump()
    if body.additional_context is not None:
        resume.additional_context = body.additional_context
    db.commit()
    db.refresh(resume)
    return _out(resume)


@router.post("/{resume_id}/default", response_model=ResumeOut)
def make_default(resume_id: int, db: DbSession, user: CurrentUser) -> ResumeOut:
    resume = get_resume_or_404(db, resume_id, user.id)
    _set_default(db, resume)
    db.commit()
    db.refresh(resume)
    return _out(resume)


@router.delete("/{resume_id}", status_code=204)
def delete_resume(resume_id: int, db: DbSession, user: CurrentUser) -> None:
    """Deleting the default promotes the most recently updated remaining resume."""
    resume = get_resume_or_404(db, resume_id, user.id)
    was_default = resume.is_default
    db.delete(resume)
    db.flush()
    if was_default:
        nxt = db.scalars(
            select(MasterResume)
            .where(MasterResume.user_id == user.id)
            .order_by(MasterResume.updated_at.desc(), MasterResume.id.desc())
        ).first()
        if nxt is not None:
            nxt.is_default = True
    db.commit()


@router.get("/{resume_id}/preview.pdf")
def preview_resume(resume_id: int, db: DbSession, user: CurrentUser) -> Response:
    resume = get_resume_or_404(db, resume_id, user.id)
    return _pdf(ResumeData.model_validate(resume.data))
