"""Аутентификация және рөл/дүкен шектеулері."""
from __future__ import annotations

from datetime import timedelta

from fastapi import Depends, HTTPException, Request, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import settings
from .db import current_store_id, get_write
from .models import SessionRow, Store, User
from .security import sha256_hex
from .utils import utcnow

SESSION_COOKIE = settings.SESSION_COOKIE


def create_session(db: Session, user: User, request: Request, response: Response) -> None:
    import secrets
    token = secrets.token_urlsafe(32)
    db.add(SessionRow(
        user_id=user.id, token_hash=sha256_hex(token),
        ip=(request.client.host if request.client else "")[:64],
        user_agent=request.headers.get("user-agent", "")[:240],
        expires_at=utcnow() + timedelta(hours=settings.SESSION_TTL_HOURS),
    ))
    user.last_login_at = utcnow()
    response.set_cookie(
        SESSION_COOKIE, token, httponly=True, secure=settings.SESSION_COOKIE_SECURE, samesite="lax",
        max_age=settings.SESSION_TTL_HOURS * 3600, path="/",
    )


def destroy_session(db: Session, request: Request, response: Response) -> None:
    token = request.cookies.get(SESSION_COOKIE)
    if token:
        row = db.execute(select(SessionRow).where(SessionRow.token_hash == sha256_hex(token))).scalar_one_or_none()
        if row:
            row.revoked_at = utcnow()
    response.delete_cookie(SESSION_COOKIE, path="/")


def current_user(request: Request, db: Session = Depends(get_write)) -> User:
    token = request.cookies.get(SESSION_COOKIE)
    if not token:
        raise HTTPException(401, "auth_required")
    row = db.execute(
        select(SessionRow).where(SessionRow.token_hash == sha256_hex(token))
    ).scalar_one_or_none()
    if not row or row.revoked_at is not None or row.expires_at < utcnow():
        raise HTTPException(401, "session_expired")
    user = db.get(User, row.user_id)
    if not user or not user.is_active:
        raise HTTPException(401, "user_disabled")
    if user.store_id:
        current_store_id.set(user.store_id)
    return user


def require(*roles: str):
    def _dep(user: User = Depends(current_user)) -> User:
        if roles and user.role not in roles:
            raise HTTPException(403, "forbidden_role")
        return user
    return _dep


def store_scope(user: User, db: Session) -> Store:
    st = db.get(Store, user.store_id) if user.store_id else None
    if not st:
        st = db.execute(select(Store).order_by(Store.id)).scalars().first()
    if not st:
        raise HTTPException(400, "no_store")
    return st
