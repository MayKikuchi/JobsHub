from datetime import datetime

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    LargeBinary,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base


class Profile(Base):
    """The single user's profile (single-user app; see SPEC.md)."""

    __tablename__ = "profile"

    id: Mapped[int] = mapped_column(primary_key=True)
    city: Mapped[str] = mapped_column(String(100))
    job_title: Mapped[str] = mapped_column(String(100))
    years_experience: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


JOB_STATUSES = ("saved", "applied", "interviewing", "offer", "rejected", "archived")


class Job(Base):
    """A job posting saved from the Chrome extension or added manually."""

    __tablename__ = "job"
    __table_args__ = (
        CheckConstraint(
            "status IN (" + ", ".join(f"'{s}'" for s in JOB_STATUSES) + ")", name="job_status_valid"
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    # Identifies the same posting across saves (external id if known, else title|company|location).
    dedupe_key: Mapped[str] = mapped_column(String(500), unique=True)
    source: Mapped[str] = mapped_column(String(50))  # google_jobs, linkedin, indeed, manual, other
    url: Mapped[str] = mapped_column(Text)  # page the job was captured from
    title: Mapped[str] = mapped_column(String(300))
    company: Mapped[str] = mapped_column(String(300))
    location: Mapped[str | None] = mapped_column(String(300))
    description: Mapped[str] = mapped_column(Text, default="")
    salary: Mapped[str | None] = mapped_column(String(200))
    employment_type: Mapped[str | None] = mapped_column(String(100))
    posted_label: Mapped[str | None] = mapped_column(String(100))  # e.g. "3 days ago"
    apply_links: Mapped[list[dict[str, str]]] = mapped_column(JSONB, default=list)
    status: Mapped[str] = mapped_column(String(20), default="saved")
    applied_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    notes: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class MasterResume(Base):
    """The single master resume all tailored resumes are built from."""

    __tablename__ = "master_resume"

    id: Mapped[int] = mapped_column(primary_key=True)
    source_filename: Mapped[str] = mapped_column(String(300), default="")
    source_text: Mapped[str] = mapped_column(Text, default="")
    data: Mapped[dict] = mapped_column(JSONB)  # ResumeData
    # Extra truthful facts the AI may use (projects, skills, achievements not on the resume).
    additional_context: Mapped[str] = mapped_column(Text, default="")
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class JobDocuments(Base):
    """Tailored resume + cover letter for one job (the editable source of the generated files)."""

    __tablename__ = "job_documents"

    id: Mapped[int] = mapped_column(primary_key=True)
    job_id: Mapped[int] = mapped_column(ForeignKey("job.id", ondelete="CASCADE"), unique=True)
    resume: Mapped[dict] = mapped_column(JSONB)  # ResumeData
    cover_letter: Mapped[dict] = mapped_column(JSONB)  # CoverLetter
    keyword_report: Mapped[dict] = mapped_column(JSONB)  # KeywordReport
    notes: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class DocumentFile(Base):
    """A generated file in a job's application folder (resume.pdf, cover_letter.docx, ...)."""

    __tablename__ = "document_file"
    __table_args__ = (UniqueConstraint("job_id", "name", name="document_file_job_name"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    job_id: Mapped[int] = mapped_column(ForeignKey("job.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(100))
    media_type: Mapped[str] = mapped_column(String(100))
    content: Mapped[bytes] = mapped_column(LargeBinary)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
