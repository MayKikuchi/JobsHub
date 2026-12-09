"""Structured resume / cover letter data. Used for Claude structured outputs, DB storage (JSONB),
and rendering to LaTeX/PDF and DOCX. Empty strings mean "not provided"."""

from pydantic import BaseModel, Field


class Link(BaseModel):
    label: str = Field(description="e.g. LinkedIn, GitHub, Portfolio")
    url: str


class Experience(BaseModel):
    company: str
    title: str
    location: str
    progression: str = Field(
        default="",
        description=(
            "Promotions or title history within this job, copied exactly as written, e.g. "
            "'Associate SE (Jul 2021) → SE I (Feb 2022)'. Empty if the resume shows none."
        ),
    )
    start: str = Field(description="As written on the resume, e.g. 'Jan 2021'")
    end: str = Field(description="e.g. 'Present' or 'Mar 2023'")
    bullets: list[str]


class Education(BaseModel):
    school: str
    degree: str
    location: str
    start: str
    end: str
    details: list[str] = Field(description="Honors, GPA, relevant coursework (only if present)")


class SkillGroup(BaseModel):
    category: str = Field(description="e.g. Languages, Frameworks, Tools")
    items: list[str]


class Project(BaseModel):
    name: str
    link: str
    bullets: list[str]


class ResumeData(BaseModel):
    name: str
    email: str
    phone: str
    location: str
    links: list[Link]
    summary: str
    experience: list[Experience]
    education: list[Education]
    skills: list[SkillGroup]
    projects: list[Project]
    certifications: list[str]


class CoverLetter(BaseModel):
    greeting: str = Field(description="e.g. 'Dear Hiring Team,'")
    paragraphs: list[str]
    closing: str = Field(description="e.g. 'Sincerely,'")


class KeywordReport(BaseModel):
    matched: list[str] = Field(description="Job keywords truthfully supported by the candidate")
    missing: list[str] = Field(description="Job keywords the candidate's material does not support")


class TailoredDocuments(BaseModel):
    resume: ResumeData
    cover_letter: CoverLetter
    keyword_report: KeywordReport
    notes: str = Field(description="Short summary of what was changed and why")
