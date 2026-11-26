"""Seed a source-linked SmartEye project brief without inventing validation data."""
from __future__ import annotations

from sqlalchemy import select

from .config import settings
from .db import write_session
from .models import (Org, ProjectCompetitor, ProjectProfile, SessionRow, Store,
                     StoreSeq, User)
from .security import hash_password
from .utils import utcnow

STAT_URL = "https://stat.gov.kz/en/industries/businessstatistics/stat-org/publications/519975/"


def ensure_project_profile() -> None:
    with write_session() as db:
        if db.get(ProjectProfile, 1):
            return
        profile = ProjectProfile(
            id=1,
            project_name="SmartEye",
            slogan="Дүкендердегі жоғалған заттар мен қауіпсіздік оқиғаларын бір басқару жүйесінде тіркеу.",
            problem_solution=(
                "Дүкен қызметкерлері жоғалған зат туралы хабарды, табылған затты және камерадан байқалған "
                "оқиғаны әртүрлі арнада жүргізгенде, тексеру тарихы үзіліп, клиентке қайтару қиындайды. "
                "SmartEye осы жұмыс ағынын бір панельге жинайды: қызметкер оқиғаны тіркейді, жауапты адам "
                "тексереді, зат қоймаға алынады және клиент өтінімімен салыстырылады. Қазіргі нұсқа — "
                "оқиғаларды басқару MVP; тірі камералық AI анықтауы автоматты өнім ретінде әлі расталмаған."
            ),
            target_audience=(
                "Бастапқы сегмент гипотезасы: Қазақстандағы шағын және орта азық-түлік дүкендерінің "
                "иелері мен ауысым әкімшілері (шамамен 25–55 жас — тек зерттеуге арналған жас аралығы, "
                "сауалнама нәтижесі емес), сондай-ақ зал қызметкерлері. Бірінші пилотты бір дүкенде "
                "қолмен оқиға тіркеу және клиент өтінімін өңдеу процесінен бастау ұсынылады."
            ),
            market_trend=(
                "ҚР Ұлттық статистика бюросының 2026-07-01 кестесінде көтерме және бөлшек сауда, "
                "автокөлік пен мотоцикл жөндеу санатында 718 146 белсенді ШОБ субъектісі көрсетілген; "
                "2025-07-01-де 739 854 болған. Бұл санаттағы белсенді субъект саны азайған, оны сұраныс "
                "өсімі деп түсіндіруге болмайды. Санат көтерме сауда мен жөндеуді де қамтиды, сондықтан "
                "718 146 — жеке дүкендердің дәл саны емес, SmartEye үшін тек жоғарғы шек-прокси. "
                "Сатып алу сұранысы кемінде бес сұхбат және пилот арқылы бөлек тексерілуі керек."
            ),
            market_sources=(
                "2026-07-01 · ҚР Ұлттық статистика бюросы · қызмет түрлері бойынша ШОБ: көтерме және "
                "бөлшек сауда, автокөлік пен мотоцикл жөндеу санатында 718 146 белсенді субъект; " + STAT_URL +
                "\n2025-07-01 салыстыруы: 739 854 белсенді субъект. 2026-11-26 күні қаралды. Бұл кең "
                "секторлық сан; жеке сауда нүктелерін, камерасы бар дүкендерді немесе сатып алуға дайын "
                "клиенттерді санамайды."
            ),
            market_year=2026,
            sizing_source=(
                "ҚР Ұлттық статистика бюросы, 2026-07-01: көтерме және бөлшек сауда, автокөлік пен "
                "мотоцикл жөндеу саласындағы 718 146 белсенді ШОБ субъектісі. " + STAT_URL +
                " Бұл SmartEye-ге толық сәйкес келетін дүкендер саны емес, кең сектордың жоғарғы шек-проксиі."
            ),
            sizing_method=(
                "Алдын ала сценарий, нақты сатылым болжамы емес: бір ұйымға баға гипотезасы 10 000 ₸/ай × 12 = "
                "120 000 ₸/жыл. TAM = 718 146 ұйым × 120 000 ₸ = 86 177 520 000 ₸/жыл. "
                "SAM = TAM × 15% бастапқы қамту жорамалы = 12 926 628 000 ₸/жыл. "
                "SOM = SAM × 1% үш жылдық қолжетімді үлес жорамалы = 129 266 280 ₸/жыл. "
                "718 146 саны көтерме сауда мен жөндеуді де қамтиды; 15%, 1% және баға ресми статистика емес. "
                "Сұхбат, камерасы бар дүкендер саны және нақты төлеуге дайындығы бойынша жорамалдарды тексеріп жаңартыңыз."
            ),
            customers=718146, annual_value_kzt=120000, sam_share_pct=15, som_share_pct=1,
            interview_count=0,
            interview_summary="Сұхбат әлі өткізілген жоқ: 0/5. Бұл өріске нақты сұхбат санын, күнін және анонимдендірілген жинақ қорытындысын ғана енгізіңіз; сұхбатты ойдан қоспаңыз.",
            mvp_decision="build",
            mvp_reasoning=(
                "Алдын ала шешім: BUILD — тек бақыланатын, бір дүкендік жұмыс үдерісі пилоты ретінде. "
                "Негіздеме: қазіргі MVP оқиға, табылған зат, клиент өтінімі, рөл және аудит ағындарын "
                "бір жүйеде сынауға мүмкіндік береді. Бұл сұхбатпен немесе камера дәлдігімен расталған нәтиже емес. "
                "Өндірістік AI-ға өтуді шешпей тұрып кемінде 5 сұхбат, 3 пилотқа қызығушылық растауы және "
                "қолмен белгіленген сынақ клиптеріндегі detection сапасын өлшеу қажет."
            ),
            next_metric=(
                "Келесі 2 апталық тексеру: 5/5 сұхбат; кемінде 3 дүкен пилотқа келісуге дайын ба; "
                "оқиғаны тіркеу мен қайтару процесінің медианалық уақыты; қызметкер растаған false alert үлесі. "
                "Мақсат мәндерді пилот басталғанда алдын ала бекітіп, нақты нәтижені бөлек белгілеңіз."
            ),
        )
        db.add(profile)
        db.flush()
        competitors = [
            ProjectCompetitor(
                project_id=1, position=1, name="Verkada",
                features="Бұлттық физикалық қауіпсіздік платформасы, камералар, бейне сақтау және AI талдауы; негізгі бағыты — жалпы бейнебақылау жүйесі.",
                price="Ресми тізімде CD22 ішкі камерасы $799 USD MSRP деп көрсетілген; жабдық бағасына қосымша лицензия қажет. Қазақстандағы түпкі бағаны сатушыдан нақтылау керек.",
                access="Демо/quote және өндіруші арнасы; Қазақстандағы жеткізілім мен қолдау нақты баға ұсынысымен тексерілуі керек.",
                strengths="Кең құрылғы каталогы, cloud management, analytics; бағасының бір бөлігі жария.",
                weaknesses="Құрылғыға байланған шешім және лицензия талабы; SmartEye-дің нақты жоғалған затты қайтару ағынын ауыстырады деп есептелмейді.",
                source_url="https://www.verkada.com/pricing/", checked_at="2026-11-26",
            ),
            ProjectCompetitor(
                project_id=1, position=2, name="Eagle Eye Cloud VMS",
                features="Бұлттық бейне басқару, камера талдауы және оқиғаны іздеу; бірнеше нысан мен ірі ұйымдарға арналған нұсқалары бар.",
                price="Standard деңгейі негізгі VMS жазылымына кіреді; Professional және Enterprise бағасын сатушыдан сұрату керек.",
                access="Бұлттық қызмет және серіктес арнасы арқылы ұсынылады; Қазақстандағы сатылым мен қолдауды жеткізушіден растау қажет.",
                strengths="Көп камера мен бірнеше нысанды орталықтан басқару, бейнеден оқиғаны іздеу мүмкіндігі.",
                weaknesses="Оқиға, табылған зат, клиенттің іздеу өтінімі мен handover workflow-ы бөлек интеграцияны қажет етуі мүмкін.",
                source_url="https://www.een.com/product/vms-video-management-system/editions/", checked_at="2026-11-26",
            ),
            ProjectCompetitor(
                project_id=1, position=3, name="ZoneMinder",
                features="Linux жүйесінде орнатылатын ашық кодты бейнебақылау: бейнені қабылдау, жазу, талдау және камераларды бақылау.",
                price="Бағдарламаның лицензиялық төлемі жоқ; сервер, сақтау орны, баптау және қолдау шығыны пайдаланушыға тиесілі.",
                access="Өз серверіне орнату қажет; техникалық маман мен инфрақұрылым керек.",
                strengths="Лицензиялық құны төмен, камераларға өздігінен орналастырып бақылауға болады.",
                weaknesses="Орнату және сүйемелдеу қолданушыға қалады; SmartEye клиенттік жоғалған зат процесі бірге берілмейді.",
                source_url="https://zoneminder.com/", checked_at="2026-11-26",
            ),
        ]
        db.add_all(competitors)


