"""Демо-деректер. Өндірісте SEED_DEMO=0."""
from __future__ import annotations

import json
import random
import uuid
from datetime import timedelta

from sqlalchemy import func, select

from .audit import append
from .config import settings
from .db import write_session
from .models import (
    AuditLog,
    Camera,
    Case,
    CaseMatch,
    Event,
    FoundItem,
    InventoryLedger,
    LossIncident,
    LossIncidentAction,
    Membership,
    Office,
    Org,
    Product,
    Store,
    StoreSeq,
    User,
    utcnow,
)
from .crypto import seal
from .security import hash_password
from .services import ingest_event
from .utils import mask_phone, normalize_phone, phone_hash, utcnow as _now

ITEMS = [
    # (title, category, slot, status, source, secret, note, photo)
    ("Samsung Galaxy A52 (қара қапта)", "phone", "A-03", "stored", "Касса 2",
     {"lock_screen": "мысық суреті", "case": "қара силикон", "imei_tail": "4417"}, "Экранда сызат бар", True),
    ("Тері әмиян (қоңыр)", "wallet", "B-11", "stored", "Нан сөресі",
     {"inside": "2 банк картасы + 3 000 ₸", "brand": "көрінбейді"}, "Ішінде чек бар", True),
    ("Балалар сөмкесі (көк, көбелек)", "bag", "B-04", "stored", "Кіреберіс",
     {"inside": "су құтысы, дәптер", "zipper": "жұлдызша ілгек"}, "", True),
    ("Кілт шоғы (4 кілт + брелок)", "keys", "A-01", "stored", "Касса 1",
     {"brelok": "футбол добы", "keys": "4"}, "", False),
    ("Көзілдірік (күннен қорғайтын)", "glasses", "A-02", "stored", "Сөре 3",
     {"case": "қатты қап", "frame": "қара"}, "", True),
    ("Қара қолшатыр (автомат)", "umbrella", "C-02", "stored", "Кіреберіс",
     {"handle": "ағаш", "color": "қара"}, "", False),
    ("Банк картасы (Kaspi)", "documents", "S-01", "stored", "Касса 1",
     {"holder": "Ж. А.", "tail": "4471"}, "Бөлек протокол: карта шығарушыға хабарлау", False),
    ("Балалар күртешесі (қызыл)", "clothes", "C-05", "reserved", "Сөре 3",
     {"size": "116", "label": "Mimo"}, "Клиент өтінімі бойынша резервте", True),
]

EVENT_PLAN = [
    # (type, confidence, pos_match, minutes_ago, status, amount_kzt, late)
    ("payment_not_confirmed", "high", "no_receipt", 12, "new", 4200, False),
    ("payment_not_confirmed", "medium", "receipt_mismatch", 37, "new", 1890, False),
    ("shelf_concealment", "low", "no_receipt", 68, "false_alarm", 0, False),
    ("exit_without_payment", "high", "no_receipt", 96, "confirmed", 12400, False),
    ("sweethearting", "medium", "receipt_mismatch", 140, "new", 3600, False),
    ("shelf_concealment", "medium", "no_receipt", 185, "confirmed", 2750, False),
    ("payment_not_confirmed", "high", "no_receipt", 240, "resolved", 980, False),
    ("after_hours_motion", "high", "no_receipt", 300, "false_alarm", 0, True),
]

DEMO_STAFF_LABELS = {
    "owner@smarteye.kz": "Самат Нұрланұлы",
    "manager@smarteye.kz": "Мөлдір Әлиева",
    "cashier@smarteye.kz": "Аружан Серікқызы",
    "guard@smarteye.kz": "Ерлан Бекұлы",
}

