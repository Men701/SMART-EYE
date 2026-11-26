"""Домен моделі (5.1). Барлық уақыт базада UTC, белдеу дүкен деңгейінде."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import (JSON, Boolean, CheckConstraint, DateTime, ForeignKey, Index, Integer,
                        Numeric, String, Text, UniqueConstraint)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


def utcnow() -> datetime:
    """Naive UTC (SQLite/Postgres екеуінде де бірдей мінез-құлық)."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def new_uuid() -> str:
    return str(uuid.uuid4())


class Org(Base):
    __tablename__ = "orgs"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(160))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class Store(Base):
    __tablename__ = "stores"
    id: Mapped[int] = mapped_column(primary_key=True)
    org_id: Mapped[int] = mapped_column(ForeignKey("orgs.id"), default=1)
    slug: Mapped[str] = mapped_column(String(60), unique=True)
    name: Mapped[str] = mapped_column(String(160))
    address: Mapped[str] = mapped_column(String(240), default="")
    tz: Mapped[str] = mapped_column(String(64), default="Asia/Almaty")
    phone: Mapped[str] = mapped_column(String(32), default="")
    brand_color: Mapped[str] = mapped_column(String(16), default="#0F766E")
    open_hour: Mapped[int] = mapped_column(Integer, default=9)
    close_hour: Mapped[int] = mapped_column(Integer, default=22)
    quiet_hours_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    # §1 №12: заң дерегі емес — конфигурация, әдепкі «тексерілмеген»
    retention_days: Mapped[int] = mapped_column(Integer, default=30)
    retention_policy_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    org_id: Mapped[int] = mapped_column(Integer, default=1)
    store_id: Mapped[int | None] = mapped_column(ForeignKey("stores.id"), nullable=True)
    email: Mapped[str] = mapped_column(String(160), unique=True)
    full_name: Mapped[str] = mapped_column(String(160), default="")
    password_hash: Mapped[str] = mapped_column(String(256))
    role: Mapped[str] = mapped_column(String(24), default="cashier")  # owner|manager|cashier|guard
    phone_enc: Mapped[str | None] = mapped_column(Text, nullable=True)
    phone_hash: Mapped[str | None] = mapped_column(String(64), index=True, nullable=True)
    totp_secret: Mapped[str | None] = mapped_column(String(64), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class Membership(Base):
    """memberships(user, store, role) — менеджер тек өз дүкеніне."""
    __tablename__ = "memberships"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    store_id: Mapped[int] = mapped_column(ForeignKey("stores.id"), index=True)
    role: Mapped[str] = mapped_column(String(24), default="cashier")
    __table_args__ = (UniqueConstraint("user_id", "store_id", name="uq_membership"),)


class SessionRow(Base):
    """Серверлік сессия: қызметкер өшірілсе — сессия бірден жойылады."""
    __tablename__ = "sessions"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    ip: Mapped[str] = mapped_column(String(64), default="")
    user_agent: Mapped[str] = mapped_column(String(240), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    expires_at: Mapped[datetime] = mapped_column(DateTime)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)


class Camera(Base):
    __tablename__ = "cameras"
    id: Mapped[int] = mapped_column(primary_key=True)
    store_id: Mapped[int] = mapped_column(ForeignKey("stores.id"), index=True)
    name: Mapped[str] = mapped_column(String(80))
    zone: Mapped[str] = mapped_column(String(80), default="")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    rtsp_secret_enc: Mapped[str | None] = mapped_column(Text, nullable=True)
    last_heartbeat_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class Event(Base):
    __tablename__ = "events"
    id: Mapped[int] = mapped_column(primary_key=True)
    store_id: Mapped[int] = mapped_column(ForeignKey("stores.id"), index=True)
    seq: Mapped[int] = mapped_column(Integer)                   # дүкен бойынша курсор
    event_id: Mapped[str] = mapped_column(String(64), unique=True)  # edge UUID — idempotency
    type: Mapped[str] = mapped_column(String(48))
    camera_id: Mapped[int | None] = mapped_column(ForeignKey("cameras.id"), nullable=True)
    zone: Mapped[str] = mapped_column(String(80), default="")
    confidence: Mapped[str] = mapped_column(String(12), default="medium")  # high|medium|low
    pos_match: Mapped[str] = mapped_column(String(24), default="no_receipt")
    occurred_at: Mapped[datetime] = mapped_column(DateTime)     # edge сағаты
    received_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)  # сервер сағаты
    clock_skew_ms: Mapped[int] = mapped_column(Integer, default=0)
    late_flag: Mapped[bool] = mapped_column(Boolean, default=False)
    status: Mapped[str] = mapped_column(String(16), default="new")  # new|confirmed|false_alarm|resolved
    ack_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    ack_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    false_alarm_reason: Mapped[str | None] = mapped_column(String(48), nullable=True)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    resolved_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    resolution_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    blurred_key: Mapped[str | None] = mapped_column(String(160), nullable=True)
    original_key_enc: Mapped[str | None] = mapped_column(Text, nullable=True)
    amount_minor: Mapped[int] = mapped_column(Integer, default=0)   # тек бүтін сан (§2 п.6)
    currency: Mapped[str] = mapped_column(String(8), default="KZT")
    duration_sec: Mapped[int] = mapped_column(Integer, default=20)
    version: Mapped[int] = mapped_column(Integer, default=1)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    __table_args__ = (
        UniqueConstraint("store_id", "seq", name="uq_event_store_seq"),
        Index("ix_events_store_seq", "store_id", "seq"),
    )


