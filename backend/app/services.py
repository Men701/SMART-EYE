"""Бизнес-логика: seq, ingest, эскалация, камера денсаулығы, лимиттер."""
from __future__ import annotations

import random
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import HTTPException
from sqlalchemy import delete, func, select, text
from sqlalchemy.orm import Session

from .config import settings
from .db import write_session
from .models import (Camera, Case, CaseMatch, Event, EventAction, FoundItem,
                     Handover, NotificationDelivery, RateHit, Store, StoreSeq)
from .utils import new_ticket_code, normalize_ticket, utcnow

CAMERA_OFFLINE_AFTER_SEC = 45


# ---------------- уақыт ----------------
def store_tz(store: Store | None) -> ZoneInfo:
    try:
        return ZoneInfo(store.tz if store else settings.STORE_TZ_DEFAULT)
    except (ZoneInfoNotFoundError, ValueError):
        return ZoneInfo("UTC")


def store_now(store: Store | None) -> datetime:
    return datetime.now(timezone.utc).astimezone(store_tz(store))


def local_day_bounds_utc(store: Store, day: datetime | None = None) -> tuple[datetime, datetime]:
    """«Бүгінгі оқиғалар» — дүкеннің жергілікті күні бойынша (§9)."""
    tz = store_tz(store)
    now_local = (day or datetime.now(timezone.utc)).astimezone(tz)
    start_local = now_local.replace(hour=0, minute=0, second=0, microsecond=0)
    end_local = start_local + timedelta(days=1)
    return (start_local.astimezone(timezone.utc).replace(tzinfo=None),
            end_local.astimezone(timezone.utc).replace(tzinfo=None))


# ---------------- seq (курсор) ----------------
def next_seq(db: Session, store_id: int) -> int:
    row = db.get(StoreSeq, store_id, with_for_update=True)
    if row is None:
        row = StoreSeq(store_id=store_id, last_seq=0)
        db.add(row)
        db.flush()
        row = db.get(StoreSeq, store_id, with_for_update=True)
    row.last_seq += 1
    db.flush()
    return row.last_seq


# ---------------- ingest ----------------
def ingest_event(db: Session, store: Store, *, event_id: str, type_: str,
                 camera: Camera | None, zone: str = "", confidence: str = "medium",
                 occurred_at: datetime | None = None, pos_match: str = "no_receipt") -> tuple[Event, bool]:
    """Idempotent: event_id бойынша қайталау қабылданбайды (§1 №3)."""
    existing = db.execute(select(Event).where(Event.event_id == event_id)).scalar_one_or_none()
    if existing:
        return existing, False
    now = utcnow()
    occurred = occurred_at or now
    skew = int((now - occurred).total_seconds() * 1000)
    late = (now - occurred) > timedelta(seconds=settings.LATE_EVENT_THRESHOLD_SEC)
    ev = Event(
        store_id=store.id, seq=next_seq(db, store.id), event_id=event_id, type=type_,
        camera_id=camera.id if camera else None, zone=zone, confidence=confidence,
        pos_match=pos_match, occurred_at=occurred, received_at=now,
        clock_skew_ms=skew, late_flag=late, status="new",
        blurred_key=f"blur/{event_id}.jpg", original_key_enc=f"enc:{event_id}",
        duration_sec=20,
    )
    db.add(ev)
    db.flush()
    # клип емес, blur-thumbnail дайын болғанда ескерту кетеді (§1 №8)
    db.add(NotificationDelivery(event_id=ev.id, channel="push", kind="alert",
                                status="sent", sent_at=now,
                                detail="blur-thumbnail дайын") if not late else
           NotificationDelivery(event_id=ev.id, channel="push", kind="alert",
                                status="skipped", detail="кешіккен оқиға — эскалациясыз"))
    db.add(EventAction(event_id=ev.id, action="ingest", payload={"seq": ev.seq, "late": late}))
    db.flush()
    return ev, True


def simulate_event(db: Session, store: Store) -> Event:
    import uuid
    cams = db.execute(select(Camera).where(Camera.store_id == store.id)).scalars().all()
    cam = random.choice(cams) if cams else None
    types = ["payment_not_confirmed", "shelf_concealment", "exit_without_payment",
             "sweethearting", "after_hours_motion"]
    ev, _ = ingest_event(
        db, store, event_id=str(uuid.uuid4()), type_=random.choice(types), camera=cam,
        zone=cam.zone if cam else "", confidence=random.choice(["high", "medium", "low"]),
        pos_match=random.choice(["no_receipt", "receipt_mismatch", "no_receipt"]),
    )
    return ev


