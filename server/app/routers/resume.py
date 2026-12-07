from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response, UploadFile
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import ai
from app.auth import CurrentUser
from app.db import get_db
from app.documents import DocumentError, compile_pdf, extract_text, render_resume_tex
from app.models import MasterResume
from app.resume_schema import ResumeData

router = APIRouter(prefix="/api/resume", tags=["resume"])

DbSession = Annotated[Session, Depends(get_db)]
MAX_UPLOAD_BYTES = 10 * 1024 * 1024


class MasterResumeOut(BaseModel):
    data: ResumeData
    additional_context: str
    source_filename: str
    updated_at: datetime


class MasterResumeIn(BaseModel):
    data: ResumeData
    additional_context: str = ""


def get_master(db: Session, user_id: int) -> MasterResume | None:
    return db.scalars(select(MasterResume).where(MasterResume.user_id == user_id)).first()


def _out(m: MasterResume) -> MasterResumeOut:
    return MasterResumeOut(
        data=ResumeData.model_validate(m.data),
        additional_context=m.additional_context,
        source_filename=m.source_filename,
        updated_at=m.updated_at,
    )


@router.get("", response_model=MasterResumeOut)
def get_resume(db: DbSession, user: CurrentUser) -> MasterResumeOut:
    master = get_master(db, user.id)
    if master is None:
        raise HTTPException(status_code=404, detail="No resume uploaded yet")
    return _out(master)


@router.post("/upload", response_model=MasterResumeOut)
def upload_resume(file: UploadFile, db: DbSession, user: CurrentUser) -> MasterResumeOut:
    """Upload a PDF/DOCX resume; Claude converts it to structured data (replaces the master)."""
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

    master = get_master(db, user.id)
    if master is None:
        master = MasterResume(user_id=user.id, data={}, additional_context="")
        db.add(master)
    master.source_filename = filename
    master.source_text = text
    master.data = data.model_dump()
    db.commit()
    db.refresh(master)
    return _out(master)


@router.put("", response_model=MasterResumeOut)
def put_resume(body: MasterResumeIn, db: DbSession, user: CurrentUser) -> MasterResumeOut:
    master = get_master(db, user.id)
    if master is None:
        master = MasterResume(user_id=user.id, source_filename="", source_text="")
        db.add(master)
    master.data = body.data.model_dump()
    master.additional_context = body.additional_context
    db.commit()
    db.refresh(master)
    return _out(master)


@router.get("/preview.pdf")
def preview_resume(db: DbSession, user: CurrentUser) -> Response:
    master = get_master(db, user.id)
    if master is None:
        raise HTTPException(status_code=404, detail="No resume uploaded yet")
    try:
        pdf = compile_pdf(render_resume_tex(ResumeData.model_validate(master.data)))
    except DocumentError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    return Response(pdf, media_type="application/pdf")
