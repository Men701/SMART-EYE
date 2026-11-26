"""Екі қозғалтқыш: primary (жазу) және standby (оқу).

`get_write()` — INSERT/UPDATE/DELETE. `get_read()` — SELECT. Егер standby
қолжетімсіз болса, оқу primary-ге түседі (fail-open) және бұл факт
/lab диагностика бетінде көрінеді.
"""
from __future__ import annotations

import logging
from contextlib import contextmanager
from contextvars import ContextVar

from sqlalchemy import create_engine, event, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from .config import settings

log = logging.getLogger("smarteye.db")


class Base(DeclarativeBase):
    pass


def _make_engine(url: str, readonly: bool) -> Engine:
    kwargs: dict = {"pool_pre_ping": True, "future": True}
    if url.startswith("sqlite"):
        kwargs["connect_args"] = {"check_same_thread": False, "timeout": 30}
    else:
        kwargs.update(pool_size=10, max_overflow=20, pool_recycle=1800)
        if readonly:
            # standby-да әдейі read-only транзакциялар
            kwargs["connect_args"] = {"options": "-c default_transaction_read_only=on"}
    return create_engine(url, **kwargs)


write_engine = _make_engine(settings.PRIMARY_DB_URL, readonly=False)
read_engine = _make_engine(settings.STANDBY_DB_URL, readonly=True)

WriteSession = sessionmaker(bind=write_engine, expire_on_commit=False, class_=Session)
ReadSession = sessionmaker(bind=read_engine, expire_on_commit=False, class_=Session)
PrimaryReadSession = sessionmaker(bind=write_engine, expire_on_commit=False, class_=Session)

IS_POSTGRES = write_engine.dialect.name == "postgresql"

# RLS контексті: әр транзакция басында `SET LOCAL app.store_id` (pool-да SET емес!)
current_store_id: ContextVar[int | None] = ContextVar("current_store_id", default=None)


@event.listens_for(Session, "after_begin")
def _apply_rls(session, transaction, connection):  # noqa: ANN001
    if not (IS_POSTGRES and settings.ENABLE_RLS):
        return
    sid = current_store_id.get()
    if sid is not None:
        connection.execute(text(f"SET LOCAL app.store_id = {int(sid)}"))


def set_store_context(db: Session, store_id: int) -> None:
    """Портал (сессиясыз) route-тары үшін қолмен контекст қою."""
    current_store_id.set(store_id)
    if IS_POSTGRES and settings.ENABLE_RLS:
        db.execute(text(f"SET LOCAL app.store_id = {int(store_id)}"))


def get_write():
    db = WriteSession()
    try:
        yield db
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def get_read():
    db = ReadSession()
    try:
        yield db
    finally:
        db.close()


def get_primary_read():
    """Read-after-write routes use primary to avoid standby replication lag."""
    db = PrimaryReadSession()
    try:
        yield db
    finally:
        db.close()


@contextmanager
def write_session() -> Session:
    db = WriteSession()
    try:
        yield db
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


@contextmanager
def read_session() -> Session:
    db = ReadSession()
    try:
        yield db
    finally:
        db.close()


def ping(engine: Engine) -> dict:
    """Қозғалтқыш туралы нақты ақпарат (Lab 10 панелі үшін)."""
    info: dict = {"ok": False, "url": _safe_url(engine.url.render_as_string(hide_password=True))}
    try:
        with engine.connect() as conn:
            if engine.dialect.name == "postgresql":
                row = conn.execute(text(
                    "select inet_server_addr()::text as addr, inet_server_port() as port,"
                    " current_database() as db, pg_is_in_recovery() as recovery,"
                    " pg_postmaster_start_time() as started"
                )).mappings().first()
                info.update(dict(row))
                info["ok"] = True
                info["role"] = "standby (read-only)" if row["recovery"] else "primary"
                info["engine"] = "postgresql"
            else:
                conn.execute(text("select 1"))
                info.update(ok=True, engine="sqlite", role="single-node", recovery=False,
                            db=str(engine.url.database), addr="local-file", port=0)
    except Exception as e:  # noqa: BLE001
        info["error"] = str(e)[:300]
    return info


def replication_lag_seconds() -> float | None:
    """WAL күтіп тұрса, соңғы replay-ден бергі уақытты секундпен қайтарады."""
    if not IS_POSTGRES:
        return None
    try:
        with write_engine.connect() as conn:
            primary_lsn = conn.execute(text("select pg_current_wal_lsn()::text")).scalar()
        if primary_lsn is None:
            return None
        with read_engine.connect() as conn:
            row = conn.execute(text(
                "select pg_is_in_recovery() as recovery, "
                "pg_last_wal_replay_lsn()::text as replay_lsn, "
                "extract(epoch from (now() - pg_last_xact_replay_timestamp())) as replay_age"
            )).mappings().first()
            if row is None or not row["recovery"]:
                return 0.0
            if row["replay_lsn"] is None:
                return None
            pending_wal = conn.execute(text(
                "select pg_wal_lsn_diff(cast(:primary_lsn as pg_lsn), cast(:replay_lsn as pg_lsn))"
            ), {"primary_lsn": primary_lsn, "replay_lsn": row["replay_lsn"]}).scalar()
            if pending_wal is None:
                return None
            if float(pending_wal) <= 0:
                return 0.0
            return float(row["replay_age"]) if row["replay_age"] is not None else None
    except Exception:  # noqa: BLE001
        return None


def _safe_url(url: str) -> str:
    return url


def health_info() -> dict:
    """Қозғалтқыштардың күйі — /health эндпоинті үшін."""
    return {
        "primary": ping(write_engine),
        "standby": ping(read_engine),
    }
