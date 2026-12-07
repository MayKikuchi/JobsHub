"""Accounts and sessions: scrypt password hashing (stdlib) and opaque session tokens.

The session token is a random secret sent to the browser in an httpOnly cookie (or by the
Chrome extension as a Bearer token). Only its SHA-256 hash is stored, so a database leak
doesn't expose usable sessions."""

import base64
import hashlib
import hmac
import secrets
from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import User, UserSession

SESSION_COOKIE = "jobshub_session"
SESSION_DAYS = 30
_SCRYPT = {"n": 2**14, "r": 8, "p": 1, "dklen": 64}


def _b64(data: bytes) -> str:
    return base64.b64encode(data).decode()


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, **_SCRYPT)
    return f"scrypt${_SCRYPT['n']}${_SCRYPT['r']}${_SCRYPT['p']}${_b64(salt)}${_b64(digest)}"


def verify_password(password: str, stored: str) -> bool:
    try:
        _, n, r, p, salt, expected = stored.split("$")
        digest = hashlib.scrypt(
            password.encode(),
            salt=base64.b64decode(salt),
            n=int(n),
            r=int(r),
            p=int(p),
            dklen=len(base64.b64decode(expected)),
        )
    except (ValueError, TypeError):
        return False
    return hmac.compare_digest(digest, base64.b64decode(expected))


# Used to spend the same time on unknown usernames as on wrong passwords (no username probing).
_DUMMY_HASH = hash_password(secrets.token_urlsafe(16))


def authenticate(db: Session, username: str, password: str) -> User | None:
    user = db.scalars(select(User).where(User.username == username.lower())).first()
    if user is None:
        verify_password(password, _DUMMY_HASH)
        return None
    return user if verify_password(password, user.password_hash) else None


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def create_session(db: Session, user: User) -> str:
    token = secrets.token_urlsafe(32)
    db.add(
        UserSession(
            token_hash=_token_hash(token),
            user_id=user.id,
            expires_at=datetime.now(UTC) + timedelta(days=SESSION_DAYS),
        )
    )
    return token


def delete_session(db: Session, token: str) -> None:
    session = db.get(UserSession, _token_hash(token))
    if session is not None:
        db.delete(session)


def request_token(request: Request) -> str | None:
    """Session token from the cookie (app) or an Authorization: Bearer header (extension)."""
    header = request.headers.get("authorization", "")
    if header.lower().startswith("bearer "):
        return header[7:].strip() or None
    return request.cookies.get(SESSION_COOKIE)


def get_current_user(request: Request, db: Annotated[Session, Depends(get_db)]) -> User:
    token = request_token(request)
    if token:
        session = db.get(UserSession, _token_hash(token))
        if session is not None and session.expires_at > datetime.now(UTC):
            return session.user
    raise HTTPException(status_code=401, detail="Not signed in")


CurrentUser = Annotated[User, Depends(get_current_user)]
