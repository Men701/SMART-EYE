from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ..audit import append
from ..db import get_read, get_write
from ..deps import current_user, require, store_scope
from ..models import (
    Event,
    InventoryLedger,
    LossIncident,
    LossIncidentAction,
    Product,
    User,
)
from ..schemas import (
    LossIncidentIn,
    LossIncidentTransitionIn,
    ProductIn,
    ProductUpdateIn,
    StockAdjustmentIn,
)
from ..utils import iso, utcnow

router = APIRouter(prefix="/api/inventory", tags=["inventory"])

INCIDENT_TRANSITIONS = {
    "reported": {"investigating", "confirmed", "false_alarm"},
    "investigating": {"confirmed", "false_alarm"},
    "confirmed": {"returned", "closed"},
    "returned": {"closed"},
    "false_alarm": {"closed"},
    "closed": set(),
}
ACTIVE_STATUSES = ("reported", "investigating")
MANAGER_STATUSES = {"confirmed", "returned", "false_alarm", "closed"}
REASON_LABELS = {
    "exit_without_payment": "Төлемсіз шығу байқалды",
    "shelf_concealment": "Тауарды жасыру байқалды",
    "payment_mismatch": "Төлем мен тауар сәйкес емес",
    "inventory_discrepancy": "Қойма санағында айырма",
    "other": "Басқа жағдай",
}


def _product_dto(product: Product) -> dict:
    return {
        "id": product.id,
        "sku": product.sku,
        "barcode": product.barcode,
        "name": product.name,
        "category": product.category,
        "unit_price_minor": product.unit_price_minor,
        "stock_quantity": product.stock_quantity,
        "low_stock_threshold": product.low_stock_threshold,
        "low_stock": product.stock_quantity <= product.low_stock_threshold,
        "active": product.active,
        "is_demo": product.is_demo,
        "updated_at": iso(product.updated_at),
    }


def _incident_dto(
    incident: LossIncident,
    product: Product | None,
    source_event: Event | None,
    reporter: User | None,
) -> dict:
    return {
        "id": incident.id,
        "product_id": incident.product_id,
        "product_name": product.name if product else None,
        "sku": product.sku if product else None,
        "source_event_id": incident.source_event_id,
        "event_type": source_event.type if source_event else None,
        "event_confidence": source_event.confidence if source_event else None,
        "quantity": incident.quantity,
        "unit_price_minor": incident.unit_price_minor,
        "estimated_loss_minor": incident.quantity * incident.unit_price_minor,
        "reason_code": incident.reason_code,
        "reason_label": REASON_LABELS.get(incident.reason_code, "Басқа жағдай"),
        "location": incident.location,
        "details": incident.details,
        "resolution_note": incident.resolution_note,
        "status": incident.status,
        "occurred_at": iso(incident.occurred_at),
        "detected_at": iso(incident.detected_at),
        "confirmed_at": iso(incident.confirmed_at),
        "investigating_at": iso(incident.investigating_at),
        "response_seconds": (
            max(0, int((incident.investigating_at - incident.detected_at).total_seconds()))
            if incident.investigating_at else None
        ),
        "returned_at": iso(incident.returned_at),
        "closed_at": iso(incident.closed_at),
        "reported_by": reporter.full_name if reporter else "Қызметкер",
        "version": incident.version,
        "is_demo": incident.is_demo,
    }


def _get_product(db: Session, product_id: int, store_id: int, *, lock: bool = False) -> Product:
    query = select(Product).where(Product.id == product_id, Product.store_id == store_id,
                                  Product.is_catalog.is_(False))
    if lock:
        query = query.with_for_update()
    product = db.execute(query).scalars().first()
    if not product:
        raise HTTPException(404, "product_not_found")
    return product


def _add_ledger(
    db: Session,
    *,
    product: Product,
    actor: User,
    action: str,
    delta: int,
    reason: str,
    incident: LossIncident | None = None,
) -> None:
    db.add(InventoryLedger(
        store_id=product.store_id,
        product_id=product.id,
        incident_id=incident.id if incident else None,
        actor_id=actor.id,
        action=action,
        quantity_delta=delta,
        reason=reason,
    ))


