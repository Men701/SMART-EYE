"""Өрістік шифрлау (§5.4): телефон, құпия атрибуттар — Fernet (AES-128-CBC + HMAC-SHA256).

Кілт `FIELD_ENC_KEY`-тен алынады; ол жоқ болса `SECRET_KEY`-тен SHA-256 арқылы туындайды.
Ескі (шифрланбаған) жолдар үшін `unseal` мәнді өзгеріссіз қайтарады — сондықтан
бұрыңғы демо-деректер қатемен құламайды.
"""
from __future__ import annotations

import base64
import hashlib
from functools import lru_cache

from cryptography.fernet import Fernet, InvalidToken

from .config import settings


@lru_cache(maxsize=1)
def _fernet() -> Fernet:
    if settings.FIELD_ENC_KEY:
        return Fernet(settings.FIELD_ENC_KEY.encode())
    digest = hashlib.sha256(("field|" + settings.SECRET_KEY).encode()).digest()
    return Fernet(base64.urlsafe_b64encode(digest))


def seal(plain: str) -> str:
    """Жаза алдында шифрлайды."""
    return _fernet().encrypt(plain.encode("utf-8")).decode("ascii")


def unseal(value: str | None) -> str:
    """Оқу кезінде ашады. Шифрланбаған ескі мән болса — өзі қайтады."""
    if not value:
        return ""
    try:
        return _fernet().decrypt(value.encode("ascii")).decode("utf-8")
    except (InvalidToken, ValueError):
        return value
