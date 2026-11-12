from __future__ import annotations

from datetime import timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..db import get_read
from ..deps import current_user, store_scope
from ..models import Case, Event, FoundItem, NotificationDelivery, User
from ..serializers import event_dto, item_dto, store_dto
from ..services import camera_health, local_day_bounds_utc, store_now
from ..utils import iso, utcnow

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])


@router.get("")
def dashboard(db: Session = Depends(get_read), user: User = Depends(current_user)):
    store = store_scope(user, db)
    start, end = local_day_bounds_utc(store)
    now = utcnow()

    hidden = ("sweethearting",) if user.role in ("cashier", "guard") else ()
    base = [Event.store_id == store.id, Event.received_at >= start, Event.received_at < end]
    if hidden:
        base.append(Event.type.notin_(hidden))

    total_today = db.execute(select(func.count(Event.id)).where(*base)).scalar() or 0
    unacked = db.execute(select(func.count(Event.id)).where(
        *base, Event.ack_at.is_(None))).scalar() or 0
    confirmed = db.execute(select(func.count(Event.id)).where(
        *base, Event.status.in_(("confirmed", "resolved")))).scalar() or 0
    false_alarm = db.execute(select(func.count(Event.id)).where(
        *base, Event.status == "false_alarm")).scalar() or 0
    late = db.execute(select(func.count(Event.id)).where(*base, Event.late_flag.is_(True))).scalar() or 0

    # эскалация санағы: тек осы дүкен және рөлге рұқсат етілген оқиғалар
    esc_q = (select(func.count(NotificationDelivery.id))
             .join(Event, Event.id == NotificationDelivery.event_id)
             .where(NotificationDelivery.kind == "escalation", Event.ack_at.is_(None),
                    Event.store_id == store.id, Event.received_at >= start))
    if hidden:
        esc_q = esc_q.where(Event.type.notin_(hidden))
    escalated = db.execute(esc_q).scalar() or 0

    last_events = db.execute(select(Event).where(*base).order_by(Event.seq.desc()).limit(5)).scalars().all()

    stored = db.execute(select(func.count(FoundItem.id)).where(
        FoundItem.store_id == store.id, FoundItem.status == "stored")).scalar() or 0
    reserved = db.execute(select(func.count(FoundItem.id)).where(
        FoundItem.store_id == store.id, FoundItem.status == "reserved")).scalar() or 0
    hold_warn = db.execute(select(func.count(FoundItem.id)).where(
        FoundItem.store_id == store.id, FoundItem.status == "stored",
        FoundItem.hold_until.is_not(None), FoundItem.hold_until < now + timedelta(days=5))).scalar() or 0
    open_cases = db.execute(select(func.count(Case.id)).where(
        Case.store_id == store.id, Case.status.in_(("submitted", "in_review", "needs_info")))).scalar() or 0

    # ROI: расталған және болжамды бөлек (§10 P1)
    confirmed_minor = db.execute(select(func.coalesce(func.sum(Event.amount_minor), 0)).where(
        *base, Event.status.in_(("confirmed", "resolved")))).scalar() or 0
    estimated_minor = db.execute(select(func.coalesce(func.sum(Event.amount_minor), 0)).where(
        *base, Event.status == "new")).scalar() or 0

    health = camera_health(db, store)
    # §1 №5: «тыныш» деген сөз тек жүйе шынымен көріп тұрғанда айтылады
    if health["verdict"] == "watching":
        quiet_state = {"key": "all_clear", "tone": "ok",
                       "text": "Барлық камера желіде, жаңа ескерту жоқ"}
    elif health["verdict"] == "partially_blind":
        quiet_state = {"key": "partially_blind", "tone": "warn",
                       "text": f"Назар: {health['offline']} камера оффлайн — жүйе толық көрмей тұр"}
    elif health["verdict"] == "system_blind":
        quiet_state = {"key": "system_blind", "tone": "danger",
                       "text": "Жүйе көрмей тұр: камералар оффлайн. «Тыныш» деп есептеуге болмайды"}
    else:
        quiet_state = {"key": "store_closed", "tone": "muted",
                       "text": "Дүкен жабық — бақылау кестесі бойынша өшірілген"}

    return {
        "store": store_dto(store),
        "local_now": iso(store_now(store).replace(tzinfo=None)),
        "tz": store.tz,
        "counts": {"today": total_today, "unacked": unacked, "confirmed": confirmed,
                   "false_alarm": false_alarm, "late": late, "escalated": escalated,
                   "items_stored": stored, "items_reserved": reserved,
                   "hold_warning": hold_warn, "open_cases": open_cases},
        "roi": {"confirmed_minor": confirmed_minor, "estimated_minor": estimated_minor,
                "currency": "KZT",
                "disclaimer": "Болжам бөлек көрсетіледі — расталған сома ғана есепке кіреді."},
        "cameras": health,
        "quiet_state": quiet_state,
        "last_events": [event_dto(e, db) for e in last_events],
        "warnings": [w for w in [
            {"key": "hold", "text": f"{hold_warn} заттың сақтау мерзімі жақындап қалды"} if hold_warn else None,
            {"key": "cases", "text": f"{open_cases} клиент өтінімі қарауды күтіп тұр"} if open_cases else None,
            {"key": "late", "text": f"{late} кешіккен оқиға (edge оффлайн болған)"} if late else None,
        ] if w],
        "owner_anomalies": _anomalies(db, store.id),
    }


def _anomalies(db: Session, store_id: int) -> list[dict]:
    """§3.4: жалған дабыл үлесі бойынша аномалия — тек иеге."""
    rows = db.execute(
        select(Event.ack_by, func.count(Event.id)).where(
            Event.store_id == store_id, Event.ack_by.is_not(None),
            Event.status == "false_alarm")
        .group_by(Event.ack_by)
    ).all()
    out = []
    for user_id, cnt in rows:
        total = db.execute(select(func.count(Event.id)).where(
            Event.store_id == store_id, Event.ack_by == user_id)).scalar() or 1
        share = cnt / total
        if total >= 3 and share >= 0.6:
            u = db.get(User, user_id)
            out.append({"key": "false_alarm_share", "user": u.full_name if u else str(user_id),
                        "share": round(share, 2), "total": total,
                        "text": f"{u.full_name if u else user_id}: жалған дабыл үлесі {round(share*100)}%"})
    return out