def _add_incident_action(
    db: Session,
    incident: LossIncident,
    actor: User,
    action: str,
    note: str,
) -> None:
    db.add(LossIncidentAction(
        incident_id=incident.id,
        actor_id=actor.id,
        action=action,
        note=note,
    ))
    append(
        db,
        action=f"loss.{action}",
        entity="loss_incident",
        entity_id=incident.id,
        actor=actor,
        store_id=incident.store_id,
        payload={"status": incident.status, "note": note},
    )


@router.get("/summary")
def summary(db: Session = Depends(get_read), user: User = Depends(current_user)):
    store = store_scope(user, db)
    products = db.execute(
        select(func.count(Product.id), func.coalesce(func.sum(Product.stock_quantity), 0))
        .where(Product.store_id == store.id, Product.active.is_(True), Product.is_catalog.is_(False))
    ).one()
    active_reports = db.execute(
        select(func.count(LossIncident.id)).where(
            LossIncident.store_id == store.id,
            LossIncident.status.in_(ACTIVE_STATUSES),
        )
    ).scalar() or 0
    confirmed = db.execute(
        select(func.count(LossIncident.id)).where(
            LossIncident.store_id == store.id,
            LossIncident.confirmed_at.is_not(None),
            LossIncident.status != "false_alarm",
        )
    ).scalar() or 0
    returned = db.execute(
        select(func.count(LossIncident.id)).where(
            LossIncident.store_id == store.id,
            LossIncident.returned_at.is_not(None),
        )
    ).scalar() or 0
    loss_minor = db.execute(
        select(func.coalesce(func.sum(LossIncident.quantity * LossIncident.unit_price_minor), 0))
        .where(
            LossIncident.store_id == store.id,
            LossIncident.confirmed_at.is_not(None),
            LossIncident.returned_at.is_(None),
        )
    ).scalar() or 0
    low_stock = db.execute(
        select(func.count(Product.id)).where(
            Product.store_id == store.id,
            Product.active.is_(True),
            Product.is_catalog.is_(False),
            Product.stock_quantity <= Product.low_stock_threshold,
        )
    ).scalar() or 0
    return {
        "product_count": products[0],
        "stock_units": products[1],
        "low_stock_count": low_stock,
        "active_reports": active_reports,
        "confirmed_count": confirmed,
        "returned_count": returned,
        "estimated_loss_minor": loss_minor,
    }


@router.get("/products")
def list_products(
    q: str = "",
    low_stock: bool = False,
    db: Session = Depends(get_read),
    user: User = Depends(current_user),
):
    store = store_scope(user, db)
    query = select(Product).where(Product.store_id == store.id, Product.active.is_(True), Product.is_catalog.is_(False))
    if q.strip():
        term = f"%{q.strip()}%"
        query = query.where(or_(
            Product.name.ilike(term),
            Product.sku.ilike(term),
            Product.barcode.ilike(term),
        ))
    if low_stock:
        query = query.where(Product.stock_quantity <= Product.low_stock_threshold)
    rows = db.execute(query.order_by(Product.name.asc()).limit(500)).scalars().all()
    return {"items": [_product_dto(row) for row in rows], "count": len(rows)}


@router.get("/products/barcode/{barcode}")
def lookup_product_by_barcode(
    barcode: str,
    db: Session = Depends(get_read),
    user: User = Depends(current_user),
):
    store = store_scope(user, db)
    product = db.execute(
        select(Product).where(
            Product.store_id == store.id,
            Product.barcode == barcode.strip(),
            Product.active.is_(True),
            Product.is_catalog.is_(False),
        )
    ).scalars().first()
    if not product:
        raise HTTPException(404, "product_not_found")
    active_incidents = db.execute(
        select(func.count(LossIncident.id)).where(
            LossIncident.store_id == store.id,
            LossIncident.product_id == product.id,
            LossIncident.status.in_(ACTIVE_STATUSES),
        )
    ).scalar() or 0
    latest_incident = db.execute(
        select(LossIncident).where(
            LossIncident.store_id == store.id,
            LossIncident.product_id == product.id,
        ).order_by(LossIncident.detected_at.desc()).limit(1)
    ).scalars().first()
    return {
        "product": _product_dto(product),
        "inventory_status": "in_stock" if product.stock_quantity > 0 else "out_of_stock",
        "active_incidents": active_incidents,
        "latest_incident": {
            "id": latest_incident.id,
            "status": latest_incident.status,
            "detected_at": iso(latest_incident.detected_at),
        } if latest_incident else None,
    }


