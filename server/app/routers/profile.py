from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Profile
from app.schemas import ProfileIn, ProfileOut

router = APIRouter(prefix="/api/profile", tags=["profile"])

DbSession = Annotated[Session, Depends(get_db)]


def _get_single_profile(db: Session) -> Profile | None:
    return db.scalars(select(Profile).order_by(Profile.id).limit(1)).first()


@router.get("", response_model=ProfileOut)
def get_profile(db: DbSession) -> Profile:
    profile = _get_single_profile(db)
    if profile is None:
        raise HTTPException(status_code=404, detail="Profile not found")
    return profile


@router.put("", response_model=ProfileOut)
def put_profile(body: ProfileIn, db: DbSession) -> Profile:
    """Create the profile, or replace it if one exists (single-user app)."""
    profile = _get_single_profile(db)
    if profile is None:
        profile = Profile(**body.model_dump())
        db.add(profile)
    else:
        for field, value in body.model_dump().items():
            setattr(profile, field, value)
    db.commit()
    db.refresh(profile)
    return profile
