from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

# Must match client/src/cities.ts.
City = Literal["Vancouver, Canada"]

TrimmedTitle = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=2, max_length=100)
]


class ProfileIn(BaseModel):
    city: City
    job_title: TrimmedTitle
    years_experience: int = Field(ge=0, le=50)


class ProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    city: str
    job_title: str
    years_experience: int
    created_at: datetime
    updated_at: datetime


JobStatus = Literal["saved", "applied", "interviewing", "offer", "rejected", "archived"]
ShortText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=300)]


class ApplyLink(BaseModel):
    label: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)]
    url: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=4000)]


class JobIn(BaseModel):
    """Payload from the Chrome extension or the manual 'Add job' form."""

    source: Annotated[str, StringConstraints(strip_whitespace=True, max_length=50)] = "manual"
    external_id: Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)] | None = (
        None
    )
    url: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=4000)]
    title: ShortText
    company: ShortText
    location: Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)] | None = None
    description: str = ""
    salary: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)] | None = None
    employment_type: (
        Annotated[str, StringConstraints(strip_whitespace=True, max_length=100)] | None
    ) = None
    posted_label: (
        Annotated[str, StringConstraints(strip_whitespace=True, max_length=100)] | None
    ) = None
    apply_links: list[ApplyLink] = []


class JobUpdate(BaseModel):
    """Partial update from the job detail page. Only fields that are sent are changed."""

    status: JobStatus | None = None
    notes: str | None = None
    title: ShortText | None = None
    company: ShortText | None = None
    location: Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)] | None = None
    description: str | None = None


class JobOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    source: str
    url: str
    title: str
    company: str
    location: str | None
    description: str
    salary: str | None
    employment_type: str | None
    posted_label: str | None
    apply_links: list[ApplyLink]
    status: JobStatus
    applied_at: datetime | None
    notes: str
    created_at: datetime
    updated_at: datetime


class JobSaveResult(BaseModel):
    job: JobOut
    created: bool  # False when this posting was already saved


class JobLookupResult(BaseModel):
    job: JobOut | None  # None when this posting hasn't been saved


Username = Annotated[
    str, StringConstraints(strip_whitespace=True, pattern=r"^[A-Za-z0-9_]{3,30}$", to_lower=True)
]
Password = Annotated[str, StringConstraints(min_length=8, max_length=200)]


class SignupIn(ProfileIn):
    """Create account = new user + their profile, in one step."""

    username: Username
    password: Password


class LoginIn(BaseModel):
    username: Annotated[str, StringConstraints(strip_whitespace=True, to_lower=True, max_length=30)]
    password: Annotated[str, StringConstraints(max_length=200)]


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