@router.post("/products", status_code=201)
def create_product(
    payload: ProductIn,
    db: Session = Depends(get_write),
    user: User = Depends(require("owner", "manager")),
):
    store = store_scope(user, db)
    sku = payload.sku.strip() if payload.sku else None
    barcode = payload.barcode.strip() if payload.barcode else None
    if sku and db.execute(
        select(Product.id).where(Product.store_id == store.id, Product.sku == sku)
    ).first():
        raise HTTPException(409, "product_sku_taken")
    if barcode and db.execute(
        select(Product.id).where(Product.store_id == store.id, Product.barcode == barcode)
    ).first():
        raise HTTPException(409, "product_barcode_taken")
    product = Product(
        store_id=store.id,
        sku=sku or None,
        barcode=barcode or None,
        name=payload.name.strip(),
        category=payload.category.strip(),
        unit_price_minor=payload.unit_price_kzt * 100,
        stock_quantity=payload.stock_quantity,
        low_stock_threshold=payload.low_stock_threshold,
    )
    db.add(product)
    db.flush()
    _add_ledger(
        db,
        product=product,
        actor=user,
        action="opening_balance",
        delta=product.stock_quantity,
        reason="Тауар алғаш рет тіркелді",
    )
    append(
        db,
        action="inventory.product.create",
        entity="product",
        entity_id=product.id,
        actor=user,
        store_id=store.id,
        payload={"sku": sku, "barcode": barcode, "name": product.name, "stock": product.stock_quantity},
    )
    return _product_dto(product)


@router.post("/products/{product_id}/adjust")
def adjust_stock(
    product_id: int,
    payload: StockAdjustmentIn,
    db: Session = Depends(get_write),
    user: User = Depends(require("owner", "manager")),
):
    store = store_scope(user, db)
    product = _get_product(db, product_id, store.id, lock=True)
    if payload.delta == 0:
        raise HTTPException(422, "stock_adjustment_required")
    new_stock = product.stock_quantity + payload.delta
    if new_stock < 0:
        raise HTTPException(409, {"code": "stock_below_zero", "current": product.stock_quantity})
    product.stock_quantity = new_stock
    product.updated_at = utcnow()
    _add_ledger(
        db,
        product=product,
        actor=user,
        action="manual_adjustment",
        delta=payload.delta,
        reason=payload.reason.strip(),
    )
    append(
        db,
        action="inventory.stock.adjust",
        entity="product",
        entity_id=product.id,
        actor=user,
        store_id=store.id,
        payload={"delta": payload.delta, "stock": new_stock, "reason": payload.reason.strip()},
    )
    return _product_dto(product)


@router.put("/products/{product_id}")
def update_product(
    product_id: int,
    payload: ProductUpdateIn,
    db: Session = Depends(get_write),
    user: User = Depends(require("owner", "manager")),
):
    store = store_scope(user, db)
    product = _get_product(db, product_id, store.id, lock=True)
    sku = payload.sku.strip() if payload.sku else None
    barcode = payload.barcode.strip() if payload.barcode else None
    duplicate = db.execute(
        select(Product.id).where(
            Product.store_id == store.id,
            Product.sku == sku,
            Product.id != product.id,
        )
    ).first() if sku else None
    if duplicate:
        raise HTTPException(409, "product_sku_taken")
    duplicate_barcode = db.execute(
        select(Product.id).where(
            Product.store_id == store.id,
            Product.barcode == barcode,
            Product.id != product.id,
        )
    ).first() if barcode else None
    if duplicate_barcode:
        raise HTTPException(409, "product_barcode_taken")
    previous = {"sku": product.sku, "barcode": product.barcode, "name": product.name, "category": product.category,
                "unit_price_minor": product.unit_price_minor,
                "low_stock_threshold": product.low_stock_threshold}
    product.sku = sku
    product.barcode = barcode
    product.name = payload.name.strip()
    product.category = payload.category.strip()
    product.unit_price_minor = payload.unit_price_kzt * 100
    product.low_stock_threshold = payload.low_stock_threshold
    product.updated_at = utcnow()
    append(
        db,
        action="inventory.product.update",
        entity="product",
        entity_id=product.id,
        actor=user,
        store_id=store.id,
        payload={
            "from": previous,
            "to": {"sku": sku, "barcode": barcode, "name": product.name, "category": product.category,
                   "unit_price_minor": product.unit_price_minor,
                   "low_stock_threshold": product.low_stock_threshold},
        },
    )
    return _product_dto(product)


