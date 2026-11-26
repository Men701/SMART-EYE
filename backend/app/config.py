"""Конфигурация. Барлық құпия тек орта айнымалыларынан (12-factor)."""
import os
from pathlib import Path


def _env(key: str, default: str | None = None) -> str | None:
    v = os.environ.get(key)
    return v if v not in (None, "") else default


BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = Path(_env("DATA_DIR", str(BASE_DIR / "data")))
DATA_DIR.mkdir(parents=True, exist_ok=True)


class Settings:
    # --- дерекқор: жазу = primary, оқу = standby (Hot Standby, read-only)
    WRITE_DB_URL: str = _env("WRITE_DB_URL") or _env("DATABASE_URL") or f"sqlite:///{DATA_DIR/'smarteye.db'}"
    READ_DB_URL: str = _env("READ_DB_URL") or _env("WRITE_DB_URL") or _env("DATABASE_URL") or f"sqlite:///{DATA_DIR/'smarteye.db'}"
    PRIMARY_DB_URL: str = _env("PRIMARY_DB_URL") or _env("WRITE_DB_URL") or _env("DATABASE_URL") or f"sqlite:///{DATA_DIR/'smarteye.db'}"
    STANDBY_DB_URL: str = _env("STANDBY_DB_URL") or _env("READ_DB_URL") or _env("WRITE_DB_URL") or _env("DATABASE_URL") or f"sqlite:///{DATA_DIR/'smarteye.db'}"

    # --- қауіпсіздік
    SECRET_KEY: str = _env("SECRET_KEY", "dev-only-change-me")
    PHONE_HMAC_KEY: str = _env("PHONE_HMAC_KEY", "dev-only-phone-hmac-key")
    SESSION_COOKIE: str = _env("SESSION_COOKIE", "se_app_sid")
    SESSION_COOKIE_SECURE: bool = _env("SESSION_COOKIE_SECURE", "0") == "1"
    SESSION_TTL_HOURS: int = int(_env("SESSION_TTL_HOURS", "12"))
    # Edge → сервер ингест кілті. SECRET_KEY-тен БӨЛЕК (JWT құпиясын ағызбау үшін).
    INGEST_KEY: str = _env("INGEST_KEY", "dev-only-ingest-key-change-me")
    # Өрістік шифрлау кілті (Fernet, base64 32 байт). Бос болса SECRET_KEY-тен туындайды.
    FIELD_ENC_KEY: str | None = _env("FIELD_ENC_KEY")
    MEDIA_TOKEN_TTL_SEC: int = int(_env("MEDIA_TOKEN_TTL_SEC", "300"))       # unblur: 5 мин
    QUICKVIEW_TTL_SEC: int = int(_env("QUICKVIEW_TTL_SEC", "1800"))          # /q/:token: 30 мин

    # --- эскалация (persistent sweeper, setTimeout емес)
    ESCALATE_AFTER_SEC: int = int(_env("ESCALATE_AFTER_SEC", "45"))
    LATE_EVENT_THRESHOLD_SEC: int = int(_env("LATE_EVENT_THRESHOLD_SEC", "600"))
    START_SWEEPER: bool = _env("START_SWEEPER", "1") == "1"
    AUTO_GENERATE_EVENTS: bool = _env("AUTO_GENERATE_EVENTS", "0") == "1"

    # WhatsApp-reverse верификация: нақты webhook жоқ, демо-симуляция тек демо-режимде қосылады
    DEMO_VERIFY: bool = (_env("SEED_DEMO", "1") == "1"
                         and _env("PUBLIC_TUNNEL_ENABLED", "0") != "1")
    WA_BUSINESS_NUMBER: str = _env("WA_BUSINESS_NUMBER", "77000000000")

    # --- лимиттер (алаяқтық/спам)
    RATE_PHONE_PER_DAY: int = int(_env("RATE_PHONE_PER_DAY", "5"))
    RATE_IP_PER_HOUR: int = int(_env("RATE_IP_PER_HOUR", "20"))
    RATE_IP_PORTAL_PER_HOUR: int = int(_env("RATE_IP_PORTAL_PER_HOUR", "120"))

    # --- басқа
    SEED_DEMO: bool = _env("SEED_DEMO", "1") == "1"
    PUBLIC_TUNNEL_ENABLED: bool = _env("PUBLIC_TUNNEL_ENABLED", "0") == "1"
    ADMIN_EMAIL: str = _env("ADMIN_EMAIL", "owner@smarteye.kz").strip().lower()
    ADMIN_PASSWORD: str = _env("ADMIN_PASSWORD", "")
    ENABLE_RLS: bool = _env("ENABLE_RLS", "0") == "1"
    CORS_ORIGINS: list[str] = [o for o in (_env("CORS_ORIGINS", "") or "").split(",") if o]
    GITHUB_REPOSITORY_URL: str = _env("GITHUB_REPOSITORY_URL", "") or ""
    FRONTEND_DIST: str = _env("FRONTEND_DIST", str(BASE_DIR.parent / "frontend" / "dist"))
    STORE_TZ_DEFAULT: str = "Asia/Almaty"


settings = Settings()