DEMO_PRODUCTS = [
    ("SM-1001", "Samsung Galaxy A56", "Электроника", 219_990, 12, 3),
    ("SM-1002", "Құлаққап · сымсыз", "Электроника", 34_990, 24, 5),
    ("SM-1003", "Ақылды сағат", "Электроника", 59_990, 8, 2),
    ("SM-1004", "Қуаттағыш · USB-C", "Аксессуар", 8_990, 36, 8),
    ("SM-1005", "Сымсыз тінтуір", "Аксессуар", 12_490, 17, 4),
    ("SM-1006", "Кофе дәні · 1 кг", "Азық-түлік", 8_500, 31, 8),
    ("SM-1007", "Иіссу · 50 мл", "Косметика", 28_000, 6, 2),
    ("SM-1008", "Балалар ойыншығы", "Ойыншық", 14_500, 19, 4),
    ("SM-1009", "Күннен қорғайтын көзілдірік", "Аксессуар", 19_990, 7, 2),
    ("SM-1010", "Су құтысы · 750 мл", "Тұрмысқа қажет", 5_990, 42, 10),
    ("FD-2001", "Сүт · 2.5% · 1 л", "Сүт өнімдері", 520, 48, 12),
    ("FD-2002", "Нан · бидай наны", "Нан-тоқаш", 280, 35, 10),
    ("FD-2003", "Жұмыртқа · 10 дана", "Жұмыртқа", 780, 26, 8),
    ("FD-2004", "Сары май · 180 г", "Сүт өнімдері", 1_250, 18, 5),
    ("FD-2005", "Қатты ірімшік · 400 г", "Сүт өнімдері", 2_450, 14, 4),
    ("FD-2006", "Йогурт · құлпынай · 280 г", "Сүт өнімдері", 390, 32, 8),
    ("FD-2007", "Айран · 1 л", "Сүт өнімдері", 650, 22, 6),
    ("FD-2008", "Күріш · 1 кг", "Жарма", 890, 20, 6),
    ("FD-2009", "Қарақұмық · 1 кг", "Жарма", 760, 19, 5),
    ("FD-2010", "Ұн · 2 кг", "Ұн және қант", 820, 24, 6),
    ("FD-2011", "Қант · 1 кг", "Ұн және қант", 620, 30, 8),
    ("FD-2012", "Тұз · 1 кг", "Ұн және қант", 180, 28, 8),
    ("FD-2013", "Күнбағыс майы · 1 л", "Азық-түлік", 990, 21, 6),
    ("FD-2014", "Макарон · спагетти · 500 г", "Жарма", 430, 27, 7),
    ("FD-2015", "Сұлы үлпегі · 500 г", "Жарма", 560, 16, 5),
    ("FD-2016", "Қара шай · 100 пакет", "Шай және кофе", 1_350, 13, 4),
    ("FD-2017", "Ауыз су · 1.5 л", "Сусындар", 250, 42, 12),
    ("FD-2018", "Алма шырыны · 1 л", "Сусындар", 690, 18, 5),
    ("FD-2019", "Газдалған сусын · 1 л", "Сусындар", 590, 25, 7),
    ("FD-2020", "Алма · 1 кг", "Жеміс-көкөніс", 850, 34, 10),
    ("FD-2021", "Банан · 1 кг", "Жеміс-көкөніс", 1_100, 25, 8),
    ("FD-2022", "Картоп · 1 кг", "Жеміс-көкөніс", 320, 40, 12),
    ("FD-2023", "Тауық еті · 1 кг", "Ет өнімдері", 1_850, 12, 4),
    ("FD-2024", "Пісірілген шұжық · 400 г", "Ет өнімдері", 1_450, 11, 3),
    ("FD-2025", "Консервіленген жүгері · 340 г", "Консервілер", 570, 17, 5),
    ("FD-2026", "Сүтті шоколад · 90 г", "Тәттілер", 480, 29, 8),
    ("FD-2027", "Картоп чипсы · 150 г", "Тәттілер", 720, 20, 6),
    ("HM-3001", "Кір жуғыш ұнтақ · 1 кг", "Тұрмыстық химия", 1_650, 9, 3),
    ("HM-3002", "Дәретхана қағазы · 4 дана", "Үйге қажет", 780, 15, 4),
    ("HM-3003", "Сусабын · 400 мл", "Жеке күтім", 1_290, 12, 4),
]


def _demo_barcode(sequence: int) -> str:
    """Демоға арналған EAN-13 форматы; 20 префиксі дүкенішілік кодтарға арналған."""
    body = f"20{sequence:010d}"
    checksum = (10 - sum(
        int(digit) * (1 if index % 2 == 0 else 3)
        for index, digit in enumerate(body)
    ) % 10) % 10
    return f"{body}{checksum}"


