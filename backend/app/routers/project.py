"""Owner-only project passport and evidence-based market sizing."""
from __future__ import annotations

from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..audit import append
from ..db import get_write
from ..deps import require
from ..models import ProjectCompetitor, ProjectProfile, User
from ..schemas import ProjectProfileIn

router = APIRouter(prefix="/api/admin/project", tags=["admin-project"])


def _dto(profile: ProjectProfile, competitors: list[ProjectCompetitor]) -> dict:
    customers = int(profile.customers or 0)
    annual_value = Decimal(str(profile.annual_value_kzt or 0))
    sam_share = Decimal(str(profile.sam_share_pct or 0)) / Decimal(100)
    som_share = Decimal(str(profile.som_share_pct or 0)) / Decimal(100)
    tam = Decimal(customers) * annual_value
    sam = tam * sam_share
    som = sam * som_share
    inputs_ready = customers > 0 and annual_value > 0 and sam_share > 0 and som_share > 0
    missing = []
    if profile.interview_count < 5:
        missing.append("Кемінде 5 нақты пайдаланушы сұхбаты керек.")
    if not inputs_ready:
        missing.append("TAM/SAM/SOM үшін расталған клиент саны, жылдық төлем және қамту үлестері енгізілмеген.")
    return {
        "profile": {
            key: getattr(profile, key) for key in (
                "project_name", "slogan", "problem_solution", "target_audience", "market_trend",
                "market_sources", "market_year", "sizing_source", "sizing_method", "customers",
                "sam_share_pct", "som_share_pct", "interview_count", "interview_summary",
                "mvp_decision", "mvp_reasoning", "next_metric",
            )
        } | {"annual_value_kzt": float(annual_value), "updated_at": profile.updated_at.isoformat() if profile.updated_at else None},
        "competitors": [{
            "id": row.id, "name": row.name, "features": row.features, "price": row.price,
            "access": row.access, "strengths": row.strengths, "weaknesses": row.weaknesses,
            "source_url": row.source_url, "checked_at": row.checked_at,
        } for row in competitors],
        "sizing": {
            "complete": inputs_ready,
            "tam_kzt": float(tam) if inputs_ready else None,
            "sam_kzt": float(sam) if inputs_ready else None,
            "som_kzt": float(som) if inputs_ready else None,
            "formula": "TAM = клиент саны × жылдық төлем; SAM = TAM × қамту үлесі; SOM = SAM × бастапқы нарық үлесі",
        },
        "validation": {
            "interviews_complete": profile.interview_count >= 5,
            "missing": missing,
            "market_numbers_are_customer_supplied": True,
        },
    }


@router.get("")
def get_project_profile(db: Session = Depends(get_write), user: User = Depends(require("owner"))):
    profile = db.get(ProjectProfile, 1)
    if not profile:
        raise HTTPException(503, "project_profile_not_initialized")
    competitors = db.execute(
        select(ProjectCompetitor).where(ProjectCompetitor.project_id == 1).order_by(ProjectCompetitor.position)
    ).scalars().all()
    return _dto(profile, competitors)


@router.put("")
def update_project_profile(payload: ProjectProfileIn, db: Session = Depends(get_write),
                           user: User = Depends(require("owner"))):
    profile = db.get(ProjectProfile, 1)
    if not profile:
        raise HTTPException(503, "project_profile_not_initialized")
    values = payload.model_dump(exclude={"competitors"})
    for key, value in values.items():
        setattr(profile, key, value)
    profile.updated_by = user.id
    db.flush()
    db.query(ProjectCompetitor).filter(ProjectCompetitor.project_id == 1).delete(synchronize_session=False)
    rows = [ProjectCompetitor(project_id=1, position=index, **item.model_dump())
            for index, item in enumerate(payload.competitors, 1)]
    db.add_all(rows)
    append(db, action="project.profile.update", entity="project_profile", entity_id=1, actor=user,
           payload={"competitor_count": len(rows), "market_year": profile.market_year})
    db.flush()
    return _dto(profile, rows)
