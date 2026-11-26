"""SmartEye API: админ + клиент порталы + LAB 10 репликация панелі."""
from __future__ import annotations

import asyncio
import hmac
import logging
import os
import secrets
import socket
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from .config import settings
from .db import IS_POSTGRES, write_engine, write_session, health_info
from .models import Base
from .routers import (audit, auth, cameras, cases, dashboard, events, inventory,
                      items, lab, media, meta, users, marketplace, project)
from .project_seed import ensure_project_profile, ensure_public_admin
from .seed import (ensure_demo_inventory, restore_local_demo_accounts, seed_if_empty,
                   seed_marketplace)
from .services import escalate_pending, refresh_demo_heartbeats, simulate_event

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("smarteye")

def find_sql(name: str) -> Path | None:
    """SQL файлды бірнеше ықтимал жерден іздейміз (local dev, Docker)."""
    here = Path(__file__).resolve()
    candidates = [
        Path(os.environ.get("SQL_DIR", "")) / name if os.environ.get("SQL_DIR") else None,
        here.parent.parent.parent / "db" / name,   # repo root/db
        here.parent.parent / "db" / name,          # backend/db
        Path("/app/db") / name,                    # docker
    ]
    for c in candidates:
        if c and c.exists():
            return c
    return None


def apply_sql_files() -> None:
    if not IS_POSTGRES:
        return
    from sqlalchemy import text
    files = ["extras.sql"]
    if settings.ENABLE_RLS:
        files.append("rls.sql")
    for name in files:
        p = find_sql(name)
        if not p:
            log.warning("SQL файл табылмады: %s", name)
            continue
        sql = p.read_text(encoding="utf-8")
        try:
            with write_engine.begin() as conn:
                conn.execute(text(sql))
            log.info("Қолданылды: %s", p)
        except Exception as exc:  # noqa: BLE001
            log.warning("%s қолданылмады: %s", p.name, str(exc)[:200])


async def sweeper() -> None:
    """Эскалация — persistent, сервер рестартынан аман (§9)."""
    while True:
        try:
            if settings.SEED_DEMO:
                refresh_demo_heartbeats()
            with write_session() as db:
                n = escalate_pending(db)
            if n:
                log.info("эскалация: %s оқиға", n)
        except Exception as exc:  # noqa: BLE001
            log.warning("sweeper қатесі: %s", str(exc)[:200])
        await asyncio.sleep(5)


async def demo_generator() -> None:
    while True:
        await asyncio.sleep(50)
        try:
            with write_session() as db:
                from sqlalchemy import select
                from .models import Store
                st = db.execute(select(Store).order_by(Store.id)).scalars().first()
                if st:
                    simulate_event(db, st)
        except Exception as exc:  # noqa: BLE001
            log.warning("generator қатесі: %s", str(exc)[:200])


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(write_engine)
    apply_sql_files()
    ensure_project_profile()
    if settings.SEED_DEMO:
        try:
            res = seed_if_empty()
            if res.get("seeded"):
                log.info("Демо-деректер: %s", res)
            market_res = seed_marketplace()
            if any(market_res.values()):
                log.info("SmartEye marketplace seed: %s", market_res)
            inventory_res = ensure_demo_inventory()
            if any(inventory_res.values()):
                log.info("Демо тауарлар мен қызметкерлер: %s", inventory_res)
            restored_accounts = restore_local_demo_accounts()
            if restored_accounts:
                log.info("Local Lab 12 demo role accounts ready: %s", restored_accounts)
        except Exception as exc:  # noqa: BLE001
            log.exception("seed қатесі: %s", exc)
    if settings.PUBLIC_TUNNEL_ENABLED:
        ensure_public_admin()
    tasks = []
    if settings.START_SWEEPER:
        tasks.append(asyncio.create_task(sweeper()))
        if settings.AUTO_GENERATE_EVENTS:
            tasks.append(asyncio.create_task(demo_generator()))
    log.info("SmartEye дайын · postgres=%s · rls=%s", IS_POSTGRES, settings.ENABLE_RLS)
    yield
    for t in tasks:
        t.cancel()


