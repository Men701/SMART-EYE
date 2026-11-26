"""API шынында жұмыс істей ме — негізгі P0 сценарийлер."""
import re


def test_health(client):
    assert client.get("/api/health").json()["ok"] is True


def test_login_required(client):
    client.post("/api/auth/logout")
    assert client.get("/api/events").status_code == 401


def test_owner_dashboard(owner):
    r = owner.get("/api/dashboard")
    assert r.status_code == 200
    data = r.json()
    assert data["counts"]["today"] >= 1
    # §1 №5: «тыныш» тек жүйе көріп тұрғанда
    assert data["quiet_state"]["key"] in {"all_clear", "partially_blind", "system_blind", "store_closed"}


def test_events_are_paginated_by_cursor(owner):
    r = owner.get("/api/events?limit=2").json()
    assert len(r["items"]) == 2
    assert "next_cursor" in r


def test_false_alarm_requires_reason(owner):
    ev = owner.get("/api/events?status=new&limit=1").json()["items"][0]
    r = owner.post(f"/api/events/{ev['id']}/classify", json={"verdict": "false_alarm"})
    assert r.status_code == 422


def test_illegal_transition_returns_409(owner):
    ev = owner.get("/api/events?status=resolved&limit=1").json()["items"][0]
    r = owner.post(f"/api/events/{ev['id']}/classify", json={"verdict": "confirmed"})
    assert r.status_code == 409
    assert r.json()["detail"]["code"] == "invalid_transition"


def test_version_conflict(owner):
    ev = owner.get("/api/events?status=new&limit=1").json()["items"][0]
    r = owner.post(f"/api/events/{ev['id']}/classify",
                   json={"verdict": "confirmed", "version": ev["version"] + 99})
    assert r.status_code == 409
    assert r.json()["detail"]["code"] == "version_conflict"


def test_cashier_cannot_classify(cashier):
    evs = cashier.get("/api/events?limit=20").json()["items"]
    assert evs, "кемінде бір оқиға көрінуі керек"
    r = cashier.post(f"/api/events/{evs[0]['id']}/classify", json={"verdict": "confirmed"})
    assert r.status_code == 403


def test_cashier_does_not_see_sweethearting(cashier):
    types = [e["type"] for e in cashier.get("/api/events?limit=100").json()["items"]]
    assert "sweethearting" not in types


def test_unblur_requires_reason_and_logs(owner):
    ev = owner.get("/api/events?limit=1").json()["items"][0]
    assert owner.post(f"/api/events/{ev['id']}/unblur", json={"reason": "x"}).status_code == 422
    r = owner.post(f"/api/events/{ev['id']}/unblur", json={"reason": "полиция сұранысы"})
    assert r.status_code == 200
    assert r.json()["expires_in"] > 0
    actions = [a["action"] for a in owner.get(f"/api/events/{ev['id']}").json()["actions"]]
    assert "unblur" in actions


def test_original_media_never_served(owner):
    assert owner.get("/api/media/original/1").status_code == 403


def test_audit_chain_is_valid(owner):
    r = owner.get("/api/audit/verify").json()
    assert r["ok"] is True, r
    assert r["checked"] > 0


def test_public_store_has_no_photos_no_brand(client):
    r = client.get("/api/public/stores/astana-1").json()
    blob = str(r)
    assert "photo" not in blob and "thumb" not in blob
    for row in r["today"]:
        assert set(row) == {"category", "label", "count"}
    assert r["available_items"] == []


