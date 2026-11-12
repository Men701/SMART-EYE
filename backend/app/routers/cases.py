from __future__ import annotations

import re
import secrets
from datetime import date, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..audit import append
from ..config import settings
from ..crypto import seal, unseal
from ..db import get_primary_read, get_read, get_write
from ..deps import current_user, require, store_scope
from ..fsm import CASE_STATUS, CATEGORIES, FORBIDDEN_PUBLIC, ITEM_STATUS, check
from ..models import Case, CaseMatch, FoundItem, Handover, Store, User
from ..schemas import CaseDecisionIn, HandoverIn, PublicCaseIn
from ..security import sha256_hex
from ..serializers import case_dto, public_item_dto, store_dto
from ..services import local_day_bounds_utc, rate_limited, unique_ticket_code
from ..utils import format_ticket, iso, mask_phone, new_token, normalize_phone, phone_hash, utcnow

public = APIRouter(prefix="/api/public", tags=["public"])
staff = APIRouter(prefix="/api/cases", tags=["cases"])

UNIFORM_ANSWER = "Өтінішіңіз қабылданды. Қызметкер тексереді, 24 сағат ішінде хабарлаймыз."
DAY_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
TIME_RE = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")


def release_reservation(db: Session, case: Case) -> None:
    """Іс резервтен шықса (rejected/expired): зат қайта «сақтауда» болады.

    Бұрын резерв ешқашан босамады — зат сонда «резервте» күйінде қалып қоятын.
    """
    m = db.execute(select(CaseMatch).where(
        CaseMatch.case_id == case.id, CaseMatch.status == "approved")).scalar_one_or_none()
    if m is None:
        return
    m.status = "rejected"
    item = db.get(FoundItem, m.item_id)
    if item is not None and item.status == "reserved":
        check(ITEM_STATUS, item.status, "stored")
        item.status = "stored"
        item.version += 1
    db.flush()


# =============== КЛИЕНТ ПОРТАЛЫ (тіркеусіз) ===============
@public.get("/stores/{slug}")
def public_store(slug: str, db: Session = Depends(get_read)):
    store = db.execute(select(Store).where(Store.slug == slug)).scalar_one_or_none()
    if not store:
        raise HTTPException(404, "store_not_found")
    start, end = local_day_bounds_utc(store)
    today = db.execute(
        select(FoundItem.category, func.count(FoundItem.id))
        .where(FoundItem.store_id == store.id, FoundItem.found_at >= start, FoundItem.found_at < end,
               FoundItem.category.notin_(FORBIDDEN_PUBLIC))
        .group_by(FoundItem.category)
    ).all()
    stored = db.execute(
        select(func.count(FoundItem.id)).where(FoundItem.store_id == store.id,
                                               FoundItem.status == "stored",
                                               FoundItem.category.notin_(FORBIDDEN_PUBLIC))
    ).scalar() or 0
    available = db.execute(
        select(FoundItem).where(
            FoundItem.store_id == store.id,
            FoundItem.status == "stored",
            FoundItem.public_visible.is_(True),
            FoundItem.risk_tier == "normal",
            FoundItem.category.notin_(FORBIDDEN_PUBLIC),
        ).order_by(FoundItem.found_at.desc()).limit(100)
    ).scalars().all()
    # Клиентке тек рұқсат етілген санат пен күн беріледі; құпия белгілер берілмейді.
    return {
        "store": store_dto(store),
        "today": [{"category": c, "label": CATEGORIES.get(c, c), "count": n} for c, n in today],
        "today_total": sum(n for _, n in today),
        "stored_total": stored,
        "available_items": [public_item_dto(item) for item in available],
        "categories": [{"key": k, "label": v} for k, v in CATEGORIES.items() if k not in FORBIDDEN_PUBLIC],
        "notice": "Барлық өтінім бірдей тексеріледі. Заттың суреті мен нақты белгілері жарияланбайды.",
    }


