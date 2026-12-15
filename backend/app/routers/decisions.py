"""AI Decision Center, Disruption Simulation, Demo Scenario, and Role-Scoped Dashboard routers."""

import json
from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database.connection import ACTIVE_DB_BACKEND, get_db
from app.intelligence.decision_engine import (
    generate_orchestrated_decision,
    simulate_buyer_cancellation,
)
from app.intelligence.logistics_engine import simulate_vehicle_disruption
from app.models.entities import (
    AIRecommendation,
    ActivityLog,
    DeliveryAssignment,
    DisruptionEvent,
    ProduceInventory,
    User,
)
from app.schemas.schemas import (
    AIRecommendationOut,
    ActivityLogOut,
    DecisionApprovalRequest,
    DisruptionSimulationRequest,
)
from app.services.activity_service import log_activity
from app.services.dashboard_service import get_dashboard_analytics
from app.services.demo_service import (
    reset_and_run_tomato_demo,
    run_demo_buyer_cancellation,
    run_demo_vehicle_unavailability,
)
from app.utils.auth_utils import get_current_user, require_roles

decisions_router = APIRouter(prefix="/api/decisions", tags=["AI Decision Center"])
disruptions_router = APIRouter(prefix="/api/disruptions", tags=["Disruption Simulation"])
demo_router = APIRouter(prefix="/api/demo", tags=["End-to-End Demo Scenario"])
dashboard_router = APIRouter(prefix="/api/dashboard", tags=["Dashboard Analytics"])


def _to_rec_out(r: AIRecommendation) -> AIRecommendationOut:
    try:
        supp = json.loads(r.supporting_data_json)
    except Exception:
        supp = {}
    return AIRecommendationOut(
        id=r.id,
        recommendation_code=r.recommendation_code,
        inventory_id=r.inventory_id,
        module_source=r.module_source,
        situation_summary=r.situation_summary,
        detected_issue=r.detected_issue,
        supporting_data=supp,
        recommended_action=r.recommended_action,
        expected_benefit=r.expected_benefit,
        priority=r.priority,
        confidence_note=r.confidence_note,
        reasoning=r.reasoning,
        approval_status=r.approval_status,
        approved_by=r.approved_by,
        is_demo_record=r.is_demo_record,
        created_at=r.created_at,
    )


@decisions_router.get("", response_model=List[AIRecommendationOut])
def list_recommendations(
    _admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    rows = db.query(AIRecommendation).order_by(AIRecommendation.created_at.desc()).all()
    return [_to_rec_out(r) for r in rows]


@decisions_router.post("/orchestrate/{inventory_id}", response_model=AIRecommendationOut)
def orchestrate_for_lot(
    inventory_id: int,
    _admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    inv = db.query(ProduceInventory).filter(ProduceInventory.id == inventory_id).first()
    if not inv:
        raise HTTPException(status_code=404, detail="Produce inventory lot not found.")
    rec = generate_orchestrated_decision(db, inventory=inv)
    return _to_rec_out(rec)


@decisions_router.post("/{recommendation_id}/approve", response_model=AIRecommendationOut)
def approve_or_reject_decision(
    recommendation_id: int,
    payload: DecisionApprovalRequest,
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    rec = db.query(AIRecommendation).filter(AIRecommendation.id == recommendation_id).first()
    if not rec:
        raise HTTPException(status_code=404, detail="Recommendation not found.")
    rec.approval_status = payload.status
    rec.approved_by = payload.approved_by or admin.full_name
    db.commit()
    db.refresh(rec)

    log_activity(
        db,
        actor=rec.approved_by,
        module="Decision Center",
        action=f"Decision {payload.status.title()}",
        details=f"{rec.recommendation_code} was {payload.status} by {rec.approved_by}.",
        severity="success" if payload.status == "approved" else "warning",
    )
    return _to_rec_out(rec)


@disruptions_router.get("/events")
def list_disruption_events(
    _admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    rows = db.query(DisruptionEvent).order_by(DisruptionEvent.created_at.desc()).all()
    return [
        {
            "id": e.id,
            "event_code": e.event_code,
            "event_type": e.event_type,
            "entity_type": e.entity_type,
            "entity_id": e.entity_id,
            "description": e.description,
            "impact_summary": e.impact_summary,
            "resolution_summary": e.resolution_summary,
            "status": e.status,
            "created_at": e.created_at.isoformat(),
        }
        for e in rows
    ]


@disruptions_router.post("/simulate")
def simulate_disruption(
    payload: DisruptionSimulationRequest,
    _admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    if payload.disruption_type == "buyer_cancellation":
        inv_id = payload.inventory_id
        if not inv_id:
            lot = db.query(ProduceInventory).filter(ProduceInventory.status.in_(["available", "matched"])).first()
            if not lot:
                raise HTTPException(status_code=404, detail="No active produce inventory lot found.")
            inv_id = lot.id
        res = simulate_buyer_cancellation(
            db,
            inventory_id=inv_id,
            buyer_request_id=payload.target_id,
            reason=payload.reason or "Buyer cancelled order due to cold-room dock congestion",
        )
        if "error" in res:
            raise HTTPException(status_code=400, detail=res["error"])
        return {
            "disruption_type": "buyer_cancellation",
            "previous_buyer": res["previous_buyer"],
            "change_explanation": res["change_explanation"],
            "updated_recommendation": _to_rec_out(res["updated_recommendation"]),
        }

    assignment_id = payload.target_id
    if not assignment_id:
        active_dlv = (
            db.query(DeliveryAssignment)
            .filter(DeliveryAssignment.status.in_(["planned", "in_transit", "reassigned"]))
            .order_by(DeliveryAssignment.id.desc())
            .first()
        )
        if not active_dlv:
            raise HTTPException(status_code=404, detail="No active delivery assignment found to disrupt.")
        assignment_id = active_dlv.id
    res = simulate_vehicle_disruption(
        db,
        assignment_id=assignment_id,
        reason=payload.reason or "Assigned truck reported tyre/cooling breakdown",
    )
    if "error" in res:
        raise HTTPException(status_code=400, detail=res["error"])
    return res


@demo_router.post("/run-tomato-scenario")
def run_tomato_demo(
    _admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return reset_and_run_tomato_demo(db)


@demo_router.post("/simulate-buyer-cancellation")
def trigger_demo_buyer_cancellation(
    _admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    res = run_demo_buyer_cancellation(db)
    if "error" in res:
        raise HTTPException(status_code=400, detail=res["error"])
    return res


@demo_router.post("/simulate-vehicle-unavailability")
def trigger_demo_vehicle_unavailability(
    _admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    res = run_demo_vehicle_unavailability(db)
    if "error" in res:
        raise HTTPException(status_code=400, detail=res["error"])
    return res


@dashboard_router.get("/overview")
def dashboard_overview(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    data = get_dashboard_analytics(db, current_user)
    data["database_backend"] = ACTIVE_DB_BACKEND
    return data


@dashboard_router.get("/activities", response_model=List[ActivityLogOut])
def list_activities(
    limit: int = 50,
    _admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return db.query(ActivityLog).order_by(ActivityLog.created_at.desc()).limit(limit).all()