def test_found_item_public_visibility_is_explicit_and_redacted(client, owner):
    created = owner.post("/api/items", json={
        "title": "Samsung Galaxy A52 (қара қапта)", "category": "phone",
        "slot": "B-04", "secret_attrs": {"экран": "сызат"},
    })
    assert created.status_code == 200
    item = created.json()

    assert client.get("/api/public/stores/astana-1").json()["available_items"] == []

    published = owner.post(f"/api/items/{item['id']}/visibility",
                           json={"public_visible": True})
    assert published.status_code == 200
    assert published.json()["public_visible"] is True
    public_items = client.get("/api/public/stores/astana-1").json()["available_items"]
    assert len(public_items) == 1
    assert set(public_items[0]) == {"category", "category_label", "found_date", "held"}
    assert public_items[0]["category"] == "phone"
    assert "Samsung" not in str(public_items)
    assert "B-04" not in str(public_items)
    assert "сызат" not in str(public_items)

    hidden = owner.post(f"/api/items/{item['id']}/visibility",
                        json={"public_visible": False})
    assert hidden.status_code == 200
    assert client.get("/api/public/stores/astana-1").json()["available_items"] == []


def test_sensitive_or_unstored_item_cannot_be_published(owner):
    sensitive = owner.post("/api/items", json={
        "title": "Жеке құжат", "category": "documents", "slot": "A-01",
    }).json()
    assert owner.post(f"/api/items/{sensitive['id']}/visibility",
                      json={"public_visible": True}).status_code == 409
    unverified = owner.post("/api/items", json={
        "title": "Жаңа телефон", "category": "phone",
    }).json()
    assert unverified["status"] == "verified"
    assert owner.post(f"/api/items/{unverified['id']}/visibility",
                      json={"public_visible": True}).status_code == 409


def test_public_case_flow_is_uniform(client):
    payload = {"store_slug": "astana-1", "category": "phone", "phone": "+7 707 999 88 77",
               "description": "қара телефон", "channel": "whatsapp"}
    r1 = client.post("/api/public/cases", json=payload)
    assert r1.status_code == 201
    body = r1.json()
    assert re.fullmatch(r"[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}", body["code"])
    assert len(body["token"]) >= 30            # 192 бит
    payload2 = dict(payload, phone="+7 707 111 22 33", category="bag")
    r2 = client.post("/api/public/cases", json=payload2)
    assert r2.json()["message"] == body["message"]     # бірдей жауап
    # токен тек статус береді, зат туралы деталь жоқ
    status_page = client.get(f"/api/public/cases/{body['token']}").json()
    assert set(status_page) >= {"code", "status", "verified"}
    assert "item" not in str(status_page).lower()


def test_submitted_case_is_immediately_visible_to_staff(owner):
    response = owner.post("/api/public/cases", json={
        "store_slug": "astana-1", "category": "phone", "phone": "+7 701 555 66 77",
        "description": "Қара түсті телефон", "channel": "whatsapp", "consent": True,
    })
    assert response.status_code == 201
    body = response.json()

    assert owner.get(f"/api/public/cases/{body['token']}").json()["status"] == "submitted"
    cases = owner.get("/api/cases").json()["items"]
    assert any(case["code"] == body["code"] for case in cases)


def test_staff_case_routes_are_scoped_to_their_store(client, owner):
    from sqlalchemy import select

    from app.db import WriteSession
    from app.models import Case
    from app.security import sha256_hex

    response = client.post("/api/public/cases", json={
        "store_slug": "almaty-1", "category": "phone", "phone": "+7 701 222 33 44",
        "description": "Басқа дүкендегі өтінім", "channel": "sms", "consent": True,
    })
    assert response.status_code == 201
    token = response.json()["token"]
    with WriteSession() as db:
        case = db.execute(select(Case).where(Case.token_hash == sha256_hex(token))).scalar_one()
        case_id = case.id
    assert case_id

    assert owner.get(f"/api/cases/{case_id}").status_code == 404
    assert owner.post(f"/api/cases/{case_id}/decision", json={
        "decision": "rejected", "note": "Рұқсатсыз тексеру",
    }).status_code == 404
    assert owner.post(f"/api/cases/{case_id}/handover", json={
        "secret_checked": True, "proxy": False, "signature": "test",
    }).status_code == 404
    assert client.get(f"/api/public/cases/{token}").json()["status"] == "submitted"