def seed_if_empty() -> dict:
    with write_session() as db:
        if db.execute(select(Store.id).limit(1)).first():
            return {"seeded": False}
        org = Org(name="SmartEye Demo LLP")
        db.add(org)
        db.flush()

        astana = Store(org_id=org.id, slug="astana-1", name="SmartEye Демо · Астана",
                       address="Астана, Мәңгілік Ел даңғылы 55/1", tz="Asia/Almaty",
                       phone="+7 700 000 00 00", brand_color="#0F766E",
                       open_hour=9, close_hour=22, retention_days=30)
        almaty = Store(org_id=org.id, slug="almaty-1", name="SmartEye Демо · Алматы",
                       address="Алматы, Абай даңғылы 150", tz="Asia/Almaty",
                       phone="+7 700 000 00 01", open_hour=10, close_hour=23, retention_days=30)
        db.add_all([astana, almaty])
        db.flush()
        db.add_all([StoreSeq(store_id=astana.id, last_seq=0), StoreSeq(store_id=almaty.id, last_seq=0)])

        users = {
            "owner": User(org_id=org.id, store_id=astana.id, email="owner@smarteye.kz",
                          full_name=DEMO_STAFF_LABELS["owner@smarteye.kz"], role="owner",
                          password_hash=hash_password("Owner123!")),
            "manager": User(org_id=org.id, store_id=astana.id, email="manager@smarteye.kz",
                            full_name=DEMO_STAFF_LABELS["manager@smarteye.kz"], role="manager",
                            password_hash=hash_password("Manager123!")),
            "cashier": User(org_id=org.id, store_id=astana.id, email="cashier@smarteye.kz",
                            full_name=DEMO_STAFF_LABELS["cashier@smarteye.kz"], role="cashier",
                            password_hash=hash_password("Cashier123!")),
            "guard": User(org_id=org.id, store_id=astana.id, email="guard@smarteye.kz",
                          full_name=DEMO_STAFF_LABELS["guard@smarteye.kz"], role="guard",
                          password_hash=hash_password("Guard123!")),
        }
        db.add_all(users.values())
        db.flush()
        for u in users.values():
            db.add(Membership(user_id=u.id, store_id=astana.id, role=u.role))

        cams = [
            Camera(store_id=astana.id, name="Касса 1", zone="Касса аймағы", last_heartbeat_at=utcnow()),
            Camera(store_id=astana.id, name="Касса 2", zone="Касса аймағы", last_heartbeat_at=utcnow()),
            Camera(store_id=astana.id, name="Сөре 3", zone="Зал", last_heartbeat_at=utcnow()),
            Camera(store_id=astana.id, name="Кіреберіс", zone="Кіреберіс", last_heartbeat_at=utcnow()),
            Camera(store_id=astana.id, name="Қойма", zone="Қойма", last_heartbeat_at=utcnow()),
        ]
        db.add_all(cams)
        db.flush()

        now = utcnow()
        items = []
        for idx, (title, cat, slot, status, source, secret, note, photo) in enumerate(ITEMS):
            contact = normalize_phone(f"+7 700 000 {idx + 10:02d} {idx + 20:02d}")
            it = FoundItem(
                store_id=astana.id, title=title, category=cat,
                risk_tier="forbidden" if cat == "documents" else "normal",
                slot=slot, status=status,
                secret_attrs_enc=seal(json.dumps(secret, ensure_ascii=False)),
                secret_hint=", ".join(f"{k}: {v}" for k, v in list(secret.items())[:2]),
                contact_masked=mask_phone(contact) if contact else "—",
                contact_hash=phone_hash(contact) if contact else "",
                found_at=now - timedelta(hours=3 + idx * 7),
                hold_until=now + timedelta(days=30 - idx * 2),
                photo_blur_key="blur/demo" if photo else None,
                photo_orig_enc="enc:demo" if photo else None,
                notes=note, public_visible=False,
            )
            items.append(it)
            db.add(it)
        db.flush()

        events = []
        for i, (etype, conf, pos, mins, status, amount, late) in enumerate(EVENT_PLAN):
            cam = cams[i % len(cams)]
            occurred = now - timedelta(minutes=mins)
            ev, _ = ingest_event(db, astana, event_id=str(uuid.uuid4()), type_=etype,
                                 camera=cam, zone=cam.zone, confidence=conf,
                                 occurred_at=occurred - (timedelta(hours=2) if late else timedelta()),
                                 pos_match=pos)
            ev.amount_minor = amount * 100
            # ingest «кешіккен» деп есептемес үшін серверге келген уақытты түзетеміз
            ev.late_flag = bool(late)
            ev.received_at = (occurred - timedelta(hours=2)) if late else occurred + timedelta(seconds=4)
            if status != "new":
                ev.ack_at = now - timedelta(minutes=mins - 2)
                ev.ack_by = users["manager"].id if i % 2 == 0 else users["owner"].id
            if status == "false_alarm":
                ev.false_alarm_reason = ["paid_other_register", "staff_action", "camera_glitch"][i % 3]
            if status == "resolved":
                ev.resolved_at = now - timedelta(minutes=mins - 20)
                ev.resolved_by = users["owner"].id
                ev.resolution_note = "POS-пен салыстырылды, чек табылды."
            ev.status = status
            events.append(ev)
        db.flush()

        # клиент істері
        from .security import sha256_hex
        c1 = Case(store_id=astana.id, code="K7M4Q2XR", token_hash=sha256_hex("demo-token-in-review"),
                  category="bag", day=(now - timedelta(days=1)).strftime("%Y-%m-%d"),
                  window_from="14:00", window_to="16:00",
                  description="Баланың көк сөмкесі, көбелек ілгекті.",
                  phone_hash=phone_hash("+77001112233"), phone_enc=seal("+77001112233"),
                  channel="whatsapp", status="in_review", verified_at=now - timedelta(days=1))
        c2 = Case(store_id=astana.id, code="M9PT4KQ2", token_hash=sha256_hex("demo-token-approved"),
                  category="clothes", day=(now - timedelta(days=1)).strftime("%Y-%m-%d"),
                  window_from="17:00", window_to="18:00",
                  description="Қызыл балалар күртешесі, 116 өлшем.",
                  phone_hash=phone_hash("+77002223344"), phone_enc=seal("+77002223344"),
                  channel="whatsapp", status="approved", verified_at=now - timedelta(days=1),
                  decided_at=now - timedelta(hours=20), decided_by=users["manager"].id)
        db.add_all([c1, c2])
        db.flush()
        db.add(CaseMatch(case_id=c2.id, item_id=items[7].id, status="approved", score=100))
        db.add(CaseMatch(case_id=c1.id, item_id=items[2].id, status="proposed", score=60))

        append(db, action="seed.demo", entity="org", entity_id=org.id, actor_label="system",
               store_id=astana.id, payload={"stores": 2, "items": len(items), "events": len(events)},
               flush=False)
        db.flush()
        return {"seeded": True, "store": astana.slug, "items": len(items), "events": len(events)}


