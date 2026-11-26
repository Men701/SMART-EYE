"""ORM → JSON. Фото/бренд/дәл уақыт сыртқа кетпейтінін осы жерде бақылаймыз."""
from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from .fsm import CATEGORIES, EVENT_TYPES, FALSE_ALARM_REASONS, ITEM_STATUS
from .models import Camera, Event, EventAction, FoundItem, Store, User
from .utils import format_ticket, iso


def camera_dto(c: Camera) -> dict:
    return {
        "id": c.id, "name": c.name, "zone": c.zone, "active": c.is_active,
        "last_heartbeat_at": iso(c.last_heartbeat_at),
    }


def is_demo_event(event: Event, db: Session) -> bool:
    return db.execute(select(EventAction.id).where(
        EventAction.event_id == event.id, EventAction.action == "demo_scenario"
    ).limit(1)).first() is not None


def event_dto(e: Event, db: Session, escalated: bool = False) -> dict:
    demo = is_demo_event(e, db)
    cam = db.get(Camera, e.camera_id) if e.camera_id else None
    ack_user = db.get(User, e.ack_by) if e.ack_by else None
    res_user = db.get(User, e.resolved_by) if e.resolved_by else None
    return {
        "id": e.id, "seq": e.seq, "type": e.type, "demo": demo,
        "type_label": EVENT_TYPES.get(e.type, e.type),
        "camera": cam.name if cam else None,
        "zone": e.zone, "confidence": e.confidence, "pos_match": e.pos_match,
        "occurred_at": iso(e.occurred_at), "received_at": iso(e.received_at),
        "late": e.late_flag, "clock_skew_ms": e.clock_skew_ms,
        "status": e.status,
        "ack_at": iso(e.ack_at), "ack_by": ack_user.full_name if ack_user else None,
        "false_alarm_reason": e.false_alarm_reason,
        "false_alarm_reason_label": FALSE_ALARM_REASONS.get(e.false_alarm_reason or "", ""),
        "resolved_at": iso(e.resolved_at),
        "resolved_by": res_user.full_name if res_user else None,
        "resolution_note": e.resolution_note,
        "version": e.version, "duration_sec": e.duration_sec,
        "escalated": escalated,
        "thumb_url": f"/api/media/thumb/{e.id}",
        "action_url": f"/app/events/{e.id}",
    }


def item_dto(i: FoundItem, *, staff: bool = True) -> dict:
    d = {
        "id": i.id, "title": i.title, "category": i.category,
        "category_label": CATEGORIES.get(i.category, i.category),
        "slot": i.slot, "status": i.status,
        "found_at": iso(i.found_at), "hold_until": iso(i.hold_until),
        "risk_tier": i.risk_tier, "notes": i.notes,
        "public_visible": i.public_visible, "version": i.version,
        "secret_hint": i.secret_hint if staff else "",
        "has_photo": bool(i.photo_blur_key),
        "thumb_url": f"/api/media/item/{i.id}" if i.photo_blur_key else None,
        "allowed_transitions": sorted(n for n in ITEM_STATUS.get(i.status, set())),
    }
    return d


def public_item_dto(i: FoundItem) -> dict:
    """§4.1/§4.4: тек санат + күн + дүкен. Фото, бренд, модель, уақыт жоқ."""
    return {
        "category": i.category,
        "category_label": CATEGORIES.get(i.category, i.category),
        "found_date": (iso(i.found_at) or "")[:10],
        "held": True,
    }


def case_dto(c, db: Session, *, include_token: bool = False) -> dict:
    return {
        "id": c.id, "code": format_ticket(c.code), "status": c.status,
        "category": c.category, "category_label": CATEGORIES.get(c.category, c.category),
        "day": c.day, "window_from": c.window_from, "window_to": c.window_to,
        "description": c.description, "channel": c.channel,
        "verified": bool(c.verified_at), "created_at": iso(c.created_at),
        "decided_at": iso(c.decided_at), "staff_note": c.staff_note,
    }


def store_dto(s: Store) -> dict:
    return {
        "id": s.id, "slug": s.slug, "name": s.name, "address": s.address,
        "tz": s.tz, "phone": s.phone, "brand_color": s.brand_color,
        "open_hour": s.open_hour, "close_hour": s.close_hour,
        "retention_days": s.retention_days,
        "retention_policy_verified": s.retention_policy_verified,
    }