def test_camera_mutations_are_scoped_to_the_current_store(owner):
    from datetime import timedelta

    from sqlalchemy import select

    from app.db import WriteSession
    from app.models import Camera, Store
    from app.utils import utcnow

    previous_heartbeat = utcnow() - timedelta(days=1)
    with WriteSession() as db:
        store = db.execute(select(Store).where(Store.slug == "almaty-1")).scalar_one()
        camera = Camera(store_id=store.id, name="Басқа дүкен камерасы",
                        last_heartbeat_at=previous_heartbeat)
        db.add(camera)
        db.flush()
        camera_id = camera.id
        db.commit()

    assert owner.post(f"/api/cameras/{camera_id}/heartbeat").status_code == 404
    assert owner.post(f"/api/cameras/{camera_id}/simulate-offline").status_code == 404

    with WriteSession() as db:
        camera = db.get(Camera, camera_id)
        assert camera is not None
        assert camera.last_heartbeat_at == previous_heartbeat


def test_documents_category_not_in_portal(client):
    r = client.post("/api/public/cases", json={"store_slug": "astana-1", "category": "documents",
                                               "phone": "+7 707 555 44 33"})
    assert r.status_code == 422


def test_invalid_phone_rejected(client):
    r = client.post("/api/public/cases", json={"store_slug": "astana-1", "category": "phone",
                                               "phone": "123"})
    assert r.status_code == 422


def test_reserved_item_cannot_be_deleted(owner):
    items = owner.get("/api/items?status=reserved").json()["items"]
    if not items:
        return
    r = owner.delete(f"/api/items/{items[0]['id']}")
    assert r.status_code == 409


def test_lab_status_reports_nodes(owner):
    r = owner.get("/api/lab/status")
    assert r.status_code == 200
    data = r.json()
    assert "write_node" in data and "read_node" in data
    assert data["write_node"]["ok"] is True


def test_cameras_health_never_lies(client, owner):
    h = owner.get("/api/cameras").json()["health"]
    assert h["verdict"] in {"watching", "partially_blind", "system_blind", "store_closed"}
    if h["offline"] > 0 and h["is_open_hours"]:
        assert h["verdict"] != "watching"


def test_last_owner_cannot_be_deactivated(owner):
    me = owner.get("/api/auth/me").json()["user"]
    r = owner.post(f"/api/users/{me['id']}/deactivate")
    assert r.status_code == 409


def test_demo_inventory_and_staff_labels_are_available(owner):
    products = owner.get("/api/inventory/products").json()["items"]
    staff = owner.get("/api/users").json()["items"]
    assert len(products) >= 40
    assert all(product["sku"] for product in products)
    demo_products = [product for product in products if product["is_demo"]]
    barcodes = [product["barcode"] for product in demo_products]
    assert all(barcode and len(barcode) == 13 for barcode in barcodes)
    assert len(barcodes) == len(set(barcodes))
    assert all(
        sum(int(digit) * (1 if index % 2 == 0 else 3) for index, digit in enumerate(barcode)) % 10 == 0
        for barcode in barcodes
    )
    assert {user["full_name"] for user in staff} >= {
        "Самат Нұрланұлы", "Мөлдір Әлиева", "Аружан Серікқызы", "Ерлан Бекұлы",
    }
    product = demo_products[0]
    lookup = owner.get(f"/api/inventory/products/barcode/{product['barcode']}")
    assert lookup.status_code == 200
    assert lookup.json()["product"]["id"] == product["id"]
    assert lookup.json()["inventory_status"] in {"in_stock", "out_of_stock"}
    assert owner.get("/api/inventory/products/barcode/9999999999999").status_code == 404
    assert owner.get(f"/api/inventory/products?q={product['barcode']}").json()["items"][0]["id"] == product["id"]


