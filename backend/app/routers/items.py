from __future__ import annotations

import json
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..audit import append
from ..crypto import seal
from ..db import get_read, get_write
from ..deps import current_user, require, store_scope
from ..fsm import CATEGORIES, FORBIDDEN_PUBLIC, ITEM_STATUS, check
from ..models import CaseMatch, FoundItem, Handover, User
from ..schemas import ItemIn, ItemTransitionIn, ItemVisibilityIn
from ..serializers import item_dto
from ..services import purge_item
from ..utils import iso, utcnow

router = APIRouter(prefix="/api/items", tags=["items"])

# §7: орыс пернетақтасындағы қазақ әріптері — іздеу нормализациясы
FOLD = str.maketrans({"ә": "а", "ғ": "г", "қ": "к", "ң": "н", "ө": "о", "ұ": "у",
                      "ү": "у", "һ": "х", "і": "и", "ё": "е"})


def fold(s: str) -> str:
    return (s or "").lower().translate(FOLD)


@router.get("")
def list_items(
    status: str | None = None,
    category: str | None = None,
    q: str = "",
    limit: int = Query(100, le=500),
    db: Session = Depends(get_read),
    user: User = Depends(current_user),
):
    store = store_scope(user, db)
    stmt = select(FoundItem).where(FoundItem.store_id == store.id)
    if status:
        stmt = stmt.where(FoundItem.status == status)
    if category:
        stmt = stmt.where(FoundItem.category == category)
    # іздеу алдымен барлық (шектеулі) жиынтықтан, содан кейін кесіледі:
    # бұрын limit іздеуден бұрын қолданылып, ескі заттар табылмай қалатын
    rows = db.execute(stmt.order_by(FoundItem.found_at.desc()).limit(500)).scalars().all()
    if q:
        needle = fold(q)
        rows = [r for r in rows if needle in fold(r.title) or needle in fold(r.slot)]
    rows = rows[:limit]
    now = utcnow()
    out = []
    for r in rows:
        d = item_dto(r)
        d["hold_days_left"] = (r.hold_until - now).days if r.hold_until else None
        out.append(d)
    stored = db.execute(select(func.count(FoundItem.id)).where(
        FoundItem.store_id == store.id, FoundItem.status == "stored")).scalar() or 0
    return {"items": out, "count": len(out), "stored": stored}


@router.post("")
def create_item(payload: ItemIn, db: Session = Depends(get_write), user: User = Depends(current_user)):
    store = store_scope(user, db)
    if payload.category not in CATEGORIES:
        raise HTTPException(422, "unknown_category")
    if payload.category in FORBIDDEN_PUBLIC:
        payload.risk_tier = "forbidden"
    it = FoundItem(
        store_id=store.id, title=payload.title.strip(), category=payload.category,
        risk_tier=payload.risk_tier, slot=payload.slot.strip(),
        secret_attrs_enc=seal(json.dumps(payload.secret_attrs, ensure_ascii=False)) if payload.secret_attrs else None,
        secret_hint=", ".join(f"{k}: {v}" for k, v in list(payload.secret_attrs.items())[:3]),
        status="stored" if payload.slot else "verified",
        found_at=utcnow(),
        hold_until=utcnow() + timedelta(days=store.retention_days),
        notes=payload.notes, public_visible=False,
        photo_blur_key="blur/demo", photo_orig_enc="enc:demo",
    )
    db.add(it)
    db.flush()
    append(db, action="item.create", entity="item", entity_id=it.id, actor=user,
           store_id=store.id, payload={"category": it.category, "slot": it.slot})
    return item_dto(it)


@router.post("/{item_id}/visibility")
def update_item_visibility(item_id: int, payload: ItemVisibilityIn,
                           db: Session = Depends(get_write),
                           user: User = Depends(require("owner", "manager"))):
    store = store_scope(user, db)
    it = db.get(FoundItem, item_id)
    if not it or it.store_id != store.id:
        raise HTTPException(404, "item_not_found")
    if payload.public_visible and (
        it.status != "stored" or it.risk_tier != "normal" or it.category in FORBIDDEN_PUBLIC
    ):
        raise HTTPException(409, "item_not_publishable")
    if it.public_visible != payload.public_visible:
        it.public_visible = payload.public_visible
        it.version += 1
        append(db, action="item.public_visibility", entity="item", entity_id=it.id, actor=user,
               store_id=it.store_id, payload={"public_visible": it.public_visible})
    return item_dto(it)


