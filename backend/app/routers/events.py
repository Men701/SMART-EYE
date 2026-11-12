from __future__ import annotations

import asyncio
import hmac
import json
import uuid
from datetime import datetime, timezone
from typing import Iterator

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import StreamingResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..audit import append
from ..config import settings
from ..db import get_read, get_write, read_session
from ..deps import current_user, require, store_scope
from ..fsm import EVENT_STATUS, FALSE_ALARM_REASONS, check
from ..models import Camera, Event, EventAction, LabelRevision, NotificationDelivery, Store, User
from ..schemas import AckIn, ClassifyIn, IngestIn, LostItemSimulationIn, ResolveIn, UnblurIn
from ..security import sign_token
from ..serializers import event_dto, is_demo_event
from ..services import ingest_event, next_seq
from ..utils import iso, utcnow

router = APIRouter(prefix="/api/events", tags=["events"])

HIDDEN_FOR_STAFF = {"sweethearting"}


def _visible(e: Event, user: User) -> bool:
    if e.type in HIDDEN_FOR_STAFF and user.role not in ("owner", "manager"):
        return False
    return True


def _escalated_ids(db: Session, ids: list[int]) -> set[int]:
    if not ids:
        return set()
    rows = db.execute(
        select(NotificationDelivery.event_id).where(
            NotificationDelivery.event_id.in_(ids),
            NotificationDelivery.kind == "escalation")
    ).scalars().all()
    return set(rows)


def _get(db: Session, event_id: int, user: User) -> Event:
    e = db.get(Event, event_id)
    if not e:
        raise HTTPException(404, "event_not_found")
    if not _visible(e, user):
        raise HTTPException(404, "event_not_found")  # бар екенін де жасырамыз
    return e


@router.get("")
def list_events(
    limit: int = Query(20, ge=1, le=100),
    before_seq: int | None = None,
    status: str | None = None,
    need_ack: bool = False,
    db: Session = Depends(get_read),
    user: User = Depends(current_user),
):
    """Cursor pagination: offset жоқ (§3.5 — лента ығыспайды)."""
    store = store_scope(user, db)
    q = select(Event).where(Event.store_id == store.id)
    if before_seq is not None:
        q = q.where(Event.seq < before_seq)
    if status:
        q = q.where(Event.status == status)
    if need_ack:
        q = q.where(Event.ack_at.is_(None))
    if user.role in ("cashier", "guard"):
        q = q.where(Event.type.notin_(HIDDEN_FOR_STAFF))
    events = db.execute(q.order_by(Event.seq.desc()).limit(limit)).scalars().all()
    esc = _escalated_ids(db, [e.id for e in events])
    # санақ да рөлге сай: кассир жасырын оқиғаның санын да көрмеуі керек
    unacked_q = select(func.count(Event.id)).where(Event.store_id == store.id, Event.ack_at.is_(None))
    if user.role in ("cashier", "guard"):
        unacked_q = unacked_q.where(Event.type.notin_(HIDDEN_FOR_STAFF))
    return {
        "items": [event_dto(e, db, e.id in esc) for e in events],
        "next_cursor": events[-1].seq if len(events) == limit else None,
        "unacked": db.execute(unacked_q).scalar() or 0,
    }


@router.get("/stream")
async def stream(request: Request, last_seq: int = Query(0), user: User = Depends(current_user)):
    """SSE: бір бағытты ағын. `Last-Event-ID` браузерде дайын, polling — резервте."""
    header_seq = request.headers.get("last-event-id")
    start = int(header_seq) if header_seq and header_seq.isdigit() else last_seq

    def poll(cursor: int) -> tuple[list[str], int]:
        with read_session() as db:
            rows = db.execute(
                select(Event).where(Event.store_id == user.store_id, Event.seq > cursor)
                .order_by(Event.seq.asc()).limit(20)
            ).scalars().all()
            out: list[str] = []
            for e in rows:
                cursor = max(cursor, e.seq)
                if not _visible(e, user):
                    continue
                out.append(json.dumps(event_dto(e, db), ensure_ascii=False))
        return out, cursor

    async def gen():
        cursor = start
        idle = 0
        yield "retry: 3000\n\n"
        while True:
            if await request.is_disconnected():
                break
            try:
                payloads, cursor = await asyncio.to_thread(poll, cursor)
                if payloads:
                    idle = 0
                    for p in payloads:
                        seq = json.loads(p)["seq"]
                        yield f"id: {seq}\nevent: event\ndata: {p}\n\n"
                else:
                    idle += 1
                    if idle % 10 == 0:
                        yield f": ping {iso(utcnow())}\n\n"
            except Exception as exc:  # noqa: BLE001
                yield f"event: error\ndata: {json.dumps({'error': str(exc)[:120]})}\n\n"
            await asyncio.sleep(1.5)

    return StreamingResponse(gen(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no",
                                      "Connection": "keep-alive"})