def test_loss_incident_tracks_confirmation_return_and_stock_ledger(owner):
    product = owner.post("/api/inventory/products", json={
        "sku": "TEST-LOSS-1",
        "name": "Тест тауар",
        "category": "Сынақ",
        "unit_price_kzt": 12000,
        "stock_quantity": 5,
        "low_stock_threshold": 1,
    })
    assert product.status_code == 201, product.text
    product = product.json()
    events = owner.get("/api/events?limit=1").json()["items"]
    incident = owner.post("/api/inventory/incidents", json={
        "product_id": product["id"],
        "source_event_id": events[0]["id"],
        "quantity": 1,
        "reason_code": "exit_without_payment",
        "location": "Шығаберіс",
        "details": "Төлемсіз шығу камера оқиғасымен бірге тіркелді.",
    })
    assert incident.status_code == 201, incident.text
    incident = incident.json()
    assert incident["status"] == "reported"

    investigating = owner.post(f"/api/inventory/incidents/{incident['id']}/transition", json={
        "to": "investigating", "version": incident["version"],
    })
    assert investigating.status_code == 200, investigating.text
    investigating = investigating.json()
    confirmed = owner.post(f"/api/inventory/incidents/{incident['id']}/transition", json={
        "to": "confirmed",
        "note": "Камера мен касса чегі тексерілді.",
        "version": investigating["version"],
    })
    assert confirmed.status_code == 200, confirmed.text
    confirmed = confirmed.json()
    assert confirmed["confirmed_at"] is not None
    assert confirmed["investigating_at"] is not None
    assert confirmed["response_seconds"] is not None
    assert confirmed["response_seconds"] >= 0
    stock = owner.get("/api/inventory/products").json()["items"]
    assert next(item for item in stock if item["id"] == product["id"])["stock_quantity"] == 4

    returned = owner.post(f"/api/inventory/incidents/{incident['id']}/transition", json={
        "to": "returned",
        "note": "Тауар сол ауысымда қабылдау орнына қайтарылды.",
        "version": confirmed["version"],
    })
    assert returned.status_code == 200, returned.text
    returned = returned.json()
    assert returned["returned_at"] is not None
    stock = owner.get("/api/inventory/products").json()["items"]
    assert next(item for item in stock if item["id"] == product["id"])["stock_quantity"] == 5

    history = owner.get(f"/api/inventory/incidents/{incident['id']}/history").json()["items"]
    assert [row["action"] for row in history] == ["reported", "investigating", "confirmed", "returned"]
    assert owner.post(f"/api/inventory/incidents/{incident['id']}/transition", json={
        "to": "closed", "note": "Қайтару актісі тексерілді.", "version": returned["version"],
    }).status_code == 200


