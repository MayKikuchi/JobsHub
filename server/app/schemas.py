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
