from __future__ import annotations

from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..audit import append
from ..db import get_read, get_write
from ..deps import current_user, require, store_scope
from ..models import Camera, Store, User
from ..serializers import camera_dto
from ..services import camera_health
from ..utils import utcnow

router = APIRouter(prefix="/api/cameras", tags=["cameras"])


def _camera_for_store(camera_id: int, db: Session, user: User) -> Camera:
    store = store_scope(user, db)
    camera = db.execute(select(Camera).where(
        Camera.id == camera_id, Camera.store_id == store.id
    )).scalar_one_or_none()
    if camera is None:
        raise HTTPException(404, "camera_not_found")
    return camera


@router.get("")
def list_cameras(db: Session = Depends(get_read), user: User = Depends(current_user)):
    store = store_scope(user, db)
    health = camera_health(db, store)
    cams = db.execute(select(Camera).where(Camera.store_id == store.id).order_by(Camera.id)).scalars().all()
    return {"health": health, "items": [camera_dto(c) for c in cams]}


@router.post("/{camera_id}/heartbeat")
def heartbeat(camera_id: int, db: Session = Depends(get_write), user: User = Depends(current_user)):
    cam = _camera_for_store(camera_id, db, user)
    cam.last_heartbeat_at = utcnow()
    db.flush()
    store = db.get(Store, cam.store_id)
    return {"ok": True, "health": camera_health(db, store)}


@router.post("/heartbeat-all")
def heartbeat_all(db: Session = Depends(get_write), user: User = Depends(require("owner", "manager"))):
    store = store_scope(user, db)
    cams = db.execute(select(Camera).where(Camera.store_id == store.id)).scalars().all()
    now = utcnow()
    for c in cams:
        c.last_heartbeat_at = now
    db.flush()
    append(db, action="camera.heartbeat_all", entity="store", entity_id=store.id, actor=user,
           store_id=store.id, flush=False)
    return {"ok": True, "health": camera_health(db, store)}


@router.post("/{camera_id}/simulate-offline")
def simulate_offline(camera_id: int, db: Session = Depends(get_write),
                     user: User = Depends(require("owner", "manager"))):
    cam = _camera_for_store(camera_id, db, user)
    # бұрын replace(year=-1) еді: 29 ақпанда ValueError шығатын
    cam.last_heartbeat_at = utcnow() - timedelta(days=365)
    db.flush()
    store = db.get(Store, cam.store_id)
    append(db, action="camera.simulate_offline", entity="camera", entity_id=cam.id, actor=user,
           store_id=cam.store_id, flush=False)
    return {"ok": True, "health": camera_health(db, store)}