def ensure_public_admin() -> None:
    """Rotate seeded credentials and disable public demo-role accounts for a tunnel."""
    email = settings.ADMIN_EMAIL
    password = settings.ADMIN_PASSWORD
    if not email or len(password) < 24:
        raise RuntimeError("PUBLIC_TUNNEL_ENABLED үшін ADMIN_PASSWORD кемінде 24 таңба болуы керек")
    with write_session() as db:
        store = db.execute(select(Store).order_by(Store.id)).scalars().first()
        if not store:
            org = Org(name="SmartEye")
            db.add(org)
            db.flush()
            store = Store(org_id=org.id, slug="smarteye-demo", name="SmartEye Demo",
                          address="Қазақстан", tz="Asia/Almaty")
            db.add(store)
            db.flush()
            db.add(StoreSeq(store_id=store.id, last_seq=0))
        user = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
        if not user:
            user = User(org_id=store.org_id, store_id=store.id, email=email,
                        full_name="SmartEye жобасының әкімшісі", role="owner",
                        password_hash=hash_password(password), is_active=True)
            db.add(user)
        else:
            user.org_id = store.org_id
            user.store_id = store.id
            user.full_name = user.full_name or "SmartEye жобасының әкімшісі"
            user.role = "owner"
            user.password_hash = hash_password(password)
            user.is_active = True
        db.flush()
        for session in db.execute(select(SessionRow).where(
                SessionRow.user_id == user.id, SessionRow.revoked_at.is_(None))).scalars():
            session.revoked_at = utcnow()
        demo_emails = ["owner@smarteye.kz", "manager@smarteye.kz", "cashier@smarteye.kz", "guard@smarteye.kz"]
        for demo_user in db.execute(select(User).where(User.email.in_(demo_emails))).scalars():
            if demo_user.id == user.id:
                continue
            demo_user.is_active = False
            for session in db.execute(select(SessionRow).where(SessionRow.user_id == demo_user.id,
                                                               SessionRow.revoked_at.is_(None))).scalars():
                session.revoked_at = utcnow()