@router.get("/{event_id}")
def get_event(event_id: int, db: Session = Depends(get_read), user: User = Depends(current_user)):
    e = _get(db, event_id, user)
    esc = _escalated_ids(db, [e.id])
    actions = db.execute(
        select(EventAction).where(EventAction.event_id == e.id).order_by(EventAction.id.asc())
    ).scalars().all()
    revisions = db.execute(
        select(LabelRevision).where(LabelRevision.event_id == e.id).order_by(LabelRevision.id.asc())
    ).scalars().all()
    dto = event_dto(e, db, e.id in esc)
    dto["actions"] = [{"action": a.action, "at": iso(a.created_at),
                       "actor": (db.get(User, a.actor_id).full_name if a.actor_id else "жүйе"),
                       "payload": a.payload} for a in actions]
    dto["label_revisions"] = [{"label": r.label, "reason": r.reason, "at": iso(r.created_at)} for r in revisions]
    dto["can"] = {
        "ack": e.ack_at is None,
        "classify": e.status == "new" and user.role in ("owner", "manager"),
        "resolve": e.status == "confirmed" and user.role in ("owner", "manager"),
        "unblur": user.role in ("owner", "manager") and not is_demo_event(e, db),
    }
    return dto


def _check_version(e: Event, version: int | None) -> None:
    if version is not None and version != e.version:
        raise HTTPException(409, {
            "code": "version_conflict",
            "message": "Бұл оқиғаны басқа қызметкер өзгертті. Жаңартып, қайталаңыз.",
            "current_version": e.version,
        })


@router.post("/{event_id}/ack")
def ack(event_id: int, payload: AckIn, db: Session = Depends(get_write),
        user: User = Depends(current_user)):
    """Ack — эскалацияны тоқтатады, ML белгісін өзгертпейді."""
    e = _get(db, event_id, user)
    if e.ack_at is not None:
        return {"ok": True, "already": True, "ack_at": iso(e.ack_at)}
    e.ack_at = utcnow()
    e.ack_by = user.id
    e.version += 1
    db.add(EventAction(event_id=e.id, action="ack", actor_id=user.id, payload={}))
    append(db, action="event.ack", entity="event", entity_id=e.id, actor=user,
           store_id=e.store_id, payload={"seq": e.seq})
    return {"ok": True, "version": e.version}


@router.post("/{event_id}/classify")
def classify(event_id: int, payload: ClassifyIn, db: Session = Depends(get_write),
             user: User = Depends(require("owner", "manager"))):
    e = _get(db, event_id, user)
    _check_version(e, payload.version)
    check(EVENT_STATUS, e.status, payload.verdict)
    if payload.verdict == "false_alarm":
        if payload.reason not in FALSE_ALARM_REASONS:
            raise HTTPException(422, "false_alarm_reason_required")
        e.false_alarm_reason = payload.reason
    if e.ack_at is None:
        e.ack_at, e.ack_by = utcnow(), user.id
    prev = e.status
    e.status = payload.verdict
    e.version += 1
    db.add(EventAction(event_id=e.id, action="classify", actor_id=user.id,
                       payload={"from": prev, "to": payload.verdict, "reason": payload.reason}))
    db.add(LabelRevision(event_id=e.id, label=payload.verdict, reason=payload.reason or "",
                         actor_id=user.id))
    append(db, action="event.classify", entity="event", entity_id=e.id, actor=user,
           store_id=e.store_id, payload={"verdict": payload.verdict, "reason": payload.reason})
    return {"ok": True, "status": e.status, "version": e.version}


@router.post("/{event_id}/resolve")
def resolve(event_id: int, payload: ResolveIn, db: Session = Depends(get_write),
            user: User = Depends(require("owner", "manager"))):
    e = _get(db, event_id, user)
    _check_version(e, payload.version)
    check(EVENT_STATUS, e.status, "resolved")
    e.status = "resolved"
    e.resolved_at = utcnow()
    e.resolved_by = user.id
    e.resolution_note = payload.note
    e.version += 1
    db.add(EventAction(event_id=e.id, action="resolve", actor_id=user.id, payload={"note": payload.note}))
    append(db, action="event.resolve", entity="event", entity_id=e.id, actor=user,
           store_id=e.store_id, payload={"note": payload.note})
    return {"ok": True, "status": e.status, "version": e.version}


@router.post("/{event_id}/unblur")
def unblur(event_id: int, payload: UnblurIn, db: Session = Depends(get_write),
           user: User = Depends(require("owner", "manager"))):
    """Себеп міндетті → 5 мин signed URL → audit log (§3.3)."""
    e = _get(db, event_id, user)
    if is_demo_event(e, db):
        raise HTTPException(409, "demo_media_unavailable")
    token = sign_token({"kind": "unblur", "event_id": e.id, "actor": user.id},
                       settings.MEDIA_TOKEN_TTL_SEC)
    db.add(EventAction(event_id=e.id, action="unblur", actor_id=user.id,
                       payload={"reason": payload.reason}))
    append(db, action="event.unblur", entity="event", entity_id=e.id, actor=user,
           store_id=e.store_id, payload={"reason": payload.reason})
    return {"ok": True, "url": f"/api/media/reveal/{e.id}?t={token}",
            "expires_in": settings.MEDIA_TOKEN_TTL_SEC}


