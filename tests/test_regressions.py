"""Осы өзгерістердің регрессия тесттері (қате түзетулері).

Таза функциялар (crypto/utils/fsm) тәуелділіксіз жұмыс істейді. API тесттері
`client`/`owner` фикстурасын қажет етеді (conftest арқылы SQLite).
"""
import pytest

from app import db
from app.crypto import seal, unseal
from app.fsm import ITEM_STATUS, TransitionError, check
from app.utils import mask_contact, mask_phone, normalize_phone, normalize_ticket


# ---------- таза функциялар ----------
def test_field_encryption_roundtrip_and_not_plaintext():
    token = seal("+77001112233")
    assert "77001112233" not in token
    assert unseal(token) == "+77001112233"


def test_unseal_legacy_plaintext_is_passthrough():
    # бұрынғы шифрланбаған жолдар қатемен құлатпауы керек
    assert unseal("+77001112233") == "+77001112233"
    assert unseal("") == ""
    assert unseal(None) == ""


def test_ticket_normalization_handles_cyrillic_lookalikes():
    # орыс пернетақтасындағы «к» мен «м» → латын K/M
    assert normalize_ticket("к7м4-q2xr") == "K7M4Q2XR"
    assert normalize_ticket("  k7m4 q2xr ") == "K7M4Q2XR"


def test_phone_normalization_variants():
    for raw in ("8 707 123 45 67", "+7 707 123 45 67", "707 123 45 67"):
        assert normalize_phone(raw) == "+77071234567"
    assert normalize_phone("123") is None


def test_contact_masking_hides_full_value():
    assert mask_contact("ali@mail.kz").endswith("@mail.kz")
    assert "ali@" not in mask_contact("ali@mail.kz")
    assert mask_contact("@store_owner").startswith("@st")
    assert mask_contact("") == "—"
    assert mask_phone("+77071234567") == "+7707***67"


def test_item_fsm_requires_verified_before_reserved():
    with pytest.raises(TransitionError):
        check(ITEM_STATUS, "verified", "reserved")
    check(ITEM_STATUS, "verified", "stored")
    check(ITEM_STATUS, "stored", "reserved")


def test_replication_lag_is_zero_when_standby_has_replayed_primary_wal(monkeypatch):
    class Connection:
        def __init__(self, *, primary=False):
            self.primary = primary

        def __enter__(self):
            return self

        def __exit__(self, *_):
            return None

        def execute(self, query, params=None):
            from unittest.mock import Mock

            result = Mock()
            if self.primary:
                result.scalar.return_value = "0/31B1300"
            elif "pg_wal_lsn_diff" in str(query):
                result.scalar.return_value = 0
            else:
                result.mappings.return_value.first.return_value = {
                    "recovery": True,
                    "replay_lsn": "0/31B1300",
                    "replay_age": 2900,
                }
            return result

    class Engine:
        def __init__(self, *, primary=False):
            self.primary = primary

        def connect(self):
            return Connection(primary=self.primary)

    monkeypatch.setattr(db, "IS_POSTGRES", True)
    monkeypatch.setattr(db, "write_engine", Engine(primary=True))
    monkeypatch.setattr(db, "read_engine", Engine())

    assert db.replication_lag_seconds() == 0.0


# ---------- API (conftest client) ----------
def test_ingest_key_is_not_derived_from_secret(client):
    from app.config import settings
    body = {"event_id": "reg-key-1", "store_slug": "astana-1", "type": "shelf_concealment"}
    # бұрынғы схема: SECRET_KEY-тің алғашқы 16 таңбасы — енді қабылданбайды
    r = client.post("/api/events/ingest", json=body,
                    headers={"x-ingest-key": settings.SECRET_KEY[:16]})
    assert r.status_code == 401


def test_bad_occurred_at_is_422_not_500(client):
    from app.config import settings
    r = client.post("/api/events/ingest",
                    json={"event_id": "reg-bad-ts", "store_slug": "astana-1",
                          "type": "shelf_concealment", "occurred_at": "not-a-date"},
                    headers={"x-ingest-key": settings.INGEST_KEY})
    assert r.status_code == 422


def test_ingested_camera_event_refreshes_camera_liveness(owner):
    from app.config import settings

    cameras = owner.get("/api/cameras").json()["items"]
    camera = next(c for c in cameras if c["name"] == "Касса 1")
    previous_heartbeat = camera["last_heartbeat_at"]

    response = owner.post(
        "/api/events/ingest",
        json={
            "event_id": "camera-heartbeat-regression",
            "store_slug": "astana-1",
            "type": "shelf_concealment",
            "camera_name": camera["name"],
        },
        headers={"x-ingest-key": settings.INGEST_KEY},
    )
    assert response.status_code == 200

    refreshed = owner.get("/api/cameras").json()["items"]
    updated_camera = next(c for c in refreshed if c["id"] == camera["id"])
    assert updated_camera["last_heartbeat_at"] != previous_heartbeat


def test_login_failures_are_rate_limited(client):
    """Бұрын әр 401 транзакциясы rollback болып, санақ жоғалатын — енді лимит жұмыс істейді."""
    statuses = []
    for _ in range(25):
        statuses.append(client.post("/api/auth/login", json={
            "email": "owner@smarteye.kz", "password": "wrong-password"}).status_code)
    assert 429 in statuses
    assert statuses[-1] == 429


def test_reject_releases_reservation(owner):
    cases = owner.get("/api/cases?status=in_review").json()["items"]
    bag = owner.get("/api/items?category=bag&status=stored").json()["items"]
    if not cases or not bag:
        pytest.skip("демо-деректерде сәйкес іс немесе зат жоқ")
    case_id, item_id = cases[0]["id"], bag[0]["id"]
    r = owner.post(f"/api/cases/{case_id}/decision", json={"decision": "approved", "item_id": item_id})
    assert r.status_code == 200, r.text
    assert owner.get(f"/api/items/{item_id}").json()["status"] == "reserved"
    r = owner.post(f"/api/cases/{case_id}/decision", json={"decision": "rejected", "note": "тест"})
    assert r.status_code == 200, r.text
    # резерв босады: зат қайта «сақтауда»
    assert owner.get(f"/api/items/{item_id}").json()["status"] == "stored"


def test_transition_cannot_bypass_case_flow(owner):
    items = owner.get("/api/items?status=stored").json()["items"]
    if not items:
        pytest.skip("сақтауда зат жоқ")
    r = owner.post(f"/api/items/{items[0]['id']}/transition", json={"to": "reserved"})
    assert r.status_code == 409
    assert r.json()["detail"]["code"] == "use_case_flow"


def test_delete_item_with_proposed_match_does_not_500(owner):
    created = owner.post("/api/items", json={"title": "Тест кілт", "category": "keys",
                                             "slot": "T-1"}).json()
    # осы категорияға іс → ұсынылған сәйкестік жолы пайда болады
    owner.post("/api/public/cases", json={"store_slug": "astana-1", "category": "keys",
                                          "phone": "+7 701 000 10 10", "description": "тест кілт"})
    r = owner.delete(f"/api/items/{created['id']}")
    assert r.status_code == 200, r.text


def test_accounts_list_is_demo_only_and_present_in_demo(client):
    r = client.get("/api/auth/accounts")
    assert r.status_code == 200          # тест ортасында SEED_DEMO=1


def test_cashier_unacked_count_never_exceeds_owner(owner, cashier):
    owner_unacked = owner.get("/api/events?limit=5").json()["unacked"]
    cashier_unacked = cashier.get("/api/events?limit=5").json()["unacked"]
    assert cashier_unacked <= owner_unacked
