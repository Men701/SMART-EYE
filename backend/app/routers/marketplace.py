from __future__ import annotations

import re
from datetime import timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from ..audit import append
from ..config import settings
from ..db import get_read, get_primary_read, get_write
from ..deps import create_session, current_user, require, store_scope
from ..models import Office, Product, SurveyResponse, User
from ..security import hash_password
from ..services import rate_limited
from ..utils import iso, utcnow

router = APIRouter(prefix="/api/marketplace", tags=["public catalogue"])
admin = APIRouter(prefix="/admin", tags=["marketplace administration"])


class RegisterIn(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: str = Field(min_length=5, max_length=160)
    password: str = Field(min_length=8, max_length=128)


class SurveyIn(BaseModel):
    product_id: int = Field(gt=0)
    rating: int = Field(ge=1, le=5)
    intent: Literal["purchase", "considering", "research", "other"]
    comment: str = Field(default="", max_length=2000)


class ProductIn(BaseModel):
    slug: str = Field(min_length=2, max_length=140, pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    name: str = Field(min_length=2, max_length=160)
    category: str = Field(default="SmartEye қызметі", max_length=80)
    summary: str = Field(min_length=20, max_length=300)
    description: str = Field(min_length=160, max_length=10000)
    price_kzt: int | None = Field(default=None, ge=0, le=2_000_000_000)
    image_url: str = Field(min_length=1, max_length=500)
    features: list[str] = Field(min_length=2, max_length=16)
    target_audience: str = Field(min_length=8, max_length=300)
    contact_method: str = Field(min_length=5, max_length=160)
    active: bool = True

    @field_validator("description")
    @classmethod
    def require_two_paragraphs(cls, value: str) -> str:
        if len([part for part in re.split(r"\n\s*\n", value.strip()) if part.strip()]) < 2:
            raise ValueError("Өнім сипаттамасы кемінде екі абзацтан тұруы керек")
        return value.strip()


class OfficeIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    address: str = Field(min_length=5, max_length=240)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    phone: str = Field(default="", max_length=40)
    email: str = Field(default="", max_length=160)
    is_active: bool = True


class VisibilityIn(BaseModel):
    active: bool


def product_dto(product: Product) -> dict:
    return {
        "id": product.id,
        "slug": product.slug,
        "name": product.name,
        "category": product.category,
        "summary": product.summary,
        "description": product.description,
        "price_kzt": product.price_kzt,
        "image_url": product.image_url,
        "features": product.features or [],
        "target_audience": product.target_audience,
        "contact_method": product.contact_method,
        "active": product.active,
        "created_at": iso(product.created_at),
    }


def office_dto(office: Office) -> dict:
    return {
        "id": office.id,
        "name": office.name,
        "address": office.address,
        "latitude": office.latitude,
        "longitude": office.longitude,
        "phone": office.phone,
        "email": office.email,
        "is_active": office.is_active,
    }


def _valid_github_url() -> str | None:
    value = settings.GITHUB_REPOSITORY_URL.strip()
    if re.fullmatch(r"https://github\.com/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+/?", value):
        return value.rstrip("/")
    return None


@router.get("/config")
def public_config():
    return {"project_name": "SmartEye", "github_url": _valid_github_url()}


@router.get("/products")
def catalogue(
    q: str = Query(default="", max_length=120),
    category: str = Query(default="", max_length=80),
    db: Session = Depends(get_read),
):
    query = select(Product).where(Product.is_catalog.is_(True), Product.active.is_(True))
    if q.strip():
        term = f"%{q.strip()}%"
        query = query.where(or_(Product.name.ilike(term), Product.summary.ilike(term), Product.category.ilike(term)))
    if category.strip():
        query = query.where(Product.category == category.strip())
    products = db.execute(query.order_by(Product.id)).scalars().all()
    return {"items": [product_dto(product) for product in products],
            "categories": sorted({product.category for product in products})}


@router.get("/products/{slug}")
def product_detail(slug: str, db: Session = Depends(get_read)):
    product = db.execute(select(Product).where(
        Product.slug == slug, Product.is_catalog.is_(True), Product.active.is_(True)
    )).scalars().first()
    if not product:
        raise HTTPException(404, "product_not_found")
    return product_dto(product)


@router.get("/offices")
def public_offices(db: Session = Depends(get_read)):
    offices = db.execute(select(Office).where(Office.is_active.is_(True)).order_by(Office.id)).scalars().all()
    return {"items": [office_dto(office) for office in offices]}


@router.post("/register", status_code=201)
def register(payload: RegisterIn, request: Request, response: Response, db: Session = Depends(get_write)):
    ip = request.client.host if request.client else "unknown"
    if rate_limited(f"register:{ip}", 5, timedelta(hours=1)):
        raise HTTPException(429, "too_many_attempts")
    email = payload.email.strip().lower()
    if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
        raise HTTPException(422, "invalid_email")
    if db.execute(select(User.id).where(User.email == email)).first():
        raise HTTPException(409, "email_taken")
    name = payload.full_name.strip()
    if len(name) < 2:
        raise HTTPException(422, "full_name_required")
    user = User(org_id=1, store_id=None, email=email, full_name=name,
                password_hash=hash_password(payload.password), role="customer", is_active=True)
    db.add(user)
    db.flush()
    create_session(db, user, request, response)
    append(db, action="customer.register", entity="user", entity_id=user.id, actor=user)
    return {"user": {"id": user.id, "email": user.email, "full_name": user.full_name, "role": user.role}}


@router.post("/survey", status_code=201)
def submit_survey(payload: SurveyIn, db: Session = Depends(get_write), user: User = Depends(current_user)):
    product = db.execute(select(Product).where(
        Product.id == payload.product_id, Product.is_catalog.is_(True), Product.active.is_(True)
    )).scalars().first()
    if not product:
        raise HTTPException(404, "product_not_found")
    response = SurveyResponse(user_id=user.id, product_id=product.id, rating=payload.rating,
                              intent=payload.intent, comment=payload.comment.strip())
    db.add(response)
    db.flush()
    append(db, action="survey.submit", entity="survey_response", entity_id=response.id,
           actor=user, payload={"product_id": product.id, "rating": payload.rating})
    return {"ok": True, "id": response.id}


@router.get("/admin/products")
def admin_products(db: Session = Depends(get_primary_read), user: User = Depends(require("owner", "manager"))):
    rows = db.execute(select(Product).where(Product.is_catalog.is_(True)).order_by(Product.id)).scalars().all()
    return {"items": [product_dto(product) for product in rows]}


@admin.post("/products", status_code=201)
def create_product(payload: ProductIn, db: Session = Depends(get_write), user: User = Depends(require("owner", "manager"))):
    if db.execute(select(Product.id).where(Product.slug == payload.slug)).first():
        raise HTTPException(409, "product_slug_taken")
    store = store_scope(user, db)
    product = Product(store_id=store.id, name=payload.name.strip(), category=payload.category.strip(),
                      unit_price_minor=0, stock_quantity=0, active=payload.active, is_demo=False,
                      slug=payload.slug, summary=payload.summary.strip(), description=payload.description,
                      price_kzt=payload.price_kzt, image_url=payload.image_url.strip(), features=payload.features,
                      target_audience=payload.target_audience.strip(), contact_method=payload.contact_method.strip(),
                      is_catalog=True)
    db.add(product)
    db.flush()
    append(db, action="catalog_product.create", entity="product", entity_id=product.id,
           actor=user, store_id=store.id, payload={"slug": product.slug})
    return product_dto(product)


@admin.put("/products/{product_id}")
def update_product(product_id: int, payload: ProductIn, db: Session = Depends(get_write),
                   user: User = Depends(require("owner", "manager"))):
    product = db.execute(select(Product).where(Product.id == product_id, Product.is_catalog.is_(True))).scalars().first()
    if not product:
        raise HTTPException(404, "product_not_found")
    duplicate = db.execute(select(Product.id).where(Product.slug == payload.slug, Product.id != product_id)).first()
    if duplicate:
        raise HTTPException(409, "product_slug_taken")
    product.slug = payload.slug
    product.name = payload.name.strip()
    product.category = payload.category.strip()
    product.summary = payload.summary.strip()
    product.description = payload.description
    product.price_kzt = payload.price_kzt
    product.image_url = payload.image_url.strip()
    product.features = payload.features
    product.target_audience = payload.target_audience.strip()
    product.contact_method = payload.contact_method.strip()
    product.active = payload.active
    append(db, action="catalog_product.update", entity="product", entity_id=product.id,
           actor=user, store_id=product.store_id, payload={"slug": product.slug})
    return product_dto(product)


@admin.put("/products/{product_id}/visibility")
def set_product_visibility(product_id: int, payload: VisibilityIn, db: Session = Depends(get_write),
                           user: User = Depends(require("owner", "manager"))):
    product = db.execute(select(Product).where(Product.id == product_id, Product.is_catalog.is_(True))).scalars().first()
    if not product:
        raise HTTPException(404, "product_not_found")
    product.active = payload.active
    append(db, action="catalog_product.publish" if payload.active else "catalog_product.hide",
           entity="product", entity_id=product.id, actor=user, store_id=product.store_id)
    return {"ok": True, "active": product.active}


@admin.get("/offices")
def admin_offices(db: Session = Depends(get_primary_read), user: User = Depends(require("owner", "manager"))):
    rows = db.execute(select(Office).order_by(Office.id)).scalars().all()
    return {"items": [office_dto(office) for office in rows]}


@admin.post("/offices", status_code=201)
def create_office(payload: OfficeIn, db: Session = Depends(get_write), user: User = Depends(require("owner", "manager"))):
    office = Office(**payload.model_dump())
    db.add(office)
    db.flush()
    append(db, action="office.create", entity="office", entity_id=office.id, actor=user, store_id=user.store_id)
    return office_dto(office)


@admin.put("/offices/{office_id}")
def update_office(office_id: int, payload: OfficeIn, db: Session = Depends(get_write),
                  user: User = Depends(require("owner", "manager"))):
    office = db.get(Office, office_id)
    if not office:
        raise HTTPException(404, "office_not_found")
    for key, value in payload.model_dump().items():
        setattr(office, key, value)
    append(db, action="office.update", entity="office", entity_id=office.id, actor=user, store_id=user.store_id)
    return office_dto(office)


@admin.delete("/offices/{office_id}")
def delete_office(office_id: int, db: Session = Depends(get_write), user: User = Depends(require("owner", "manager"))):
    office = db.get(Office, office_id)
    if not office:
        raise HTTPException(404, "office_not_found")
    append(db, action="office.delete", entity="office", entity_id=office.id, actor=user, store_id=user.store_id)
    db.delete(office)
    return {"ok": True}


@admin.get("/users")
def customers(db: Session = Depends(get_read), user: User = Depends(require("owner", "manager"))):
    rows = db.execute(select(User).where(User.role == "customer").order_by(User.created_at.desc())).scalars().all()
    return {"items": [{"id": row.id, "full_name": row.full_name, "email": row.email,
                        "created_at": iso(row.created_at), "active": row.is_active} for row in rows]}


@admin.get("/surveys")
def surveys(
    product_id: int | None = Query(default=None, gt=0),
    rating: int | None = Query(default=None, ge=1, le=5),
    db: Session = Depends(get_read),
    user: User = Depends(require("owner", "manager")),
):
    query = select(SurveyResponse, Product, User).join(Product, Product.id == SurveyResponse.product_id).outerjoin(
        User, User.id == SurveyResponse.user_id
    ).order_by(SurveyResponse.created_at.desc())
    if product_id:
        query = query.where(SurveyResponse.product_id == product_id)
    if rating:
        query = query.where(SurveyResponse.rating == rating)
    rows = db.execute(query.limit(500)).all()
    return {"items": [{"id": answer.id, "product_id": product.id, "product_name": product.name,
                        "user_name": account.full_name if account else "Жойылған пайдаланушы",
                        "user_email": account.email if account else "", "rating": answer.rating,
                        "intent": answer.intent, "comment": answer.comment,
                        "created_at": iso(answer.created_at)} for answer, product, account in rows]}


@admin.delete("/surveys/{survey_id}")
def delete_survey(survey_id: int, db: Session = Depends(get_write), user: User = Depends(require("owner", "manager"))):
    answer = db.get(SurveyResponse, survey_id)
    if not answer:
        raise HTTPException(404, "survey_not_found")
    append(db, action="survey.delete", entity="survey_response", entity_id=answer.id,
           actor=user, payload={"product_id": answer.product_id, "rating": answer.rating})
    db.delete(answer)
    return {"ok": True}


# Keep routes grouped under one router namespace while returning separate OpenAPI tags.
router.include_router(admin)