@public.post("/cases", status_code=201)
def submit_case(payload: PublicCaseIn, request: Request, db: Session = Depends(get_write)):
    ip = request.client.host if request.client else "0.0.0.0"
    # лимит өз транзакциясында — 422/404 болса да санақ жоғалмайды
    if rate_limited(f"case:ip:{ip}", settings.RATE_IP_PER_HOUR, timedelta(hours=1)):
        raise HTTPException(429, "rate_limited")
    e164 = normalize_phone(payload.phone)
    if not e164:
        raise HTTPException(422, "invalid_phone")
    if payload.day:
        try:
            date.fromisoformat(payload.day)
        except ValueError:
            raise HTTPException(422, "invalid_day") from None
        if not DAY_RE.match(payload.day):
            raise HTTPException(422, "invalid_day")
    for w in (payload.window_from, payload.window_to):
        if w and not TIME_RE.match(w):
            raise HTTPException(422, "invalid_time")
    ph = phone_hash(e164)
    if rate_limited(f"case:phone:{ph}", settings.RATE_PHONE_PER_DAY, timedelta(days=1)):
        raise HTTPException(429, "rate_limited")
    store = db.execute(select(Store).where(Store.slug == payload.store_slug)).scalar_one_or_none()
    if not store:
        raise HTTPException(404, "store_not_found")
    if payload.category in FORBIDDEN_PUBLIC:
        # құжат/карта — порталда жоқ, бөлек протокол
        raise HTTPException(422, "category_not_supported")
    if payload.category not in CATEGORIES:
        raise HTTPException(422, "unknown_category")
    code = unique_ticket_code(db)
    token = new_token()
    case = Case(
        store_id=store.id, code=code, token_hash=sha256_hex(token),
        category=payload.category, day=payload.day or iso(utcnow())[:10],
        window_from=payload.window_from, window_to=payload.window_to,
        description=payload.description[:1000],
        phone_hash=ph, phone_enc=seal(e164), channel=payload.channel, status="submitted",
    )
    db.add(case)
    db.flush()
    # автосәйкестік тек қызметкерге көрінеді (§4.4)
    cands = db.execute(
        select(FoundItem).where(FoundItem.store_id == store.id, FoundItem.category == payload.category,
                                FoundItem.status.in_(("stored", "verified")))
    ).scalars().all()
    for c in cands:
        db.add(CaseMatch(case_id=case.id, item_id=c.id, status="proposed", score=60))
    append(db, action="case.submit", entity="case", entity_id=case.id, store_id=store.id,
           actor_label=f"client:{mask_phone(e164)}",
           payload={"category": payload.category, "channel": payload.channel})
    db.commit()
    return {
        "message": UNIFORM_ANSWER,          # әр жағдайда бірдей мәтін
        "code": format_ticket(code),
        "code_raw": code,
        "token": token,
        "status_url": f"/find/t/{token}",
        "status": "submitted",
        "channel": payload.channel,
        "verify": {"type": "whatsapp_reverse",
                   "wa_link": f"https://wa.me/{settings.WA_BUSINESS_NUMBER}?text={format_ticket(code)}"},
    }


@public.get("/cases/{token}")
def case_status(token: str, db: Session = Depends(get_primary_read)):
    """Токен тек статус көрсетеді. Зат туралы ешбір деталь жоқ."""
    row = db.execute(select(Case).where(Case.token_hash == sha256_hex(token))).scalar_one_or_none()
    if not row:
        raise HTTPException(404, "case_not_found")
    return {
        "code": format_ticket(row.code),
        "status": row.status,
        "created_at": iso(row.created_at),
        "verified": bool(row.verified_at),
        "category_label": CATEGORIES.get(row.category, row.category),
        "staff_note": row.staff_note if row.status in ("needs_info", "rejected") else "",
    }


@public.post("/cases/{token}/verify")
def verify_case(token: str, db: Session = Depends(get_write)):
    """WhatsApp-reverse верификация. Нақты webhook жоқ — сондықтан тек демо-режимде.

    Өндірісте верификацияны тек BSP webhook-ы жасауы керек (клиент өз нөмірінен жазады).
    """
    if not settings.DEMO_VERIFY:
        raise HTTPException(404, "not_found")
    row = db.execute(select(Case).where(Case.token_hash == sha256_hex(token))).scalar_one_or_none()
    if not row:
        raise HTTPException(404, "case_not_found")
    if not row.verified_at:
        row.verified_at = utcnow()
        append(db, action="case.verify", entity="case", entity_id=row.id, store_id=row.store_id,
               actor_label="client-demo", payload={"channel": row.channel})
    return {"ok": True, "verified": True}


@public.get("/stores/{slug}/found-item")
def public_lookup(slug: str, code: str = Query(...), db: Session = Depends(get_read)):
    """Клиент кодты айтады. Жауап кодтың бар-жоғына байланысты ЕМЕС (енумерацияға қарсы)."""
    return {"status": "received", "message": UNIFORM_ANSWER}


# =============== ҚЫЗМЕТКЕР ЖАҒЫ ===============
@staff.get("")
def list_cases(status: str | None = None, db: Session = Depends(get_primary_read),
               user: User = Depends(current_user)):
    store = store_scope(user, db)
    q = select(Case).where(Case.store_id == store.id)
    if status:
        q = q.where(Case.status == status)
    rows = db.execute(q.order_by(Case.created_at.desc()).limit(100)).scalars().all()
    return {"items": [case_dto(c, db) for c in rows]}