@router.get("/products/{product_id}/history")
def product_history(
    product_id: int,
    db: Session = Depends(get_read),
    user: User = Depends(current_user),
):
    store = store_scope(user, db)
    product = _get_product(db, product_id, store.id)
    rows = db.execute(
        select(InventoryLedger).where(InventoryLedger.product_id == product.id)
        .order_by(InventoryLedger.id.desc()).limit(100)
    ).scalars().all()
    return {"items": [{
        "action": row.action,
        "quantity_delta": row.quantity_delta,
        "reason": row.reason,
        "incident_id": row.incident_id,
        "created_at": iso(row.created_at),
    } for row in rows]}


@router.get("/incidents")
def list_incidents(
    status: str | None = None,
    db: Session = Depends(get_read),
    user: User = Depends(current_user),
):
    store = store_scope(user, db)
    query = select(LossIncident).where(LossIncident.store_id == store.id)
    if status:
        query = query.where(LossIncident.status == status)
    rows = db.execute(query.order_by(LossIncident.detected_at.desc()).limit(300)).scalars().all()
    product_ids = {row.product_id for row in rows if row.product_id is not None}
    event_ids = {row.source_event_id for row in rows if row.source_event_id is not None}
    user_ids = {row.reported_by_id for row in rows if row.reported_by_id is not None}
    products = {
        row.id: row for row in db.execute(select(Product).where(Product.id.in_(product_ids))).scalars()
    } if product_ids else {}
    events = {
        row.id: row for row in db.execute(select(Event).where(Event.id.in_(event_ids))).scalars()
    } if event_ids else {}
    reporters = {
        row.id: row for row in db.execute(select(User).where(User.id.in_(user_ids))).scalars()
    } if user_ids else {}
    return {
        "items": [
            _incident_dto(
                row,
                products.get(row.product_id),
                events.get(row.source_event_id),
                reporters.get(row.reported_by_id),
            )
            for row in rows
        ],
        "count": len(rows),
    }


@router.post("/incidents", status_code=201)
def create_incident(
    payload: LossIncidentIn,
    db: Session = Depends(get_write),
    user: User = Depends(current_user),
):
    store = store_scope(user, db)
    product = _get_product(db, payload.product_id, store.id) if payload.product_id else None
    event = db.get(Event, payload.source_event_id) if payload.source_event_id else None
    if payload.source_event_id and (not event or event.store_id != store.id):
        raise HTTPException(404, "event_not_found")
    occurred_at = payload.occurred_at or utcnow()
    if occurred_at.tzinfo is not None:
        occurred_at = occurred_at.astimezone(timezone.utc).replace(tzinfo=None)
    incident = LossIncident(
        store_id=store.id,
        product_id=product.id if product else None,
        source_event_id=event.id if event else None,
        reported_by_id=user.id,
        quantity=payload.quantity,
        unit_price_minor=product.unit_price_minor if product else 0,
        reason_code=payload.reason_code,
        location=payload.location.strip(),
        details=payload.details.strip(),
        status="reported",
        occurred_at=occurred_at,
        detected_at=utcnow(),
    )
    db.add(incident)
    db.flush()
    _add_incident_action(db, incident, user, "reported", payload.details.strip())
    return _incident_dto(incident, product, event, user)


