"""Код/токен, телефон, hash-чейн, уақыт белдеуі — кішкентай көмекшілер."""
from __future__ import annotations

import hashlib
import hmac
import json
import re
import secrets
from datetime import datetime, timezone

from .config import settings

# §5.3: 31 таңба, 0/O/1/I/L шатастыратын таңбалар жоқ
ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"

# Кирилл омоглифтері → латын (§5.3). Орыс пернетақтасымен терілген код.
CYR2LAT = str.maketrans({
    "А": "A", "В": "B", "Е": "E", "К": "K", "М": "M", "Н": "H", "О": "O",
    "Р": "P", "С": "C", "Т": "T", "Х": "X", "У": "Y", "Ј": "J", "І": "I",
    "а": "A", "в": "B", "е": "E", "к": "K", "м": "M", "н": "H", "о": "O",
    "р": "P", "с": "C", "т": "T", "х": "X", "у": "Y",
})


def new_ticket_code(length: int = 8) -> str:
    """Адамға айтуға болатын код (қызметкермен сөйлесу үшін)."""
    return "".join(secrets.choice(ALPHABET) for _ in range(length))


def format_ticket(code: str) -> str:
    return f"{code[:4]}-{code[4:]}" if len(code) == 8 else code


def normalize_ticket(raw: str) -> str:
    """Бос орын/сызықша алу, uppercase, кирилл→латын."""
    s = (raw or "").strip().upper().translate(CYR2LAT)
    return re.sub(r"[^0-9A-Z]", "", s)


def new_token() -> str:
    """192 бит құпия токен (сілтеме үшін)."""
    return secrets.token_urlsafe(24)


# ---------- телефон ----------
_KZ_MOBILE = re.compile(r"^7(70[0-9]|77[0-9]|74[0-9]|71[0-9]|76[0-9])[0-9]{7}$")


def normalize_phone(raw: str) -> str | None:
    """8 707…, +7 707…, 707… → +77071234567. ҚР/РФ екеуі де +7."""
    digits = re.sub(r"\D", "", raw or "")
    if len(digits) == 10:
        digits = "7" + digits
    if len(digits) == 11 and digits[0] == "8":
        digits = "7" + digits[1:]
    if len(digits) != 11 or not digits.startswith("7"):
        return None
    if not _KZ_MOBILE.match(digits):
        return None
    return "+" + digits


def phone_hash(e164: str) -> str:
    return hmac.new(settings.PHONE_HMAC_KEY.encode(), e164.encode(), hashlib.sha256).hexdigest()


def mask_phone(e164: str) -> str:
    return f"{e164[:5]}***{e164[-2:]}" if len(e164) >= 8 else "***"


def mask_contact(raw: str) -> str:
    """Телефон немесе email/Telegram — екеуі де толық күйінде сыртқа шықпайды."""
    raw = (raw or "").strip()
    if not raw:
        return "—"
    if "@" in raw and not raw.startswith("@"):
        local, _, domain = raw.partition("@")
        return f"{local[:2]}***@{domain}"
    if raw.startswith("@"):
        return raw[:3] + "***"
    e164 = normalize_phone(raw)
    return mask_phone(e164) if e164 else "***"


# ---------- hash-чейн ----------
def chain_hash(prev_hash: str, payload: dict) -> str:
    canon = json.dumps(payload, sort_keys=True, ensure_ascii=False, default=str)
    return hashlib.sha256((prev_hash + "|" + canon).encode()).hexdigest()


# ---------- уақыт ----------
def utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def iso(dt: datetime | None) -> str | None:
    """Базада UTC, фронт өз белдеуіне аударады (§1 №13)."""
    if dt is None:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def csv_safe(value: str) -> str:
    """CSV/Excel injection (§6)."""
    if value and value[0] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + value
    return value