def _case_for_store(case_id: int, db: Session, user: User) -> Case:
    store = store_scope(user, db)
    case = db.execute(select(Case).where(
        Case.id == case_id, Case.store_id == store.id
    )).scalar_one_or_none()
    if case is None:
        raise HTTPException(404, "case_not_found")
    return case


@staff.get("/{case_id}")
def get_case(case_id: int, db: Session = Depends(get_primary_read), user: User = Depends(current_user)):
    c = _case_for_store(case_id, db, user)
    d = case_dto(c, db)
    d["phone_masked"] = mask_phone(unseal(c.phone_enc))
    matches = db.execute(select(CaseMatch).where(CaseMatch.case_id == c.id)).scalars().all()
    d["matches"] = []
    for m in matches:
        it = db.execute(select(FoundItem).where(
            FoundItem.id == m.item_id, FoundItem.store_id == c.store_id
        )).scalar_one_or_none()
        if not it:
            continue
        d["matches"].append({"match_id": m.id, "item_id": it.id, "status": m.status,
                             "title": it.title, "slot": it.slot, "category": it.category,
                             "item_status": it.status, "secret_hint": it.secret_hint})
    d["transitions"] = sorted(CASE_STATUS.get(c.status, set()))
    return d


@staff.post("/{case_id}/decision")
def decide(case_id: int, payload: CaseDecisionIn, db: Session = Depends(get_write),
           user: User = Depends(require("owner", "manager"))):
    c = _case_for_store(case_id, db, user)
    check(CASE_STATUS, c.status, payload.decision)
    if payload.decision == "approved":
        if not payload.item_id:
            raise HTTPException(422, "item_id_required")
        item = db.get(FoundItem, payload.item_id)
        if not item or item.store_id != c.store_id:
            raise HTTPException(404, "item_not_found")
        if item.status not in ("stored", "verified"):
            raise HTTPException(409, {"code": "item_unavailable", "message": "Зат резервте немесе берілген"})
        try:
            db.add(CaseMatch(case_id=c.id, item_id=item.id, status="approved", score=100))
            if item.status == "verified":            # verified → stored → reserved (FSM)
                check(ITEM_STATUS, item.status, "stored")
                item.status = "stored"
            check(ITEM_STATUS, item.status, "reserved")
            item.status = "reserved"
            item.version += 1
            db.flush()   # partial unique index: бір затқа бір ғана резерв
        except IntegrityError:
            db.rollback()
            raise HTTPException(409, {"code": "already_reserved",
                                      "message": "Бұл зат басқа өтініммен резервтелген"}) from None
        # қалған ұсыныстар «ауыстырылды» болады
        for m in db.execute(select(CaseMatch).where(
                CaseMatch.case_id == c.id, CaseMatch.status == "proposed")).scalars():
            m.status = "superseded"
    if c.status == "approved" and payload.decision in ("rejected", "expired"):
        release_reservation(db, c)
    c.status = payload.decision
    c.staff_note = payload.note
    c.decided_at = utcnow()
    c.decided_by = user.id
    append(db, action=f"case.{payload.decision}", entity="case", entity_id=c.id, actor=user,
           store_id=c.store_id, payload={"item_id": payload.item_id, "note": payload.note})
    return case_dto(c, db)


@staff.post("/{case_id}/handover")
def handover(case_id: int, payload: HandoverIn, db: Session = Depends(get_write),
             user: User = Depends(require("owner", "manager"))):
    """Веб ешқашан затты «бермейді» — тек қолхат жасалады, шешім қызметкерде."""
    c = _case_for_store(case_id, db, user)
    check(CASE_STATUS, c.status, "handed_over")
    if not payload.secret_checked:
        raise HTTPException(422, "secret_attributes_must_be_checked")
    match = db.execute(select(CaseMatch).where(CaseMatch.case_id == c.id,
                                               CaseMatch.status == "approved")).scalar_one_or_none()
    if not match:
        raise HTTPException(409, "no_approved_item")
    item = db.execute(select(FoundItem).where(
        FoundItem.id == match.item_id, FoundItem.store_id == c.store_id
    )).scalar_one_or_none()
    if item is None:
        raise HTTPException(404, "item_not_found")
    check(ITEM_STATUS, item.status, "returned")
    receipt = f"HO-{utcnow():%y%m%d}-{secrets.token_hex(4).upper()}"
    db.add(Handover(item_id=item.id, case_id=c.id, receipt_no=receipt,
                    signature_hash=sha256_hex(payload.signature or receipt),
                    proxy=payload.proxy, staff_id=user.id))
    c.status = "handed_over"
    item.status = "returned"
    item.version += 1
    append(db, action="case.handover", entity="item", entity_id=item.id, actor=user,
           store_id=c.store_id, payload={"receipt": receipt, "proxy": payload.proxy})
    return {"ok": True, "receipt_no": receipt, "case": case_dto(c, db)}
