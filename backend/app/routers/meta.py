from __future__ import annotations

from fastapi import APIRouter

from ..fsm import (CASE_STATUS, CATEGORIES, EVENT_STATUS, EVENT_TYPES,
                   FALSE_ALARM_REASONS, ITEM_STATUS, ROLES)

router = APIRouter(prefix="/api/meta", tags=["meta"])


@router.get("")
def meta():
    """Статустар backend-тен генерацияланады — бір ақиқат көзі (§2 п.5)."""
    return {
        "event_status": sorted(EVENT_STATUS),
        "event_transitions": {k: sorted(v) for k, v in EVENT_STATUS.items()},
        "item_status": sorted(ITEM_STATUS),
        "item_transitions": {k: sorted(v) for k, v in ITEM_STATUS.items()},
        "case_transitions": {k: sorted(v) for k, v in CASE_STATUS.items()},
        "categories": CATEGORIES,
        "event_types": EVENT_TYPES,
        "false_alarm_reasons": FALSE_ALARM_REASONS,
        "roles": ROLES,
    }
