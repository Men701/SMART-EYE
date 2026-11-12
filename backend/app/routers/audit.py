from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..audit import verify_chain
from ..db import get_read
from ..deps import current_user, require
from ..models import AuditLog, User
from ..utils import iso

router = APIRouter(prefix="/api/audit", tags=["audit"])


@router.get("")
def list_audit(limit: int = Query(100, le=500), action: str | None = None,
               db: Session = Depends(get_read), user: User = Depends(require("owner", "manager"))):
    q = select(AuditLog).order_by(AuditLog.id.desc()).limit(limit)
    if action:
        q = q.where(AuditLog.action == action)
    rows = db.execute(q).scalars().all()
    return {"items": [{
        "id": r.id, "at": iso(r.created_at), "actor": r.actor_label, "action": r.action,
        "entity": r.entity, "entity_id": r.entity_id, "payload": r.payload,
        "hash": r.hash[:16], "prev_hash": r.prev_hash[:16],
    } for r in rows]}


@router.get("/verify")
def verify(db: Session = Depends(get_read), user: User = Depends(require("owner"))):
    """Hash-чейн тұтастығы. Root hash-ты сыртқа якорьлеу керек (§6)."""
    return verify_chain(db)