@router.get("/{item_id}")
def get_item(item_id: int, db: Session = Depends(get_read), user: User = Depends(current_user)):
    it = db.get(FoundItem, item_id)
    if not it:
        raise HTTPException(404, "item_not_found")
    d = item_dto(it)
    matches = db.execute(select(CaseMatch).where(CaseMatch.item_id == it.id)).scalars().all()
    d["matches"] = [{"case_id": m.case_id, "status": m.status, "score": m.score} for m in matches]
    d["handover"] = bool(db.execute(select(Handover).where(Handover.item_id == it.id)).first())
    return d


@router.post("/{item_id}/transition")
def transition(item_id: int, payload: ItemTransitionIn, db: Session = Depends(get_write),
               user: User = Depends(require("owner", "manager"))):
    it = db.get(FoundItem, item_id)
    if not it:
        raise HTTPException(404, "item_not_found")
    if payload.version is not None and payload.version != it.version:
        raise HTTPException(409, {"code": "version_conflict", "current_version": it.version})
    # резерв мен беру тек іс/қолхат ағыны арқылы жасалады — қолмен жол жоқ
    if payload.to in ("reserved", "returned"):
        raise HTTPException(409, {"code": "use_case_flow",
                                  "message": "Резерв пен беру тек клиент ісі арқылы жасалады"})
    check(ITEM_STATUS, it.status, payload.to)
    if payload.to == "disposed":
        active = db.execute(
            select(CaseMatch).where(CaseMatch.item_id == it.id, CaseMatch.status == "approved")
        ).first()
        if active:
            raise HTTPException(409, {"code": "open_case", "message": "Ашық іс бар — жоюға болмайды"})
    prev = it.status
    it.status = payload.to
    it.version += 1
    append(db, action="item.transition", entity="item", entity_id=it.id, actor=user,
           store_id=it.store_id, payload={"from": prev, "to": payload.to, "note": payload.note})
    return item_dto(it)


@router.delete("/{item_id}")
def delete_item(item_id: int, db: Session = Depends(get_write),
                user: User = Depends(require("owner", "manager"))):
    """Жою: ашық іс/қолхат болса тыйым; ұсынылған сәйкестіктер бірге тазаланады."""
    it = db.get(FoundItem, item_id)
    if not it:
        raise HTTPException(404, "item_not_found")
    append(db, action="item.delete", entity="item", entity_id=it.id, actor=user,
           store_id=it.store_id, payload={"title": it.title}, flush=False)
    purge_item(db, it)
    return {"ok": True}


@router.get("/{item_id}/label.svg")
def label_svg(item_id: int, db: Session = Depends(get_read), user: User = Depends(current_user)):
    it = db.get(FoundItem, item_id)
    if not it:
        raise HTTPException(404, "item_not_found")
    bars = "".join(
        f'<rect x="{20 + i * 4}" y="60" width="{2 if i % 3 else 3}" height="52" fill="#111"/>'
        for i in range(58)
    )
    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" width="280" height="160" viewBox="0 0 280 160">
<rect width="280" height="160" fill="#fff"/>
<text x="20" y="30" font-family="ui-monospace,monospace" font-size="14" fill="#111">SMARTEYE · LF-{it.id:05d}</text>
{bars}
<text x="20" y="136" font-family="ui-monospace,monospace" font-size="13" fill="#111">{it.slot or 'SLOT-?'} · {iso(it.found_at)[:10]}</text>
</svg>"""
    from fastapi.responses import Response
    return Response(svg, media_type="image/svg+xml")


@router.get("/{item_id}/hold")
def hold_info(item_id: int, db: Session = Depends(get_read), user: User = Depends(current_user)):
    it = db.get(FoundItem, item_id)
    if not it:
        raise HTTPException(404, "item_not_found")
    left = (it.hold_until - utcnow()).days if it.hold_until else None
    return {"hold_until": iso(it.hold_until), "days_left": left,
            "warn": left is not None and left <= 5}
