"""Сұраныс схемалары (валидация серверде, фронтта дубльделеді)."""
from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class LoginIn(BaseModel):
    email: str
    password: str
    totp: str | None = None


class IngestIn(BaseModel):
    """Edge оқиғаны жібереді. event_id — edge-те жасалған UUID (idempotency)."""
    event_id: str
    store_slug: str = "astana-1"
    type: str
    camera_name: str | None = None
    zone: str = ""
    confidence: Literal["high", "medium", "low"] = "medium"
    occurred_at: str | None = None
    pos_match: str = "no_receipt"


class AckIn(BaseModel):
    version: int | None = None


class ClassifyIn(BaseModel):
    verdict: Literal["confirmed", "false_alarm"]
    reason: str | None = None
    version: int | None = None


class ResolveIn(BaseModel):
    note: str = ""
    version: int | None = None


class UnblurIn(BaseModel):
    reason: str = Field(min_length=3, max_length=200)


class ItemIn(BaseModel):
    title: str = Field(min_length=2, max_length=160)
    category: str
    slot: str = Field(default="", max_length=48)
    secret_attrs: dict[str, str] = {}
    notes: str = ""
    risk_tier: Literal["normal", "sensitive", "forbidden"] = "normal"


class ItemTransitionIn(BaseModel):
    to: str
    note: str = ""
    version: int | None = None


class ItemVisibilityIn(BaseModel):
    public_visible: bool


class ProductIn(BaseModel):
    sku: str | None = Field(default=None, max_length=48)
    barcode: str | None = Field(default=None, min_length=4, max_length=14, pattern=r"^\d+$")
    name: str = Field(min_length=2, max_length=160)
    category: str = Field(default="", max_length=80)
    unit_price_kzt: int = Field(default=0, ge=0, le=2_000_000_000)
    stock_quantity: int = Field(default=0, ge=0, le=1_000_000)
    low_stock_threshold: int = Field(default=3, ge=0, le=1_000_000)


class ProductUpdateIn(BaseModel):
    sku: str | None = Field(default=None, max_length=48)
    barcode: str | None = Field(default=None, min_length=4, max_length=14, pattern=r"^\d+$")
    name: str = Field(min_length=2, max_length=160)
    category: str = Field(default="", max_length=80)
    unit_price_kzt: int = Field(default=0, ge=0, le=2_000_000_000)
    low_stock_threshold: int = Field(default=3, ge=0, le=1_000_000)


class StockAdjustmentIn(BaseModel):
    delta: int = Field(ge=-1_000_000, le=1_000_000)
    reason: str = Field(min_length=3, max_length=240)


class LossIncidentIn(BaseModel):
    product_id: int | None = None
    source_event_id: int | None = None
    quantity: int = Field(default=1, ge=1, le=100_000)
    reason_code: Literal[
        "exit_without_payment", "shelf_concealment", "payment_mismatch",
        "inventory_discrepancy", "other",
    ]
    occurred_at: datetime | None = None
    location: str = Field(default="", max_length=120)
    details: str = Field(min_length=8, max_length=2000)


class LossIncidentTransitionIn(BaseModel):
    to: Literal["investigating", "confirmed", "returned", "false_alarm", "closed"]
    note: str = Field(default="", max_length=2000)
    version: int | None = None


class PublicCaseIn(BaseModel):
    store_slug: str
    category: str
    day: str = ""            # YYYY-MM-DD
    window_from: str = ""     # "14:00"
    window_to: str = ""
    description: str = Field(default="", max_length=1000)
    phone: str
    channel: Literal["whatsapp", "sms"] = "whatsapp"
    consent: bool = True


class CaseDecisionIn(BaseModel):
    decision: Literal["in_review", "approved", "rejected", "needs_info", "withdrawn", "expired"]
    item_id: int | None = None
    note: str = ""


class HandoverIn(BaseModel):
    proxy: bool = False
    signature: str = ""      # планшеттегі қолтаңба hash-ы, сурет емес
    secret_checked: bool = False


class HeartbeatIn(BaseModel):
    camera_id: int


class ProjectCompetitorIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    features: str = Field(min_length=12, max_length=1200)
    price: str = Field(min_length=3, max_length=240)
    access: str = Field(min_length=5, max_length=240)
    strengths: str = Field(min_length=8, max_length=800)
    weaknesses: str = Field(min_length=8, max_length=800)
    source_url: str = Field(min_length=8, max_length=500, pattern=r"^https://")


class ProjectProfileIn(BaseModel):
    project_name: str = Field(min_length=3, max_length=120)
    slogan: str = Field(min_length=5, max_length=180)
    problem_solution: str = Field(min_length=80, max_length=4000)
    target_audience: str = Field(min_length=40, max_length=2000)
    market_trend: str = Field(min_length=60, max_length=2500)
    market_sources: str = Field(min_length=20, max_length=3000)
    market_year: int = Field(ge=2000, le=2100)
    sizing_source: str = Field(min_length=10, max_length=1500)
    sizing_method: str = Field(min_length=30, max_length=2000)
    customers: int = Field(ge=0, le=100_000_000)
    annual_value_kzt: float = Field(ge=0, le=1_000_000_000_000)
    sam_share_pct: float = Field(ge=0, le=100)
    som_share_pct: float = Field(ge=0, le=100)
    interview_count: int = Field(ge=0, le=100_000)
    interview_summary: str = Field(min_length=20, max_length=3000)
    mvp_decision: Literal["build", "pivot", "stop"]
    mvp_reasoning: str = Field(min_length=60, max_length=3000)
    next_metric: str = Field(min_length=20, max_length=1000)
    competitors: list[ProjectCompetitorIn] = Field(min_length=3, max_length=6)