def restore_local_demo_accounts() -> int:
    """Keep the four role-picker accounts usable in local Lab 12 only."""
    if not settings.SEED_DEMO or settings.PUBLIC_TUNNEL_ENABLED:
        return 0

    accounts = (
        ("owner", "owner@smarteye.kz", "Owner123!"),
        ("manager", "manager@smarteye.kz", "Manager123!"),
        ("cashier", "cashier@smarteye.kz", "Cashier123!"),
        ("guard", "guard@smarteye.kz", "Guard123!"),
    )
    with write_session() as db:
        store = db.execute(select(Store).order_by(Store.id)).scalars().first()
        if not store:
            return 0

        for role, email, password in accounts:
            user = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
            if not user:
                user = User(
                    org_id=store.org_id, store_id=store.id, email=email,
                    full_name=DEMO_STAFF_LABELS[email], role=role,
                    password_hash=hash_password(password), is_active=True,
                )
                db.add(user)
                db.flush()
            else:
                user.org_id = store.org_id
                user.store_id = store.id
                user.role = role
                user.password_hash = hash_password(password)
                user.is_active = True

            membership = db.execute(select(Membership).where(
                Membership.user_id == user.id, Membership.store_id == store.id,
            )).scalar_one_or_none()
            if membership:
                membership.role = role
            else:
                db.add(Membership(user_id=user.id, store_id=store.id, role=role))
    return len(accounts)


