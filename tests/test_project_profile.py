"""Lab 13 project passport access, validation and evidence-safe market sizing."""


def test_project_profile_requires_owner(client):
    client.post("/api/auth/logout")
    assert client.get("/api/admin/project").status_code == 401


def test_project_profile_is_owner_only(cashier):
    assert cashier.get("/api/admin/project").status_code == 403


def test_project_profile_has_three_sourced_alternatives_and_labeled_market_scenario(owner):
    response = owner.get("/api/admin/project")
    assert response.status_code == 200
    data = response.json()
    assert len(data["competitors"]) >= 3
    assert all(row["source_url"].startswith("https://") for row in data["competitors"])
    assert data["sizing"]["complete"] is True
    assert data["sizing"]["tam_kzt"] == 86_177_520_000
    assert data["sizing"]["sam_kzt"] == 12_926_628_000
    assert data["sizing"]["som_kzt"] == 129_266_280
    assert data["validation"]["interviews_complete"] is False
    assert data["profile"]["interview_count"] == 0
    assert "жорамал" in data["profile"]["sizing_method"].lower()


def test_project_profile_saves_to_primary_and_calculates_tam_sam_som(owner):
    current = owner.get("/api/admin/project").json()
    profile = current["profile"]
    profile.update({
        "customers": 100,
        "annual_value_kzt": 120_000,
        "sam_share_pct": 50,
        "som_share_pct": 10,
        "interview_count": 5,
    })
    competitors = [{key: value for key, value in row.items()
                    if key not in {"id", "checked_at"}}
                   for row in current["competitors"]]

    response = owner.put("/api/admin/project", json={**profile, "competitors": competitors})
    assert response.status_code == 200, response.text
    sizing = response.json()["sizing"]
    assert sizing["tam_kzt"] == 12_000_000
    assert sizing["sam_kzt"] == 6_000_000
    assert sizing["som_kzt"] == 600_000
    assert response.json()["validation"]["interviews_complete"] is True


def test_public_tunnel_hides_demo_credentials(client, monkeypatch):
    from app.config import settings

    monkeypatch.setattr(settings, "PUBLIC_TUNNEL_ENABLED", True)
    assert client.get("/api/auth/accounts").status_code == 404
    assert client.post("/api/auth/demo-login?role=owner").status_code == 404


def test_local_role_picker_accounts_are_restored_and_login_works(client, monkeypatch):
    from sqlalchemy import select

    from app.config import settings
    from app.db import write_session
    from app.models import User
    from app.security import hash_password, verify_password
    from app.seed import restore_local_demo_accounts

    monkeypatch.setattr(settings, "SEED_DEMO", True)
    monkeypatch.setattr(settings, "PUBLIC_TUNNEL_ENABLED", False)
    passwords = {
        "owner@smarteye.kz": ("owner", "Owner123!"),
        "manager@smarteye.kz": ("manager", "Manager123!"),
        "cashier@smarteye.kz": ("cashier", "Cashier123!"),
        "guard@smarteye.kz": ("guard", "Guard123!"),
    }
    with write_session() as db:
        for email in passwords:
            user = db.execute(select(User).where(User.email == email)).scalar_one()
            user.is_active = False
            user.password_hash = hash_password("old-public-password")

    assert restore_local_demo_accounts() == 4
    with write_session() as db:
        for email, (role, password) in passwords.items():
            user = db.execute(select(User).where(User.email == email)).scalar_one()
            assert user.is_active is True
            assert user.role == role
            assert verify_password(password, user.password_hash)

    response = client.post("/api/auth/login", json={
        "email": "cashier@smarteye.kz", "password": "Cashier123!",
    })
    assert response.status_code == 200, response.text
    client.post("/api/auth/logout")


def test_local_demo_account_restore_is_blocked_on_public_tunnel(client, monkeypatch):
    from sqlalchemy import select

    from app.config import settings
    from app.db import write_session
    from app.models import User
    from app.seed import restore_local_demo_accounts

    monkeypatch.setattr(settings, "SEED_DEMO", True)
    monkeypatch.setattr(settings, "PUBLIC_TUNNEL_ENABLED", True)
    with write_session() as db:
        user = db.execute(select(User).where(User.email == "manager@smarteye.kz")).scalar_one()
        user.is_active = False

    assert restore_local_demo_accounts() == 0
    with write_session() as db:
        user = db.execute(select(User).where(User.email == "manager@smarteye.kz")).scalar_one()
        assert user.is_active is False


def test_public_tunnel_disables_untrusted_edge_ingest(client, monkeypatch):
    from app.config import settings

    monkeypatch.setattr(settings, "PUBLIC_TUNNEL_ENABLED", True)
    response = client.post("/api/events/ingest", json={
        "event_id": "public-test", "store_slug": "astana-1", "type": "left_item",
    })
    assert response.status_code == 404
