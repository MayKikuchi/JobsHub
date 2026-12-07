from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import (
    SESSION_COOKIE,
    SESSION_DAYS,
    CurrentUser,
    authenticate,
    create_session,
    delete_session,
    hash_password,
    request_token,
)
from app.config import settings
from app.db import get_db
from app.models import Profile, User
from app.schemas import LoginIn, SignupIn, UserOut

router = APIRouter(prefix="/api/auth", tags=["auth"])

DbSession = Annotated[Session, Depends(get_db)]


def _set_session_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=SESSION_DAYS * 24 * 3600,
        httponly=True,  # not readable by page JavaScript
        samesite="lax",
        secure=settings.cookie_secure,  # set COOKIE_SECURE=true when served over HTTPS
        path="/",
    )


@router.post("/signup", response_model=UserOut, status_code=201)
def signup(body: SignupIn, db: DbSession, response: Response) -> User:
    if db.scalars(select(User).where(User.username == body.username)).first() is not None:
        raise HTTPException(status_code=409, detail="That username is taken.")
    user = User(username=body.username, password_hash=hash_password(body.password))
    db.add(user)
    db.flush()  # assigns user.id
    db.add(
        Profile(
            user_id=user.id, **body.model_dump(include={"city", "job_title", "years_experience"})
        )
    )
    token = create_session(db, user)
    db.commit()
    _set_session_cookie(response, token)
    return user


@router.post("/login", response_model=UserOut)
def login(body: LoginIn, db: DbSession, response: Response) -> User:
    user = authenticate(db, body.username, body.password)
    if user is None:
        # Same message for unknown username and wrong password.
        raise HTTPException(status_code=401, detail="Wrong username or password.")
    token = create_session(db, user)
    db.commit()
    _set_session_cookie(response, token)
    return user


@router.post("/logout", status_code=204)
def logout(request: Request, db: DbSession, response: Response) -> None:
    token = request_token(request)
    if token:
        delete_session(db, token)
        db.commit()
    response.delete_cookie(SESSION_COOKIE, path="/")


@router.get("/me", response_model=UserOut)
def me(user: CurrentUser) -> User:
    return user