@router.post("/simulate/lost-item")
def simulate_lost_item(payload: LostItemSimulationIn, db: Session = Depends(get_write),
                       user: User = Depends(require("owner", "manager"))):
    """Жасанды сценарийді primary-ге тіркейді; камера, POS және адам тұлғасы қолданылмайды."""
    if not settings.SEED_DEMO:
        raise HTTPException(404, "demo_mode_disabled")
    store = store_scope(user, db)
    now = utcnow()
    tracks = {"object": "O-07", "owner": "P-14", "scope": "бір демо сценарийі"}
    if payload.scenario == "picked":
        tracks["picker"] = "P-15"

    if payload.scenario == "left":
        type_ = "unattended_item"
        summary = "Зат орнында қалды, бастапқы анонимді трек алыстады. Адам тексеруі қажет."
    else:
        type_ = "item_taken_review"
        summary = "Екінші анонимді трек затқа жақындады. Бұл айыптау емес; адам тексеруі қажет."

    event = Event(
        store_id=store.id, seq=next_seq(db, store.id), event_id=f"demo-{uuid.uuid4()}",
        type=type_, camera_id=None, zone="Касса аймағы · демо сценарий",
        confidence="medium", pos_match="not_checked", occurred_at=now, received_at=now,
        clock_skew_ms=0, late_flag=False, status="new", duration_sec=0,
        blurred_key=None, original_key_enc=None,
    )
    db.add(event)
    db.flush()
    action_payload = {
        "scenario": payload.scenario, "summary": summary, "tracks": tracks,
        "demo_only": True, "identity_known": False, "face_recognition": False,
        "pos_checked": False, "human_review_required": True,
    }
    db.add(EventAction(event_id=event.id, action="demo_scenario", actor_id=user.id,
                       payload=action_payload))
    append(db, action="event.demo_simulate", entity="event", entity_id=event.id,
           actor=user, store_id=store.id, payload=action_payload)
    db.flush()
    return {"ok": True, "demo": True, "primary_written": True,
            "event": {"id": event.id, "seq": event.seq, "type": type_},
            "tracks": tracks, "human_review_required": True,
            "message": "Синтетикалық оқиға primary-де сақталды; сыртқы хабарлама жіберілген жоқ."}


@router.post("/simulate")
def simulate(db: Session = Depends(get_write), user: User = Depends(require("owner", "manager"))):
    from ..services import simulate_event
    store = store_scope(user, db)
    ev = simulate_event(db, store)
    append(db, action="event.simulate", entity="event", entity_id=ev.id, actor=user, store_id=store.id)
    return {"ok": True, "event": event_dto(ev, db)}


@router.post("/ingest")
def ingest(payload: IngestIn, request: Request, db: Session = Depends(get_write)):
    """Edge → сервер. `event_id` бойынша idempotent. X-Ingest-Key талап етіледі."""
    # Ингест кілті SECRET_KEY-тен БӨЛЕК (бұрын оның алғашқы 16 таңбасы еді — JWT құпиясы ағатын).
    key = request.headers.get("x-ingest-key", "")
    if not hmac.compare_digest(key.encode("utf-8"), settings.INGEST_KEY.encode("utf-8")):
        raise HTTPException(401, "bad_ingest_key")
    store = db.execute(select(Store).where(Store.slug == payload.store_slug)).scalar_one_or_none()
    if not store:
        raise HTTPException(404, "store_not_found")
    cam = db.execute(select(Camera).where(Camera.store_id == store.id,
                                          Camera.name == payload.camera_name)).scalar_one_or_none()
    if cam is not None:
        cam.last_heartbeat_at = utcnow()
    occurred = None
    if payload.occurred_at:
        try:
            dt = datetime.fromisoformat(payload.occurred_at.replace("Z", "+00:00"))
        except ValueError:
            raise HTTPException(422, "invalid_occurred_at") from None
        # базада UTC naive; белгісі бар мән UTC-ға аударылады (бұрын офсет елемеленетін)
        occurred = dt.astimezone(timezone.utc).replace(tzinfo=None) if dt.tzinfo else dt
    ev, created = ingest_event(db, store, event_id=payload.event_id, type_=payload.type,
                               camera=cam, zone=payload.zone, confidence=payload.confidence,
                               occurred_at=occurred, pos_match=payload.pos_match)
    return {"ok": True, "created": created, "seq": ev.seq, "id": ev.id, "event_id": ev.event_id}