app = FastAPI(title="SmartEye API", version="1.0.0", lifespan=lifespan,
              docs_url="/api/docs", openapi_url="/api/openapi.json")

if settings.CORS_ORIGINS:
    app.add_middleware(CORSMiddleware, allow_origins=settings.CORS_ORIGINS,
                       allow_credentials=True, allow_methods=["*"], allow_headers=["*"])


@app.middleware("http")
async def security_headers(request: Request, call_next):
    if request.url.path.startswith("/api/") and request.method.upper() not in {"GET", "HEAD", "OPTIONS"}:
        csrf_cookie = request.cookies.get("se_csrf", "")
        csrf_header = request.headers.get("x-csrf-token", "")
        if not csrf_cookie or not csrf_header or not hmac.compare_digest(csrf_cookie, csrf_header):
            return JSONResponse({"detail": "csrf_invalid"}, status_code=403)
    response = await call_next(request)
    if (request.url.path.startswith("/api/") and request.method.upper() in {"GET", "HEAD", "OPTIONS"}
            and not request.cookies.get("se_csrf")):
        response.set_cookie("se_csrf", secrets.token_urlsafe(32), httponly=False,
                            secure=request.url.scheme == "https", samesite="lax", path="/")
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
    response.headers.setdefault(
        "Permissions-Policy", "camera=(), microphone=(), geolocation=(), interest-cohort=()")
    if request.url.path.startswith(("/app", "/find", "/lab", "/dashboard")):
        # үшінші жақ скрипт жоқ (§6)
        response.headers.setdefault(
            "Content-Security-Policy",
            "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; "
            "script-src 'self'; connect-src 'self'; font-src 'self'; frame-ancestors 'self'")
    return response


@app.get("/api/health")
def health(request: Request):
    h = health_info()
    p = h["primary"]
    s = h["standby"]
    healthy = bool(p.get("ok")) and bool(s.get("ok"))
    return JSONResponse({
        "status": "ok" if healthy else "degraded",
        "instance": request.headers.get("x-web-instance") or os.getenv("HOSTNAME", socket.gethostname()),
        "primary_recovery": bool(p.get("recovery", False)),
        "standby_recovery": bool(s.get("recovery", False)),
        "ok": healthy,
        "postgres": IS_POSTGRES,
        "version": "1.0.0",
    }, status_code=200 if healthy else 503)


@app.get("/health")
def health_alias(request: Request):
    return health(request)


for r in (auth.router, meta.router, dashboard.router, events.router, cameras.router,
          items.router, inventory.router, cases.staff, cases.public, lab.router, audit.router,
          users.router, media.router, marketplace.router, project.router):
    app.include_router(r)


from .fsm import TransitionError  # noqa: E402


@app.exception_handler(TransitionError)
async def transition_error(request: Request, exc: TransitionError):  # noqa: ANN001
    """Рұқсат етілмеген ауысу — 500 емес, нақты 409."""
    return JSONResponse({"detail": {"code": "invalid_transition",
                                    "message": str(exc), "from": exc.src, "to": exc.dst}},
                        status_code=409)


@app.exception_handler(Exception)
async def unhandled(request: Request, exc: Exception):  # noqa: ANN001
    log.exception("Unhandled: %s", exc)
    return JSONResponse({"detail": "internal_error"}, status_code=500)


# ---------------- frontend (vite build) ----------------
DIST = Path(settings.FRONTEND_DIST)
if (DIST / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")


@app.get("/{full_path:path}", include_in_schema=False)
def spa(full_path: str):
    if full_path.startswith("api/"):
        return JSONResponse({"detail": "not_found"}, status_code=404)
    first = full_path.split("/")[0] if full_path else ""
    if first in ("app", "find", "lab"):
        entry = DIST / first / "index.html"
        if entry.exists():
            return FileResponse(entry)
    candidate = (DIST / full_path).resolve() if full_path else None
    if candidate and candidate.is_file() and str(candidate).startswith(str(DIST.resolve())):
        return FileResponse(candidate)
    index = DIST / "index.html"
    if index.exists():
        return FileResponse(index)
    return JSONResponse({"detail": "frontend_not_built", "hint": "cd frontend && npm install && npm run build"},
                        status_code=200)
