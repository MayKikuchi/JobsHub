from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import CurrentUser
from app.db import get_db
from app.models import Profile
from app.schemas import ProfileIn, ProfileOut

router = APIRouter(prefix="/api/profile", tags=["profile"])

DbSession = Annotated[Session, Depends(get_db)]


def _get_profile(db: Session, user_id: int) -> Profile | None:
    return db.scalars(select(Profile).where(Profile.user_id == user_id)).first()


@router.get("", response_model=ProfileOut)
def get_profile(db: DbSession, user: CurrentUser) -> Profile:
    profile = _get_profile(db, user.id)
    if profile is None:
        raise HTTPException(status_code=404, detail="Profile not found")
    return profile


@router.put("", response_model=ProfileOut)
def put_profile(body: ProfileIn, db: DbSession, user: CurrentUser) -> Profile:
    """Create or replace the signed-in user's profile."""
    profile = _get_profile(db, user.id)
    if profile is None:
        profile = Profile(user_id=user.id, **body.model_dump())
        db.add(profile)
    else:
        for field, value in body.model_dump().items():
            setattr(profile, field, value)
    db.commit()
    db.refresh(profile)
    return profile
