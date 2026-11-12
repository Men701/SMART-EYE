"""Audit log — append-only hash-чейн (§6). Әр жазба алдыңғыға байланысады."""
from __future__ import annotations

import threading

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import AuditLog, User
from .utils import chain_hash, utcnow

_lock = threading.Lock()


def append(db: Session, *, action: str, entity: str = "", entity_id: str | int = "",
           payload: dict | None = None, actor: User | None = None,
           actor_label: str | None = None, store_id: int | None = None,
           flush: bool = True) -> AuditLog:
    """Жазба қосады. Ауыр емес, бірақ әр әрекет үшін шақырылады."""
    with _lock:
        last = db.execute(select(AuditLog.hash).order_by(AuditLog.id.desc()).limit(1)).scalar() or ""
        now = utcnow()
        body = {
            "action": action, "entity": entity, "entity_id": str(entity_id),
            "payload": payload or {},
            "actor": actor.id if actor else None,
            "store": store_id,
            "at": now.isoformat(),
        }
        row = AuditLog(
            store_id=store_id, actor_id=actor.id if actor else None,
            actor_label=actor_label or (actor.email if actor else "system"),
            action=action, entity=entity, entity_id=str(entity_id),
            payload=payload or {}, prev_hash=last, hash=chain_hash(last, body),
            created_at=now,
        )
        db.add(row)
        if flush:
            db.flush()
        return row


def verify_chain(db: Session, limit: int = 5000) -> dict:
    rows = db.execute(select(AuditLog).order_by(AuditLog.id.asc()).limit(limit)).scalars().all()
    prev = ""
    broken: list[int] = []
    for r in rows:
        body = {
            "action": r.action, "entity": r.entity, "entity_id": str(r.entity_id),
            "payload": r.payload or {}, "actor": r.actor_id, "store": r.store_id,
            "at": r.created_at.isoformat(),
        }
        # created_at microsecond дәлдігі сақталады, сондықтан қайта есептеу сәйкес келеді
        if r.prev_hash != prev or chain_hash(prev, body) != r.hash:
            broken.append(r.id)
        prev = r.hash
    return {"checked": len(rows), "broken": broken, "ok": not broken,
            "head": rows[-1].hash if rows else ""}