def ensure_demo_inventory() -> dict:
    """Демо дүкенге ғана мысал тауарлар қосады және есімдерді бейтараптайды."""
    seeded_products = 0
    seeded_incidents = 0
    renamed_staff = 0
    with write_session() as db:
        stores = db.execute(
            select(Store).where(Store.name.like("SmartEye Демо%"))
        ).scalars().all()
        for store in stores:
            for email, label in DEMO_STAFF_LABELS.items():
                user = db.execute(
                    select(User).where(User.store_id == store.id, User.email == email)
                ).scalars().first()
                if user and user.full_name != label:
                    user.full_name = label
                    renamed_staff += 1

            products = db.execute(
                select(Product).where(Product.store_id == store.id).order_by(Product.id)
            ).scalars().all()
            products_by_sku = {product.sku: product for product in products if product.sku}
            new_products = []
            for sequence, (sku, name, category, price_kzt, stock, threshold) in enumerate(DEMO_PRODUCTS, start=1):
                product = products_by_sku.get(sku)
                if product:
                    if product.is_demo and not product.barcode:
                        product.barcode = _demo_barcode(sequence)
                    continue
                product = Product(
                    store_id=store.id,
                    sku=sku,
                    barcode=_demo_barcode(sequence),
                    name=name,
                    category=category,
                    unit_price_minor=price_kzt * 100,
                    stock_quantity=stock,
                    low_stock_threshold=threshold,
                    is_demo=True,
                )
                db.add(product)
                new_products.append(product)
            if new_products:
                db.flush()
                seeded_products += len(new_products)
                for product in new_products:
                    db.add(InventoryLedger(
                        store_id=store.id,
                        product_id=product.id,
                        action="opening_balance",
                        quantity_delta=product.stock_quantity,
                        reason="Демо дүкеннің бастапқы қалдығы",
                    ))
                products.extend(new_products)

            incident_count = db.execute(
                select(func.count(LossIncident.id)).where(LossIncident.store_id == store.id)
            ).scalar() or 0
            if incident_count or store.slug != "astana-1" or len(products) < 3:
                continue

            now = utcnow()
            staff = db.execute(
                select(User).where(User.store_id == store.id, User.role.in_(("owner", "manager")))
                .order_by(User.id)
            ).scalars().first()
            source_event = db.execute(
                select(Event).where(
                    Event.store_id == store.id,
                    Event.status == "new",
                    Event.type.in_(("exit_without_payment", "shelf_concealment", "payment_not_confirmed")),
                ).order_by(Event.occurred_at.desc())
            ).scalars().first()

            samples = [
                {
                    "product": products[0],
                    "status": "reported",
                    "reason": "exit_without_payment",
                    "days": 0,
                    "note": "Кассада төлем табылмады; күзетші камера оқиғасын тексеруге жолдады.",
                    "event": source_event,
                },
                {
                    "product": products[1],
                    "status": "confirmed",
                    "reason": "payment_mismatch",
                    "days": 3,
                    "note": "Камера мен касса чегі салыстырылды; бір тауар төлемге кірмегені расталды.",
                    "event": None,
                },
                {
                    "product": products[2],
                    "status": "returned",
                    "reason": "shelf_concealment",
                    "days": 6,
                    "note": "Тауар сол ауысымда дүкенге қайтарылып, қалдық қайта есептелді.",
                    "event": None,
                },
            ]
            for sample in samples:
                occurred = now - timedelta(days=sample["days"], minutes=18)
                status = sample["status"]
                incident = LossIncident(
                    store_id=store.id,
                    product_id=sample["product"].id,
                    source_event_id=sample["event"].id if sample["event"] else None,
                    reported_by_id=staff.id if staff else None,
                    quantity=1,
                    unit_price_minor=sample["product"].unit_price_minor,
                    reason_code=sample["reason"],
                    location="Сөре аймағы",
                    details=sample["note"],
                    resolution_note=sample["note"] if status != "reported" else "",
                    status=status,
                    occurred_at=occurred,
                    detected_at=occurred + timedelta(minutes=2),
                    confirmed_at=occurred + timedelta(minutes=5) if status in ("confirmed", "returned") else None,
                    returned_at=occurred + timedelta(minutes=35) if status == "returned" else None,
                    is_demo=True,
                )
                db.add(incident)
                db.flush()
                action = "reported" if status == "reported" else status
                db.add(LossIncidentAction(
                    incident_id=incident.id,
                    actor_id=staff.id if staff else None,
                    action=action,
                    note=sample["note"],
                    created_at=incident.detected_at,
                ))
                if status in ("confirmed", "returned"):
                    if status == "confirmed":
                        sample["product"].stock_quantity -= 1
                    db.add(InventoryLedger(
                        store_id=store.id,
                        product_id=sample["product"].id,
                        incident_id=incident.id,
                        actor_id=staff.id if staff else None,
                        action="confirmed_loss",
                        quantity_delta=-1,
                        reason=f"Демо шығыны · оқиға #{incident.id}",
                        created_at=incident.confirmed_at,
                    ))
                    if status == "returned":
                        db.add(InventoryLedger(
                            store_id=store.id,
                            product_id=sample["product"].id,
                            incident_id=incident.id,
                            actor_id=staff.id if staff else None,
                            action="returned_goods",
                            quantity_delta=1,
                            reason=f"Демо қайтарымы · оқиға #{incident.id}",
                            created_at=incident.returned_at,
                        ))
                seeded_incidents += 1
        return {
            "renamed_staff": renamed_staff,
            "products": seeded_products,
            "incidents": seeded_incidents,
        }