class EventAction(Base):
    """Append-only: ack | classify | resolve | unblur | note. Тек INSERT."""
    __tablename__ = "event_actions"
    id: Mapped[int] = mapped_column(primary_key=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("events.id"), index=True)
    action: Mapped[str] = mapped_column(String(24))
    actor_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    payload: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class FoundItem(Base):
    __tablename__ = "found_items"
    id: Mapped[int] = mapped_column(primary_key=True)
    store_id: Mapped[int] = mapped_column(ForeignKey("stores.id"), index=True)
    title: Mapped[str] = mapped_column(String(160))
    category: Mapped[str] = mapped_column(String(48))
    risk_tier: Mapped[str] = mapped_column(String(16), default="normal")  # normal|sensitive|forbidden
    slot: Mapped[str] = mapped_column(String(48), default="")
    secret_attrs_enc: Mapped[str | None] = mapped_column(Text, nullable=True)
    secret_hint: Mapped[str] = mapped_column(String(160), default="")  # қызметкерге ғана
    contact_masked: Mapped[str] = mapped_column(String(64), default="")   # байланыс — тек маска
    contact_hash: Mapped[str] = mapped_column(String(64), default="", index=True)
    status: Mapped[str] = mapped_column(String(16), default="stored")
    found_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    hold_until: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    source_event_id: Mapped[int | None] = mapped_column(ForeignKey("events.id"), nullable=True)
    photo_blur_key: Mapped[str | None] = mapped_column(String(160), nullable=True)
    photo_orig_enc: Mapped[str | None] = mapped_column(Text, nullable=True)
    public_visible: Mapped[bool] = mapped_column(Boolean, default=False)  # §1 №1: әдепкі — жоқ
    notes: Mapped[str] = mapped_column(Text, default="")
    version: Mapped[int] = mapped_column(Integer, default=1)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    __table_args__ = (Index("ix_items_store_status", "store_id", "status"),)


