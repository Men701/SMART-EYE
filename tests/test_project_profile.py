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


def test_public_tunnel_disables_untrusted_edge_ingest(client, monkeypatch):
    from app.config import settings

    monkeypatch.setattr(settings, "PUBLIC_TUNNEL_ENABLED", True)
    response = client.post("/api/events/ingest", json={
        "event_id": "public-test", "store_slug": "astana-1", "type": "left_item",
    })
    assert response.status_code == 404