def test_product_sku_uniqueness_update_and_zero_adjustment(owner):
    first = owner.post("/api/inventory/products", json={
        "sku": "TEST-INVENTORY-UNIQUE-1",
        "barcode": "1234567890128",
        "name": "Бірінші сынақ тауары",
        "unit_price_kzt": 1000,
        "stock_quantity": 2,
    })
    second = owner.post("/api/inventory/products", json={
        "sku": "TEST-INVENTORY-UNIQUE-2",
        "barcode": "1234567890135",
        "name": "Екінші сынақ тауары",
        "unit_price_kzt": 2000,
        "stock_quantity": 3,
    })
    assert first.status_code == 201, first.text
    assert second.status_code == 201, second.text
    first_product = first.json()
    second_product = second.json()

    duplicate = owner.post("/api/inventory/products", json={
        "sku": first_product["sku"],
        "name": "Қайталанған кодты тауар",
    })
    assert duplicate.status_code == 409
    assert duplicate.json()["detail"] == "product_sku_taken"

    duplicate_barcode = owner.post("/api/inventory/products", json={
        "sku": "TEST-INVENTORY-UNIQUE-3",
        "barcode": first_product["barcode"],
        "name": "Қайталанған штрихкод",
    })
    assert duplicate_barcode.status_code == 409
    assert duplicate_barcode.json()["detail"] == "product_barcode_taken"

    invalid_barcode = owner.post("/api/inventory/products", json={
        "sku": "TEST-INVENTORY-INVALID-1",
        "barcode": "12A",
        "name": "Қате штрихкод",
    })
    assert invalid_barcode.status_code == 422

    zero_adjustment = owner.post(
        f"/api/inventory/products/{first_product['id']}/adjust",
        json={"delta": 0, "reason": "Түзетуді тексеру"},
    )
    assert zero_adjustment.status_code == 422
    assert zero_adjustment.json()["detail"] == "stock_adjustment_required"

    updated = owner.put(f"/api/inventory/products/{first_product['id']}", json={
        "sku": "TEST-INVENTORY-UPDATED-1",
        "barcode": "1234567890142",
        "name": "Өңделген сынақ тауары",
        "category": "Сынақ",
        "unit_price_kzt": 1500,
        "low_stock_threshold": 1,
    })
    assert updated.status_code == 200, updated.text
    assert updated.json()["name"] == "Өңделген сынақ тауары"
    assert updated.json()["barcode"] == "1234567890142"
    assert updated.json()["unit_price_minor"] == 150000
    assert updated.json()["stock_quantity"] == 2

    duplicate_update = owner.put(f"/api/inventory/products/{first_product['id']}", json={
        "sku": second_product["sku"],
        "barcode": "1234567890142",
        "name": "Өңделген сынақ тауары",
        "category": "Сынақ",
        "unit_price_kzt": 1500,
        "low_stock_threshold": 1,
    })
    assert duplicate_update.status_code == 409
    assert duplicate_update.json()["detail"] == "product_sku_taken"

    duplicate_barcode_update = owner.put(f"/api/inventory/products/{first_product['id']}", json={
        "sku": "TEST-INVENTORY-UPDATED-1",
        "barcode": second_product["barcode"],
        "name": "Өңделген сынақ тауары",
        "category": "Сынақ",
        "unit_price_kzt": 1500,
        "low_stock_threshold": 1,
    })
    assert duplicate_barcode_update.status_code == 409
    assert duplicate_barcode_update.json()["detail"] == "product_barcode_taken"


def test_loss_confirmation_cannot_reduce_stock_below_zero(owner):
    product = owner.post("/api/inventory/products", json={
        "sku": "TEST-LOSS-STOCK-LIMIT",
        "name": "Қалдық шегі сынағы",
        "stock_quantity": 1,
    })
    assert product.status_code == 201, product.text
    product = product.json()
    incident = owner.post("/api/inventory/incidents", json={
        "product_id": product["id"],
        "quantity": 2,
        "reason_code": "inventory_discrepancy",
        "details": "Тіркелген шығын қойма қалдығынан көп.",
    })
    assert incident.status_code == 201, incident.text
    incident = incident.json()

    confirmed = owner.post(f"/api/inventory/incidents/{incident['id']}/transition", json={
        "to": "confirmed",
        "note": "Қалдық шегінен асу қорғанысын тексеру.",
        "version": incident["version"],
    })
    assert confirmed.status_code == 409
    assert confirmed.json()["detail"]["code"] == "stock_below_zero"

    refreshed_incident = owner.get("/api/inventory/incidents").json()["items"]
    assert next(row for row in refreshed_incident if row["id"] == incident["id"])["status"] == "reported"
    refreshed_product = owner.get("/api/inventory/products").json()["items"]
    assert next(row for row in refreshed_product if row["id"] == product["id"])["stock_quantity"] == 1


def test_cashier_can_report_but_cannot_confirm_loss(cashier):
    product = cashier.get("/api/inventory/products").json()["items"][0]
    incident = cashier.post("/api/inventory/incidents", json={
        "product_id": product["id"],
        "quantity": 1,
        "reason_code": "inventory_discrepancy",
        "details": "Түгендеу кезінде бір тауар жетіспегені байқалды.",
    })
    assert incident.status_code == 201, incident.text
    result = cashier.post(f"/api/inventory/incidents/{incident.json()['id']}/transition", json={
        "to": "confirmed", "note": "Растауға рұқсат жоқ.",
    })
    assert result.status_code == 403