class Product(Base):
    __tablename__ = "products"
    id: Mapped[int] = mapped_column(primary_key=True)
    store_id: Mapped[int] = mapped_column(ForeignKey("stores.id"), index=True)
    sku: Mapped[str | None] = mapped_column(String(48), nullable=True)
    barcode: Mapped[str | None] = mapped_column(String(14), nullable=True)
    name: Mapped[str] = mapped_column(String(160))
    category: Mapped[str] = mapped_column(String(80), default="")
    unit_price_minor: Mapped[int] = mapped_column(Integer, default=0)
    stock_quantity: Mapped[int] = mapped_column(Integer, default=0)
    low_stock_threshold: Mapped[int] = mapped_column(Integer, default=3)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False)
    # Public SmartEye service catalogue fields. Inventory fields above stay
    # independent so catalogue plans do not affect stock accounting.
    slug: Mapped[str | None] = mapped_column(String(140), unique=True, nullable=True)
    summary: Mapped[str] = mapped_column(String(300), default="")
    description: Mapped[str] = mapped_column(Text, default="")
    price_kzt: Mapped[int | None] = mapped_column(Integer, nullable=True)
    image_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    features: Mapped[list] = mapped_column(JSON, default=list)
    target_audience: Mapped[str] = mapped_column(String(300), default="")
    contact_method: Mapped[str] = mapped_column(String(160), default="")
    is_catalog: Mapped[bool] = mapped_column(Boolean, default=False, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow)
    __table_args__ = (
        UniqueConstraint("store_id", "sku", name="uq_product_store_sku"),
        UniqueConstraint("store_id", "barcode", name="uq_product_store_barcode"),
        Index("ix_products_store_active", "store_id", "active"),
    )


class Office(Base):
    __tablename__ = "offices"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    address: Mapped[str] = mapped_column(String(240))
    latitude: Mapped[float] = mapped_column()
    longitude: Mapped[float] = mapped_column()
    phone: Mapped[str] = mapped_column(String(40), default="")
    email: Mapped[str] = mapped_column(String(160), default="")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    __table_args__ = (
        CheckConstraint("latitude >= -90 AND latitude <= 90", name="ck_office_latitude"),
        CheckConstraint("longitude >= -180 AND longitude <= 180", name="ck_office_longitude"),
    )


class SurveyResponse(Base):
    __tablename__ = "survey_responses"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"), index=True)
    rating: Mapped[int] = mapped_column(Integer)
    intent: Mapped[str] = mapped_column(String(40))
    comment: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, index=True)
    __table_args__ = (CheckConstraint("rating BETWEEN 1 AND 5", name="ck_survey_rating"),)


class LossIncident(Base):
    __tablename__ = "loss_incidents"
    id: Mapped[int] = mapped_column(primary_key=True)
    store_id: Mapped[int] = mapped_column(ForeignKey("stores.id"), index=True)
    product_id: Mapped[int | None] = mapped_column(ForeignKey("products.id"), nullable=True, index=True)
    source_event_id: Mapped[int | None] = mapped_column(ForeignKey("events.id"), nullable=True, index=True)
    reported_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    quantity: Mapped[int] = mapped_column(Integer, default=1)
    unit_price_minor: Mapped[int] = mapped_column(Integer, default=0)
    reason_code: Mapped[str] = mapped_column(String(40))
    location: Mapped[str] = mapped_column(String(120), default="")
    details: Mapped[str] = mapped_column(Text, default="")
    resolution_note: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(20), default="reported", index=True)
    occurred_at: Mapped[datetime] = mapped_column(DateTime)
    detected_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    investigating_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    confirmed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    returned_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    closed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    version: Mapped[int] = mapped_column(Integer, default=1)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    __table_args__ = (
        Index("ix_loss_store_status_detected", "store_id", "status", "detected_at"),
    )