# ---------------- эскалация: DB-де, сервер рестартынан аман (§9) ----------------
def escalate_pending(db: Session) -> int:
    """Ack болмаған оқиғаларды эскалацияға шығарады. sweeper әр 5 сек шақырады."""
    cutoff = utcnow() - timedelta(seconds=settings.ESCALATE_AFTER_SEC)
    q = (
        select(Event)
        .where(Event.status == "new", Event.ack_at.is_(None),
               Event.late_flag.is_(False), Event.received_at < cutoff)
        .where(~select(EventAction.id).where(
            EventAction.event_id == Event.id,
            EventAction.action == "demo_scenario",
        ).exists())
        .order_by(Event.id)
    )
    events = db.execute(q).scalars().all()
    made = 0
    for ev in events:
        already = db.execute(
            select(NotificationDelivery.id).where(
                NotificationDelivery.event_id == ev.id,
                NotificationDelivery.kind == "escalation")
        ).first()
        if already:
            continue
        # ack болып қалса — эскалация жіберілмейді (SELECT ... FOR UPDATE тексерісі)
        fresh = db.execute(select(Event.ack_at).where(Event.id == ev.id).with_for_update()).scalar()
        if fresh is not None:
            continue
        db.add(NotificationDelivery(event_id=ev.id, channel="push", kind="escalation",
                                    status="sent", sent_at=utcnow(),
                                    detail="ack жоқ — иеге эскалация"))
        db.add(EventAction(event_id=ev.id, action="escalate", payload={"after_sec": settings.ESCALATE_AFTER_SEC}))
        made += 1
    db.flush()
    return made


# ---------------- камера денсаулығы ----------------
def camera_health(db: Session, store: Store) -> dict:
    cams = db.execute(select(Camera).where(Camera.store_id == store.id, Camera.is_active.is_(True))).scalars().all()
    now = utcnow()
    local = store_now(store)
    is_open_hours = store.open_hour <= local.hour < store.close_hour
    rows = []
    online = offline = 0
    for c in cams:
        alive = c.last_heartbeat_at is not None and (now - c.last_heartbeat_at).total_seconds() < CAMERA_OFFLINE_AFTER_SEC
        if alive:
            online += 1
            state = "online"
        else:
            offline += 1
            state = "offline" if is_open_hours else "scheduled_off"
        rows.append({"id": c.id, "name": c.name, "zone": c.zone, "state": state,
                     "last_heartbeat_at": c.last_heartbeat_at.isoformat() + "Z" if c.last_heartbeat_at else None})
    # §1 №5: «тыныш» тек жүйе шынымен көріп тұрғанда
    if not is_open_hours:
        verdict = "store_closed"
    elif online == 0:
        verdict = "system_blind"
    elif offline > 0:
        verdict = "partially_blind"
    else:
        verdict = "watching"
    return {"cameras": rows, "online": online, "offline": offline,
            "is_open_hours": is_open_hours, "verdict": verdict,
            "checked_at": now.isoformat() + "Z", "demo_mode": settings.SEED_DEMO}


def refresh_demo_heartbeats() -> int:
    """Демо-стенд: «желіде» камералар heartbeat-ін жаңартып отырады.

    Әдейі оффлайн қосылған камераның heartbeat-і ескі (1 жыл) — сондықтан ол
    қайта «желіге» шықпайды және дашбордтағы «жүйе көрмей тұр» күйі сақталады.
    """
    with write_session() as db:
        now = utcnow()
        cams = db.execute(select(Camera)).scalars().all()
        n = 0
        for c in cams:
            lh = c.last_heartbeat_at
            if lh is None or (now - lh).total_seconds() < 300:
                c.last_heartbeat_at = now
                n += 1
        return n


# ---------------- rate limit ----------------
def rate_limited(bucket: str, limit: int, window: timedelta) -> bool:
    """Лимит санағы ӨЗ транзакциясында жазылады.

    Бұрын осы жазба сұраныстың негізгі транзакциясында тұрды: қате жауап
    (401/422) кезінде get_write rollback жасап, санақты жойып жіберетін.
    Нәтижесінде brute-force лимиті ешқашан жұмыс істемеді. Енді әр әрекет
    дереу commit болады.
    """
    with write_session() as db:
        now = utcnow()
        db.execute(delete(RateHit).where(RateHit.created_at < now - timedelta(days=2)))
        cnt = db.execute(select(func.count(RateHit.id)).where(
            RateHit.bucket == bucket, RateHit.created_at > now - window)).scalar() or 0
        if cnt >= limit:
            return True
        db.add(RateHit(bucket=bucket))
        return False


def purge_item(db: Session, item: FoundItem) -> None:
    """Затты жою — бір жерде, барлық жолдан бірдей.

    - ашық іс (approved/reserved) → 409
    - қолхаты бар зат жойылмайды (аудит үшін)
    - ұсынылған/қабылданбаған сәйкестік жолдары (CaseMatch) алдымен өшеді,
      әйтпесе FK бұзылып, 500 шығатын еді.
    """
    if item.status == "reserved" or db.execute(select(CaseMatch.id).where(
            CaseMatch.item_id == item.id, CaseMatch.status == "approved")).first():
        raise HTTPException(409, {"code": "open_case", "message": "Зат резервте — жоюға болмайды"})
    if db.execute(select(Handover.id).where(Handover.item_id == item.id)).first():
        raise HTTPException(409, {"code": "has_handover", "message": "Қолхаты бар зат жойылмайды"})
    db.execute(delete(CaseMatch).where(CaseMatch.item_id == item.id))
    db.delete(item)
    db.flush()


def unique_ticket_code(db: Session) -> str:
    for _ in range(10):
        code = normalize_ticket(new_ticket_code())
        exists = db.execute(select(Case.id).where(Case.code == code)).first()
        if not exists:
            return code
    raise RuntimeError("code_collision")
