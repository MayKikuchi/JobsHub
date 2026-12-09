import re
from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import CurrentUser
from app.db import get_db
from app.models import Job
from app.schemas import JobIn, JobLookupResult, JobOut, JobSaveResult, JobStatus, JobUpdate

router = APIRouter(prefix="/api/jobs", tags=["jobs"])

DbSession = Annotated[Session, Depends(get_db)]


def _normalize(value: str | None) -> str:
    return re.sub(r"\s+", " ", (value or "").strip().lower())


def dedupe_key(body: JobIn) -> str:
    """Same posting → same key. Prefer the site's own id; otherwise title|company|location."""
    if body.external_id:
        return f"{_normalize(body.source)}:{body.external_id.strip()}"
    return "|".join(_normalize(v) for v in (body.title, body.company, body.location))


def _get_job_or_404(db: Session, job_id: int, user_id: int) -> Job:
    """Another user's job is reported as not found (don't reveal that it exists)."""
    job = db.get(Job, job_id)
    if job is None or job.user_id != user_id:
        raise HTTPException(status_code=404, detail="Job not found")
    return job


@router.get("", response_model=list[JobOut])
def list_jobs(
    db: DbSession, user: CurrentUser, status: Annotated[JobStatus | None, Query()] = None
) -> list[Job]:
    """Newest first. Without a status filter, archived jobs are hidden."""
    query = select(Job).where(Job.user_id == user.id).order_by(Job.created_at.desc(), Job.id.desc())
    if status is not None:
        query = query.where(Job.status == status)
    else:
        query = query.where(Job.status != "archived")
    return list(db.scalars(query))


@router.post("/lookup", response_model=JobLookupResult)
def lookup_job(body: JobIn, db: DbSession, user: CurrentUser) -> JobLookupResult:
    """Is this posting already saved? Same matching as saving, but never creates anything.
    POST because the body is a whole posting (the extension sends what it read from the page)."""
    key = dedupe_key(body)
    job = db.scalars(select(Job).where(Job.user_id == user.id, Job.dedupe_key == key)).first()
    return JobLookupResult(job=JobOut.model_validate(job) if job else None)


@router.post("", response_model=JobSaveResult)
def save_job(body: JobIn, db: DbSession, user: CurrentUser, response: Response) -> JobSaveResult:
    """Save a posting. Saving it again returns the existing job (200, created=false)."""
    key = dedupe_key(body)
    existing = db.scalars(select(Job).where(Job.user_id == user.id, Job.dedupe_key == key)).first()
    if existing is not None:
        response.status_code = 200
        return JobSaveResult(job=JobOut.model_validate(existing), created=False)

    data = body.model_dump(exclude={"external_id"})
    job = Job(user_id=user.id, dedupe_key=key, **data)
    db.add(job)
    db.commit()
    db.refresh(job)
    response.status_code = 201
    return JobSaveResult(job=JobOut.model_validate(job), created=True)


@router.get("/{job_id}", response_model=JobOut)
def get_job(job_id: int, db: DbSession, user: CurrentUser) -> Job:
    return _get_job_or_404(db, job_id, user.id)


@router.patch("/{job_id}", response_model=JobOut)
def update_job(job_id: int, body: JobUpdate, db: DbSession, user: CurrentUser) -> Job:
    job = _get_job_or_404(db, job_id, user.id)
    changes = body.model_dump(exclude_unset=True)
    if changes.get("status") is None:
        changes.pop("status", None)
    for field, value in changes.items():
        setattr(job, field, value)
    # Record when you first applied; keep it if the status moves on (interviewing, offer...).
    if changes.get("status") == "applied" and job.applied_at is None:
        job.applied_at = datetime.now(UTC)
    db.commit()
    db.refresh(job)
    return job


@router.delete("/{job_id}", status_code=204)
def delete_job(job_id: int, db: DbSession, user: CurrentUser) -> None:
    job = _get_job_or_404(db, job_id, user.id)
    db.delete(job)
    db.commit()