class InventoryLedger(Base):
    __tablename__ = "inventory_ledger"
    id: Mapped[int] = mapped_column(primary_key=True)
    store_id: Mapped[int] = mapped_column(ForeignKey("stores.id"), index=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"), index=True)
    incident_id: Mapped[int | None] = mapped_column(ForeignKey("loss_incidents.id"), nullable=True)
    actor_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    action: Mapped[str] = mapped_column(String(32))
    quantity_delta: Mapped[int] = mapped_column(Integer)
    reason: Mapped[str] = mapped_column(String(240), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, index=True)


class LossIncidentAction(Base):
    __tablename__ = "loss_incident_actions"
    id: Mapped[int] = mapped_column(primary_key=True)
    incident_id: Mapped[int] = mapped_column(ForeignKey("loss_incidents.id"), index=True)
    actor_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    action: Mapped[str] = mapped_column(String(32))
    note: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, index=True)


class Case(Base):
    """Клиент ісі. Билет коды (қызметкерге) мен токен (сілтемеге) бөлек."""
    __tablename__ = "cases"
    id: Mapped[int] = mapped_column(primary_key=True)
    store_id: Mapped[int] = mapped_column(ForeignKey("stores.id"), index=True)
    code: Mapped[str] = mapped_column(String(16), unique=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    category: Mapped[str] = mapped_column(String(48))
    day: Mapped[str] = mapped_column(String(16), default="")          # YYYY-MM-DD
    window_from: Mapped[str] = mapped_column(String(8), default="")   # "14:00"
    window_to: Mapped[str] = mapped_column(String(8), default="")
    description: Mapped[str] = mapped_column(Text, default="")
    phone_hash: Mapped[str] = mapped_column(String(64), index=True)
    phone_enc: Mapped[str] = mapped_column(Text, default="")
    channel: Mapped[str] = mapped_column(String(16), default="whatsapp")
    verified_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    status: Mapped[str] = mapped_column(String(16), default="submitted")
    decided_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    decided_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    staff_note: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    __table_args__ = (Index("ix_cases_store_status", "store_id", "status"),)


class CaseMatch(Base):
    __tablename__ = "case_matches"
    id: Mapped[int] = mapped_column(primary_key=True)
    case_id: Mapped[int] = mapped_column(ForeignKey("cases.id"), index=True)
    item_id: Mapped[int] = mapped_column(ForeignKey("found_items.id"), index=True)
    status: Mapped[str] = mapped_column(String(16), default="proposed")  # proposed|approved|rejected|superseded
    score: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class Handover(Base):
    __tablename__ = "handovers"
    id: Mapped[int] = mapped_column(primary_key=True)
    item_id: Mapped[int] = mapped_column(ForeignKey("found_items.id"))
    case_id: Mapped[int | None] = mapped_column(ForeignKey("cases.id"), nullable=True)
    receipt_no: Mapped[str] = mapped_column(String(32), unique=True)
    signature_hash: Mapped[str] = mapped_column(String(64), default="")
    proxy: Mapped[bool] = mapped_column(Boolean, default=False)
    staff_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class AuditLog(Base):
    __tablename__ = "audit_log"
    id: Mapped[int] = mapped_column(primary_key=True)
    store_id: Mapped[int | None] = mapped_column(Integer, nullable=True, index=True)
    actor_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    actor_label: Mapped[str] = mapped_column(String(120), default="system")
    action: Mapped[str] = mapped_column(String(64))
    entity: Mapped[str] = mapped_column(String(48), default="")
    entity_id: Mapped[str] = mapped_column(String(64), default="")
    payload: Mapped[dict] = mapped_column(JSON, default=dict)
    prev_hash: Mapped[str] = mapped_column(String(64), default="")
    hash: Mapped[str] = mapped_column(String(64), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, index=True)


class NotificationDelivery(Base):
    __tablename__ = "notification_deliveries"
    id: Mapped[int] = mapped_column(primary_key=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("events.id"), index=True)
    channel: Mapped[str] = mapped_column(String(24), default="push")
    kind: Mapped[str] = mapped_column(String(24), default="alert")  # alert|escalation
    status: Mapped[str] = mapped_column(String(16), default="queued")  # queued|sent|skipped
    scheduled_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    detail: Mapped[str] = mapped_column(String(240), default="")
    __table_args__ = (UniqueConstraint("event_id", "kind", "channel", name="uq_notif"),)


class RateHit(Base):
    __tablename__ = "rate_hits"
    id: Mapped[int] = mapped_column(primary_key=True)
    bucket: Mapped[str] = mapped_column(String(120), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, index=True)


class StoreSeq(Base):
    __tablename__ = "store_seq"
    store_id: Mapped[int] = mapped_column(primary_key=True)
    last_seq: Mapped[int] = mapped_column(Integer, default=0)


class LabelRevision(Base):
    """§1 №9: ML белгісінің тарихы — ескі шешім жоғалмайды."""
    __tablename__ = "label_revisions"
    id: Mapped[int] = mapped_column(primary_key=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("events.id"), index=True)
    label: Mapped[str] = mapped_column(String(32))
    reason: Mapped[str] = mapped_column(String(64), default="")
    actor_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class ProjectProfile(Base):
    """SmartEye Lab 13 business case; a single editable project record."""
    __tablename__ = "project_profile"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    project_name: Mapped[str] = mapped_column(String(120))
    slogan: Mapped[str] = mapped_column(String(180))
    problem_solution: Mapped[str] = mapped_column(Text)
    target_audience: Mapped[str] = mapped_column(Text)
    market_trend: Mapped[str] = mapped_column(Text)
    market_sources: Mapped[str] = mapped_column(Text)
    market_year: Mapped[int] = mapped_column(Integer, default=2026)
    sizing_source: Mapped[str] = mapped_column(Text, default="")
    sizing_method: Mapped[str] = mapped_column(Text, default="")
    customers: Mapped[int] = mapped_column(Integer, default=0)
    annual_value_kzt: Mapped[float] = mapped_column(Numeric(18, 2), default=0)
    sam_share_pct: Mapped[float] = mapped_column(Numeric(6, 2), default=0)
    som_share_pct: Mapped[float] = mapped_column(Numeric(6, 2), default=0)
    interview_count: Mapped[int] = mapped_column(Integer, default=0)
    interview_summary: Mapped[str] = mapped_column(Text, default="")
    mvp_decision: Mapped[str] = mapped_column(String(8), default="build")
    mvp_reasoning: Mapped[str] = mapped_column(Text, default="")
    next_metric: Mapped[str] = mapped_column(Text, default="")
    updated_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow)
    __table_args__ = (
        CheckConstraint("id = 1", name="ck_project_profile_singleton"),
        CheckConstraint("customers >= 0", name="ck_project_customers_nonnegative"),
        CheckConstraint("annual_value_kzt >= 0", name="ck_project_annual_value_nonnegative"),
        CheckConstraint("sam_share_pct BETWEEN 0 AND 100", name="ck_project_sam_share"),
        CheckConstraint("som_share_pct BETWEEN 0 AND 100", name="ck_project_som_share"),
        CheckConstraint("interview_count >= 0", name="ck_project_interview_count"),
        CheckConstraint("mvp_decision IN ('build','pivot','stop')", name="ck_project_decision"),
    )


class ProjectCompetitor(Base):
    """Source-linked alternatives recorded with the SmartEye project profile."""
    __tablename__ = "project_competitors"
    id: Mapped[int] = mapped_column(primary_key=True)
    project_id: Mapped[int] = mapped_column(ForeignKey("project_profile.id", ondelete="CASCADE"), index=True)
    position: Mapped[int] = mapped_column(Integer, default=1)
    name: Mapped[str] = mapped_column(String(120))
    features: Mapped[str] = mapped_column(Text)
    price: Mapped[str] = mapped_column(String(240))
    access: Mapped[str] = mapped_column(String(240))
    strengths: Mapped[str] = mapped_column(Text)
    weaknesses: Mapped[str] = mapped_column(Text)
    source_url: Mapped[str] = mapped_column(String(500))
    checked_at: Mapped[str] = mapped_column(String(10), default="2026-11-26")