def seed_marketplace() -> dict:
    """Seed SmartEye's actual service plans and public consultation offices once."""
    plans = [
        {
            "slug": "smart-eye-pilot",
            "name": "SmartEye Pilot",
            "category": "Бастапқы жоспар",
            "summary": "Бір дүкендегі қауіпсіздік сценарийін шағын пилотпен тексеріңіз.",
            "description": (
                "Pilot бір дүкендегі камера оқиғаларын ортақ бақылау тақтасына жинап, "
                "операторға тексеруді қажет ететін жағдайларды көрсетеді. Команда ескертуге "
                "жауап беріп, оқиғаның мәртебесін және шешім себебін сақтай алады.\n\n"
                "Іске қосу кезінде қолданыстағы камералар мен желі бірге тексеріледі. "
                "Пилоттың мақсаты — дүкеннің нақты үдерісіне сай ережелерді анықтау; камера "
                "немесе POS жүйесіне автоматты қосылу бөлек келісіліп, тексеріледі."
            ),
            "price_kzt": 0,
            "image_url": "/catalog/pilot.svg",
            "features": ["1 дүкенге арналған пилот", "Оқиғалар тақтасы", "Қызметкерлердің жауап тарихы", "30 күндік сынақ"],
            "target_audience": "Камера талдауын бір нүктеде сынап көргісі келетін шағын дүкендер.",
            "contact_method": "Кеңес алу үшін contacts бетіндегі кеңсеге қоңырау шалыңыз.",
        },
        {
            "slug": "smart-eye-store",
            "name": "SmartEye Store",
            "category": "Дүкен жоспары",
            "summary": "Камера ескертулерін, тексерулерді және тауар шығынын бір жұмыс кеңістігінде басқарыңыз.",
            "description": (
                "Store жоспары күнделікті бақылауды бір панельге біріктіреді: камерадан түскен "
                "ескертулер кезекке түседі, қызметкерлер оларды растайды немесе жалған дабыл деп "
                "белгілейді, ал менеджер қорытындысын қарайды. Қойма есебі күмәнді оқиғамен "
                "байланысып, тауар санының өзгерісі журналда сақталады.\n\n"
                "Жоспар дүкеннің қолданыстағы жұмыс тәртібіне бейімделеді. Қызметкерлерге рөл "
                "бойынша рұқсат беріледі, әрекеттер аудит журналында жазылады, ал дерекқордың "
                "оқу көшірмесі каталог пен есептерді жүктемеден бөлек ұстауға көмектеседі."
            ),
            "price_kzt": 39000,
            "image_url": "/catalog/store.svg",
            "features": ["Бірнеше камераны бақылау", "Оқиғаларды жіктеу және шешу", "Тауар қоры және шығындар журналы", "Рөлдер мен әрекеттер аудиті"],
            "target_audience": "Қауіпсіздік оқиғаларын жауапты қызметкермен бірге өңдейтін бөлшек сауда дүкендері.",
            "contact_method": "Кеңес сұрауын сауалнамада қалдырыңыз немесе кеңсеге хабарласыңыз.",
        },
        {
            "slug": "smart-eye-chain",
            "name": "SmartEye Chain",
            "category": "Желі жоспары",
            "summary": "Бірнеше дүкеннің бақылауын, рөлдерін және нәтижелерін ортақ жүйеге біріктіріңіз.",
            "description": (
                "Chain бірнеше сауда нүктесіндегі бақылау үдерісін ортақ басқаруға арналған. "
                "Әр дүкеннің камералары, кезекшілері және оқиға тарихы жеке көрінеді, ал "
                "басшылық нүктелер арасындағы жұмыс барысын бір панельден салыстыра алады.\n\n"
                "Орнату алдында дүкендер саны, камера инфрақұрылымы, желіге қойылатын талаптар "
                "және POS интеграциясы талқыланады. Баға мен іске қосу кестесі осы талаптарға "
                "сай жеке ұсыныста көрсетіледі; кеңес беру барысында деректерді сақтау мерзімі "
                "мен пайдаланушы рөлдері де келісіледі."
            ),
            "price_kzt": None,
            "image_url": "/catalog/chain.svg",
            "features": ["Көп дүкенді басқару", "Дүкен және желі деңгейіндегі есептер", "Рөлдер мен аудит", "Жеке интеграция жоспары"],
            "target_audience": "Бірнеше дүкені бар желілер мен орталықтандырылған қауіпсіздік топтары.",
            "contact_method": "Жеке ұсыныс алу үшін кеңсеге қоңырау шалыңыз немесе email жазыңыз.",
        },
    ]
    offices = [
        {"name": "SmartEye кеңес беру кеңсесі · Астана", "address": "Астана, Мәңгілік Ел даңғылы, 55/1 (шамамен)",
         "latitude": 51.0905, "longitude": 71.4180, "phone": "+7 700 000 00 00", "email": "astana@smarteye.kz"},
        {"name": "SmartEye кеңес беру кеңсесі · Алматы", "address": "Алматы, Абай даңғылы, 150 (шамамен)",
         "latitude": 43.2389, "longitude": 76.8897, "phone": "+7 700 000 00 01", "email": "almaty@smarteye.kz"},
    ]
    added_products = 0
    added_offices = 0
    with write_session() as db:
        store = db.execute(select(Store).where(Store.slug == "astana-1")).scalars().first()
        if not store:
            store = db.execute(select(Store).order_by(Store.id)).scalars().first()
        if not store:
            return {"products": 0, "offices": 0, "skipped": "no_store"}
        existing_slugs = set(db.execute(select(Product.slug).where(Product.is_catalog.is_(True))).scalars())
        for plan in plans:
            if plan["slug"] in existing_slugs:
                continue
            db.add(Product(
                store_id=store.id, sku=None, name=plan["name"], category=plan["category"],
                unit_price_minor=0, stock_quantity=0, low_stock_threshold=0, active=True,
                is_demo=True, is_catalog=True, summary=plan["summary"], description=plan["description"],
                price_kzt=plan["price_kzt"], image_url=plan["image_url"], features=plan["features"],
                target_audience=plan["target_audience"], contact_method=plan["contact_method"], slug=plan["slug"],
            ))
            added_products += 1
        existing_offices = set(db.execute(select(Office.name)).scalars())
        for office in offices:
            if office["name"] in existing_offices:
                continue
            db.add(Office(**office, is_active=True))
            added_offices += 1
    return {"products": added_products, "offices": added_offices}
