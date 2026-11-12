"""LAB 10 панелі: primary-ға жазу, standby-дан оқу — нақты өлшенетін дәлелмен."""
from __future__ import annotations

import json
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from ..audit import append
from ..db import IS_POSTGRES, get_read, get_write, ping, read_engine, replication_lag_seconds, write_engine
from ..deps import current_user, require, store_scope
from ..fsm import CATEGORIES
from ..models import Event, FoundItem, User
from ..serializers import item_dto
from ..services import local_day_bounds_utc, purge_item
from ..utils import iso, mask_contact, mask_phone, normalize_phone, phone_hash, utcnow

router = APIRouter(prefix="/api/lab", tags=["lab"])


@router.get("/status")
def status():
    write_node = ping(write_engine)
    read_node = ping(read_engine)
    same = str(write_engine.url) == str(read_engine.url)
    lag = replication_lag_seconds()
    # standby read-only екенін серверден сұраймыз (бұрын тек select 1 орындалатын — дәлел емес еді)
    read_only_enforced = None
    if IS_POSTGRES:
        try:
            with read_engine.connect() as conn:
                ro = conn.execute(text("select current_setting('default_transaction_read_only')")).scalar()
                read_only_enforced = str(ro).lower() == "on"
        except Exception:  # noqa: BLE001
            read_only_enforced = False
    return {
        "mode": "streaming_replication" if IS_POSTGRES and not same else
                ("single_node_demo" if not IS_POSTGRES else "single_node"),
        "write_node": write_node,
        "read_node": read_node,
        "same_node": same,
        "lag_seconds": lag,
        "read_only_enforced": read_only_enforced,
        "checked_at": iso(utcnow()),
        "ingest_key_hint": "X-Ingest-Key: edge құрылғыға бөлек берілетін кілт (INGEST_KEY)",
    }


@router.get("/items")
def lab_items(db: Session = Depends(get_read), user: User = Depends(current_user)):
    """Тізім әрқашан READ (standby) қозғалтқышынан оқылады."""
    store = store_scope(user, db)
    rows = db.execute(
        select(FoundItem).where(FoundItem.store_id == store.id).order_by(FoundItem.id.desc()).limit(200)
    ).scalars().all()
    node = ping(read_engine)
    return {
        "read_from": node,
        "items": [{
            "id": i.id, "created_at": iso(i.found_at), "title": i.title,
            "category": i.category, "category_label": CATEGORIES.get(i.category, i.category),
            "slot": i.slot, "contact": i.contact_masked or "—",
            "status": i.status, "public_visible": i.public_visible,
        } for i in rows],
        "count": len(rows),
    }


@router.post("/items")
def lab_create(payload: dict, db: Session = Depends(get_write),
               user: User = Depends(require("owner", "manager"))):
    """Скриншоттағы форма: атауы, санаты, табылған орны, байланыс. Жазу — PRIMARY-ға."""
    store = store_scope(user, db)
    title = (payload.get("title") or "").strip()
    category = payload.get("category") or "other"
    slot = (payload.get("slot") or "").strip()
    contact = (payload.get("contact") or "").strip()
    if len(title) < 2:
        raise HTTPException(422, "title_required")
    if category not in CATEGORIES:
        raise HTTPException(422, "unknown_category")
    e164 = normalize_phone(contact) if contact else None
    it = FoundItem(
        store_id=store.id, title=title, category=category, slot=slot, status="stored",
        found_at=utcnow(), hold_until=utcnow() + timedelta(days=store.retention_days),
        contact_masked=mask_phone(e164) if e164 else mask_contact(contact),
        contact_hash=phone_hash(e164) if e164 else "",
        photo_blur_key="blur/demo" if payload.get("photo") else None,
        public_visible=False,
    )
    db.add(it)
    db.flush()
    append(db, action="lab.insert", entity="item", entity_id=it.id, actor=user, store_id=store.id,
           payload={"title": title, "category": category, "node": "primary"})
    # оқу standby-дан: репликация кідірісін көрсету үшін
    return {"ok": True, "wrote_to": ping(write_engine), "item": item_dto(it)}


@router.delete("/items/{item_id}")
def lab_delete(item_id: int, db: Session = Depends(get_write),
               user: User = Depends(require("owner", "manager"))):
    it = db.get(FoundItem, item_id)
    if not it:
        raise HTTPException(404, "item_not_found")
    append(db, action="lab.delete", entity="item", entity_id=it.id, actor=user, store_id=it.store_id,
           payload={"title": it.title}, flush=False)
    purge_item(db, it)     # ашық іс/қолхат тексерісі және FK тазалау бір жерде
    return {"ok": True, "deleted_from": ping(write_engine)}


@router.get("/stats")
def stats(db: Session = Depends(get_read), user: User = Depends(current_user)):
    store = store_scope(user, db)
    start, end = local_day_bounds_utc(store)
    items = db.execute(select(func.count(FoundItem.id)).where(FoundItem.store_id == store.id)).scalar() or 0
    events = db.execute(select(func.count(Event.id)).where(Event.store_id == store.id)).scalar() or 0
    today = db.execute(select(func.count(Event.id)).where(
        Event.store_id == store.id, Event.received_at >= start, Event.received_at < end)).scalar() or 0
    return {"items_read_from_standby": items, "events_total": events,
            "events_today_local": today, "store_tz": store.tz,
            "read_node": ping(read_engine)}
