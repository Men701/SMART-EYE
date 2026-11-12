"""Медиа: blur — серверде (§1 №6). Түпнұсқа файл мүлдем берілмейді."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from sqlalchemy.orm import Session

from ..config import settings
from ..db import get_write
from ..deps import current_user
from ..models import Event, FoundItem, User
from ..serializers import is_demo_event
from ..security import verify_token
from ..utils import utcnow

router = APIRouter(prefix="/api/media", tags=["media"])

NO_STORE = {"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"}


def _scene_svg(seed: int, reveal: bool) -> str:
    """Синтетикалық кадр (демо). Нақты дүкен бейнесі емес."""
    blur = 2.5 if reveal else 22
    hue = (seed * 37) % 40
    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540">
<defs>
  <filter id="b" x="-20%" y="-20%" width="140%" height="140%">
    <feGaussianBlur stdDeviation="{blur}"/>
  </filter>
  <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="hsl({hue},12%,20%)"/><stop offset="1" stop-color="hsl({hue},10%,10%)"/>
  </linearGradient>
  <linearGradient id="glass" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#9fb6c9" stop-opacity=".35"/><stop offset="1" stop-color="#5b6f85" stop-opacity=".15"/>
  </linearGradient>
</defs>
<rect width="960" height="540" fill="url(#floor)"/>
<g filter="url(#b)">
  <rect x="40" y="70" width="240" height="330" rx="10" fill="#2b3442"/>
  <rect x="60" y="95" width="200" height="18" fill="#3d4a5c"/>
  <rect x="60" y="150" width="200" height="18" fill="#3d4a5c"/>
  <rect x="60" y="205" width="200" height="18" fill="#3d4a5c"/>
  <rect x="600" y="60" width="320" height="220" rx="12" fill="url(#glass)"/>
  <rect x="620" y="340" width="260" height="120" rx="14" fill="#1f2937"/>
  <rect x="380" y="120" width="120" height="300" rx="60" fill="#4b5869"/>
  <circle cx="440" cy="100" r="46" fill="#5a6a7e"/>
  <rect x="300" y="330" width="220" height="26" rx="10" fill="#374151"/>
  <rect x="700" y="150" width="70" height="130" rx="8" fill="#3f4d60"/>
</g>
<rect x="0" y="0" width="960" height="540" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="8"/>
<g font-family="ui-monospace,monospace" fill="#e5e7eb" opacity=".85">
  <rect x="16" y="16" width="330" height="34" rx="8" fill="#0b0e13" opacity=".65"/>
  <text x="28" y="39" font-size="17">CAM {seed % 5 + 1} · {'RAW (unblurred)' if reveal else 'BLUR (server-rendered)'}</text>
  <rect x="16" y="490" width="270" height="34" rx="8" fill="#0b0e13" opacity=".65"/>
  <text x="28" y="513" font-size="15" fill="#9ca3af">smarteye · synthetic demo frame</text>
</g>
</svg>"""


def _demo_scene_svg() -> str:
    """Нақты камера кадры жоқ екенін анық көрсететін синтетикалық көрініс."""
    return """<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540">
<rect width="960" height="540" fill="#111820"/><path d="M40 420H920M100 320H860" stroke="#293642" stroke-dasharray="8 12"/>
<rect x="340" y="300" width="250" height="100" rx="18" fill="#1b2c34" stroke="#2dd4bf"/>
<rect x="430" y="325" width="58" height="38" rx="8" fill="#263b45" stroke="#81e6d1"/>
<circle cx="210" cy="305" r="22" fill="#738493"/><path d="M178 355q32-34 64 0v55h-64z" fill="#526574"/>
<rect x="24" y="24" width="450" height="48" rx="12" fill="#0b1118" stroke="#2dd4bf"/>
<text x="44" y="55" fill="#9bf1df" font-family="sans-serif" font-size="22" font-weight="700">ДЕМО · СИНТЕТИКАЛЫҚ СЦЕНАРИЙ</text>
<text x="44" y="490" fill="#d1d9df" font-family="sans-serif" font-size="20">Нақты камера бейнесі, бет немесе POS дерегі жоқ</text></svg>"""


def _item_svg(seed: int) -> str:
    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" viewBox="0 0 640 480">
<defs><filter id="b"><feGaussianBlur stdDeviation="14"/></filter></defs>
<rect width="640" height="480" fill="#131820"/>
<g filter="url(#b)">
  <rect x="170" y="140" width="300" height="220" rx="34" fill="#3a4658"/>
  <rect x="205" y="170" width="230" height="150" rx="18" fill="#22303f"/>
  <circle cx="320" cy="245" r="42" fill="#4b5c72"/>
  <rect x="60" y="380" width="520" height="14" rx="7" fill="#2a3543"/>
</g>
<text x="24" y="450" font-family="ui-monospace,monospace" font-size="16" fill="#8b95a5">item photo · blurred by server</text>
</svg>"""


def _svg_response(svg: str, *, reveal: bool = False) -> Response:
    headers = dict(NO_STORE)
    if reveal:
        headers["Referrer-Policy"] = "no-referrer"
    return Response(svg, media_type="image/svg+xml", headers=headers)


@router.get("/thumb/{event_id}")
def thumb(event_id: int, db: Session = Depends(get_write), user: User = Depends(current_user)):
    e = db.get(Event, event_id)
    if not e:
        raise HTTPException(404, "not_found")
    if e.type == "sweethearting" and user.role not in ("owner", "manager"):
        raise HTTPException(404, "not_found")
    if is_demo_event(e, db):
        return _svg_response(_demo_scene_svg())
    return _svg_response(_scene_svg(e.id, reveal=False))


@router.get("/reveal/{event_id}")
def reveal(event_id: int, t: str = Query(...), db: Session = Depends(get_write),
           user: User = Depends(current_user)):
    body = verify_token(t)
    if not body or body.get("kind") != "unblur" or int(body.get("event_id", 0)) != event_id:
        raise HTTPException(403, "token_invalid_or_expired")
    if user.role not in ("owner", "manager"):
        raise HTTPException(403, "forbidden_role")
    event = db.get(Event, event_id)
    if event and is_demo_event(event, db):
        raise HTTPException(409, "demo_media_unavailable")
    return _svg_response(_scene_svg(event_id, reveal=True), reveal=True)


@router.get("/original/{event_id}")
def original(event_id: int):
    """Түпнұсқа шифрланған, UI-ға ешқашан берілмейді (§1 №6)."""
    raise HTTPException(403, {
        "code": "original_encrypted",
        "message": "Түпнұсқа файл шифрланған, тек unblur рұқсатымен серверде ашылады.",
    })


@router.get("/item/{item_id}")
def item_photo(item_id: int, db: Session = Depends(get_write), user: User = Depends(current_user)):
    it = db.get(FoundItem, item_id)
    if not it or not it.photo_blur_key:
        raise HTTPException(404, "not_found")
    return _svg_response(_item_svg(item_id))
