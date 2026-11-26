"""State machine — бір ақиқат көзі.

Frontend статустары осы модульден генерацияланады (/api/meta),
сондықтан UI мен backend статусы алшақтай алмайды (§2 п.5).
"""
from __future__ import annotations

# ACK — статус емес, бөлек өріс (ack_at). Мұнда тек classification/resolution.
EVENT_STATUS = {
    "new": {"confirmed", "false_alarm"},
    "confirmed": {"resolved"},
    "false_alarm": set(),   # өзгерту тек label revision арқылы
    "resolved": set(),
}

ITEM_STATUS = {
    "detected": {"verified", "discarded"},
    "verified": {"stored"},
    "stored": {"reserved", "disposed", "transferred"},
    "reserved": {"returned", "stored"},
    "returned": set(),
    "disposed": set(),
    "transferred": set(),
    "discarded": set(),
}

CASE_STATUS = {
    "submitted": {"in_review", "withdrawn", "expired"},
    "in_review": {"approved", "rejected", "needs_info", "withdrawn", "expired"},
    "needs_info": {"in_review", "expired"},
    "approved": {"handed_over", "expired", "rejected"},
    "rejected": set(),
    "withdrawn": set(),
    "expired": set(),
    "handed_over": set(),
}

FALSE_ALARM_REASONS = {
    "paid_other_register": "Басқа кассада төленді",
    "staff_action": "Қызметкердің әрекеті",
    "own_item": "Өз заты",
    "camera_glitch": "Камера/жарық ақауы",
    "other": "Басқа",
}

EVENT_TYPES = {
    "payment_not_confirmed": "Төлем расталмаған",
    "sweethearting": "Кассирге қатысты күдік",
    "shelf_concealment": "Сөреде жасыру",
    "exit_without_payment": "Төлемсіз шығу",
    "after_hours_motion": "Жұмыс уақытынан тыс қозғалыс",
    "unattended_item": "Жанында адам жоқ зат · тексеру қажет",
    "item_taken_review": "Затты алып кету · тексеру қажет",
}

CATEGORIES = {
    "phone": "Телефон",
    "bag": "Сөмке",
    "wallet": "Әмиян",
    "keys": "Кілт",
    "umbrella": "Қолшатыр",
    "glasses": "Көзілдірік",
    "clothes": "Киім",
    "documents": "Құжат/карта",
    "other": "Басқа",
}

# §3.6 / §4.4: құжат/карта порталда мүлдем жоқ, галереяға түспейді
FORBIDDEN_PUBLIC = {"documents"}

ROLES = {"owner": "Ие", "manager": "Менеджер", "cashier": "Кассир", "guard": "Күзетші"}


class TransitionError(Exception):
    def __init__(self, src: str, dst: str):
        super().__init__(f"Рұқсат етілмеген ауысу: {src} → {dst}")
        self.src, self.dst = src, dst


def can(machine: dict, src: str, dst: str) -> bool:
    return dst in machine.get(src, set())


def check(machine: dict, src: str, dst: str) -> None:
    """Тек осы функция арқылы ауысу жасалады."""
    if not can(machine, src, dst):
        raise TransitionError(src, dst)