@router.post("/incidents/{incident_id}/transition")
def transition_incident(
    incident_id: int,
    payload: LossIncidentTransitionIn,
    db: Session = Depends(get_write),
    user: User = Depends(current_user),
):
    store = store_scope(user, db)
    incident = db.execute(
        select(LossIncident).where(
            LossIncident.id == incident_id,
            LossIncident.store_id == store.id,
        ).with_for_update()
    ).scalars().first()
    if not incident:
        raise HTTPException(404, "loss_incident_not_found")
    if payload.version is not None and payload.version != incident.version:
        raise HTTPException(409, {"code": "version_conflict", "current_version": incident.version})
    if payload.to not in INCIDENT_TRANSITIONS[incident.status]:
        raise HTTPException(409, {"code": "invalid_loss_transition"})
    if payload.to in MANAGER_STATUSES and user.role not in ("owner", "manager"):
        raise HTTPException(403, "forbidden_role")
    if payload.to in {"confirmed", "false_alarm", "returned", "closed"} and len(payload.note.strip()) < 4:
        raise HTTPException(422, "loss_resolution_note_required")

    product = _get_product(db, incident.product_id, store.id, lock=True) if incident.product_id else None
    if payload.to == "confirmed" and product and product.stock_quantity < incident.quantity:
        raise HTTPException(
            409,
            {"code": "stock_below_zero", "current": product.stock_quantity, "requested": incident.quantity},
        )
    event = db.get(Event, incident.source_event_id) if incident.source_event_id else None
    reporter = db.get(User, incident.reported_by_id) if incident.reported_by_id else None
    previous = incident.status
    incident.status = payload.to
    incident.resolution_note = payload.note.strip() or incident.resolution_note
    incident.version += 1
    if payload.to == "investigating":
        incident.investigating_at = incident.investigating_at or utcnow()
    elif payload.to == "confirmed":
        incident.investigating_at = incident.investigating_at or utcnow()
        incident.confirmed_at = utcnow()
        if product:
            product.stock_quantity -= incident.quantity
            product.updated_at = utcnow()
            _add_ledger(
                db,
                product=product,
                actor=user,
                action="confirmed_loss",
                delta=-incident.quantity,
                reason=f"Расталған шығын · оқиға #{incident.id}",
                incident=incident,
            )
    elif payload.to == "returned":
        incident.returned_at = utcnow()
        if product:
            product.stock_quantity += incident.quantity
            product.updated_at = utcnow()
            _add_ledger(
                db,
                product=product,
                actor=user,
                action="returned_goods",
                delta=incident.quantity,
                reason=f"Қайтарылған тауар · оқиға #{incident.id}",
                incident=incident,
            )
    elif payload.to == "closed":
        incident.closed_at = utcnow()

    note = payload.note.strip() or f"{previous} → {payload.to}"
    _add_incident_action(db, incident, user, payload.to, note)
    return _incident_dto(incident, product, event, reporter)


@router.get("/incidents/{incident_id}/history")
def incident_history(
    incident_id: int,
    db: Session = Depends(get_read),
    user: User = Depends(current_user),
):
    store = store_scope(user, db)
    incident = db.execute(
        select(LossIncident).where(
            LossIncident.id == incident_id,
            LossIncident.store_id == store.id,
        )
    ).scalars().first()
    if not incident:
        raise HTTPException(404, "loss_incident_not_found")
    rows = db.execute(
        select(LossIncidentAction).where(LossIncidentAction.incident_id == incident.id)
        .order_by(LossIncidentAction.id.asc())
    ).scalars().all()
    actors = {
        row.id: row for row in db.execute(
            select(User).where(User.id.in_({item.actor_id for item in rows if item.actor_id is not None}))
        ).scalars()
    } if any(item.actor_id is not None for item in rows) else {}
    return {"items": [{
        "action": row.action,
        "note": row.note,
        "actor": actors[row.actor_id].full_name if row.actor_id in actors else "Қызметкер",
        "created_at": iso(row.created_at),
    } for row in rows]}
