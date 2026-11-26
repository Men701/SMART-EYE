from __future__ import annotations

from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..audit import append
from ..config import settings
from ..db import get_write
from ..deps import create_session, current_user, destroy_session
from ..models import Store, User
from ..schemas import LoginIn
from ..security import verify_password, verify_totp
from ..serializers import store_dto
from ..services import rate_limited
from ..utils import utcnow

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/login")
def login(payload: LoginIn, request: Request, response: Response, db: Session = Depends(get_write)):
    email = payload.email.strip().lower()
    ip = request.client.host if request.client else "0.0.0.0"
    # екі өлшем: IP бойынша және email бойынша (brute-force және құпиясөз тізіп шығуға қарсы)
    if rate_limited(f"login:ip:{ip}", 20, timedelta(minutes=15)) or \
            rate_limited(f"login:email:{email}", 10, timedelta(minutes=15)):
        raise HTTPException(429, "too_many_attempts")
    user = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
    if not user or not user.is_active or not verify_password(payload.password, user.password_hash):
        raise HTTPException(401, "invalid_credentials")
    if user.role in ("owner", "manager") and user.totp_secret:
        if not payload.totp or not verify_totp(user.totp_secret, payload.totp):
            raise HTTPException(401, "totp_required")
    create_session(db, user, request, response)
    append(db, action="login", entity="user", entity_id=user.id, actor=user,
           payload={"ip": ip}, store_id=user.store_id)
    store = db.get(Store, user.store_id) if user.store_id else None
    return {"user": _user_dto(user), "store": store_dto(store) if store else None}


@router.post("/logout")
def logout(request: Request, response: Response, db: Session = Depends(get_write),
           user: User = Depends(current_user)):
    destroy_session(db, request, response)
    append(db, action="logout", entity="user", entity_id=user.id, actor=user, store_id=user.store_id)
    return {"ok": True}


@router.post("/demo-login")
def demo_login(request: Request, response: Response, role: str = "owner",
               db: Session = Depends(get_write)):
    """Тек демо-стенд: бір басумен кіру (SEED_DEMO=0 болса өшірулі)."""
    from ..config import settings
    if not settings.SEED_DEMO or settings.PUBLIC_TUNNEL_ENABLED:
        raise HTTPException(404, "not_found")
    allowed = {"owner": "owner@smarteye.kz", "manager": "manager@smarteye.kz",
               "cashier": "cashier@smarteye.kz", "guard": "guard@smarteye.kz"}
    email = allowed.get(role)
    if not email:
        raise HTTPException(422, "unknown_role")
    user = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
    if not user or not user.is_active:
        raise HTTPException(404, "not_found")
    create_session(db, user, request, response)
    append(db, action="login.demo", entity="user", entity_id=user.id, actor=user,
           store_id=user.store_id, payload={"role": role})
    store = db.get(Store, user.store_id) if user.store_id else None
    return {"user": _user_dto(user), "store": store_dto(store) if store else None}


@router.get("/me")
def me(db: Session = Depends(get_write), user: User = Depends(current_user)):
    store = db.get(Store, user.store_id) if user.store_id else None
    return {"user": _user_dto(user), "store": store_dto(store) if store else None}


def _user_dto(u: User) -> dict:
    return {
        "id": u.id, "email": u.email, "full_name": u.full_name, "role": u.role,
        "store_id": u.store_id, "totp_enabled": bool(u.totp_secret),
        "last_login_at": u.last_login_at.isoformat() + "Z" if u.last_login_at else None,
    }


@router.get("/accounts")
def demo_accounts():
    """Демо-стендте ғана: кіруге болатын рөлдер тізімі (өндірісте жоқ).

    Бұрын құпиясөздер SEED_DEMO=0 болғанда да қайтатын — енді 404.
    """
    if not settings.SEED_DEMO or settings.PUBLIC_TUNNEL_ENABLED:
        raise HTTPException(404, "not_found")
    return {"accounts": [
        {"role": "owner", "email": "owner@smarteye.kz", "password": "Owner123!"},
        {"role": "manager", "email": "manager@smarteye.kz", "password": "Manager123!"},
        {"role": "cashier", "email": "cashier@smarteye.kz", "password": "Cashier123!"},
        {"role": "guard", "email": "guard@smarteye.kz", "password": "Guard123!"},
    ]}
