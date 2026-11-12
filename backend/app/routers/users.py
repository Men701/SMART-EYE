from __future__ import annotations

from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..audit import append
from ..config import settings
from ..db import get_read, get_write
from ..deps import current_user, require, store_scope
from ..fsm import ROLES
from ..models import Event, Membership, SessionRow, Store, User
from ..security import hash_password
from ..crypto import seal
from ..serializers import store_dto
from ..utils import iso, normalize_phone, phone_hash, utcnow

router = APIRouter(prefix="/api/users", tags=["users"])


class UserIn(BaseModel):
    email: str
    full_name: str
    password: str
    role: str = "cashier"
    phone: str | None = None


class RoleIn(BaseModel):
    role: str


@router.get("")
def list_users(db: Session = Depends(get_read), user: User = Depends(require("owner", "manager"))):
    store = store_scope(user, db)
    rows = db.execute(select(User).where(User.org_id == user.org_id).order_by(User.id)).scalars().all()
    out = []
    for u in rows:
        total = db.execute(select(func.count(Event.id)).where(Event.ack_by == u.id)).scalar() or 0
        fa = db.execute(select(func.count(Event.id)).where(
            Event.ack_by == u.id, Event.status == "false_alarm")).scalar() or 0
        sessions = db.execute(select(func.count(SessionRow.id)).where(
            SessionRow.user_id == u.id, SessionRow.revoked_at.is_(None),
            SessionRow.expires_at > utcnow())).scalar() or 0
        out.append({
            "id": u.id, "email": u.email, "full_name": u.full_name, "role": u.role,
            "role_label": ROLES.get(u.role, u.role), "active": u.is_active,
            "store_id": u.store_id, "sessions": sessions,
            "false_alarm_share": round(fa / total, 2) if total else None,
            "last_login_at": iso(u.last_login_at),
        })
    return {"items": out, "roles": ROLES, "store": store_dto(store)}


@router.post("")
def create_user(payload: UserIn, db: Session = Depends(get_write),
                user: User = Depends(require("owner"))):
    if payload.role not in ROLES:
        raise HTTPException(422, "unknown_role")
    email = payload.email.strip().lower()
    if db.execute(select(User.id).where(User.email == email)).first():
        raise HTTPException(409, "email_taken")
    if len(payload.password) < 8:
        raise HTTPException(422, "weak_password")
    e164 = None
    if payload.phone:
        e164 = normalize_phone(payload.phone)
        if not e164:
            raise HTTPException(422, "invalid_phone")
    u = User(org_id=user.org_id, store_id=user.store_id, email=email,
             full_name=payload.full_name.strip(), role=payload.role,
             password_hash=hash_password(payload.password), is_active=True,
             phone_enc=seal(e164) if e164 else None,
             phone_hash=phone_hash(e164) if e164 else None)
    db.add(u)
    db.flush()
    db.add(Membership(user_id=u.id, store_id=user.store_id or 1, role=payload.role))
    append(db, action="user.create", entity="user", entity_id=u.id, actor=user,
           store_id=u.store_id, payload={"role": u.role})
    return {"ok": True, "id": u.id}


@router.post("/{user_id}/deactivate")
def deactivate(user_id: int, db: Session = Depends(get_write), user: User = Depends(require("owner"))):
    u = db.get(User, user_id)
    if not u:
        raise HTTPException(404, "user_not_found")
    if u.id == user.id:
        raise HTTPException(409, "cannot_deactivate_self")
    owners = db.execute(select(func.count(User.id)).where(
        User.org_id == u.org_id, User.role == "owner", User.is_active.is_(True))).scalar() or 0
    if u.role == "owner" and owners <= 1:
        raise HTTPException(409, {"code": "last_owner", "message": "Соңғы иені өшіруге болмайды"})
    u.is_active = False
    # барлық сессия бірден жойылады (§2 п.3)
    for s in db.execute(select(SessionRow).where(SessionRow.user_id == u.id,
                                                 SessionRow.revoked_at.is_(None))).scalars():
        s.revoked_at = utcnow()
    append(db, action="user.deactivate", entity="user", entity_id=u.id, actor=user, store_id=u.store_id)
    return {"ok": True}


@router.post("/{user_id}/role")
def set_role(user_id: int, payload: RoleIn, db: Session = Depends(get_write),
             user: User = Depends(require("owner"))):
    if payload.role not in ROLES:
        raise HTTPException(422, "unknown_role")
    u = db.get(User, user_id)
    if not u:
        raise HTTPException(404, "user_not_found")
    if u.role == "owner" and payload.role != "owner":
        owners = db.execute(select(func.count(User.id)).where(
            User.org_id == u.org_id, User.role == "owner", User.is_active.is_(True))).scalar() or 0
        if owners <= 1:
            raise HTTPException(409, {"code": "last_owner", "message": "Соңғы иенің рөлін өзгертуге болмайды"})
    prev = u.role
    u.role = payload.role
    append(db, action="user.role", entity="user", entity_id=u.id, actor=user, store_id=u.store_id,
           payload={"from": prev, "to": payload.role})
    return {"ok": True}


@router.post("/{user_id}/revoke-sessions")
def revoke_sessions(user_id: int, db: Session = Depends(get_write),
                    user: User = Depends(require("owner", "manager"))):
    n = 0
    for s in db.execute(select(SessionRow).where(SessionRow.user_id == user_id,
                                                 SessionRow.revoked_at.is_(None))).scalars():
        s.revoked_at = utcnow()
        n += 1
    append(db, action="user.revoke_sessions", entity="user", entity_id=user_id, actor=user,
           store_id=user.store_id, payload={"count": n})
    return {"ok": True, "revoked": n}


@router.get("/settings")
def settings_view(db: Session = Depends(get_read), user: User = Depends(current_user)):
    store = store_scope(user, db)
    return {
        "store": store_dto(store),
        "policy": {
            "retention_days": store.retention_days,
            "retention_policy_verified": store.retention_policy_verified,
            "quiet_hours_enabled": store.quiet_hours_enabled,
            "escalate_after_sec": settings.ESCALATE_AFTER_SEC,
            "media_token_ttl_sec": settings.MEDIA_TOKEN_TTL_SEC,
            "open_hour": store.open_hour, "close_hour": store.close_hour,
            "note": "Барлық мән конфигурация — заңгер растағанша «тексерілмеген» деп белгіленеді.",
        },
        "privacy": {
            "public_gallery_photos": False,
            "third_party_scripts": False,
            "blur": "server-side",
            "original": "encrypted, unblur via signed URL + audit",
            "data_residency": "KZ",
        },
    }
