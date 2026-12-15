"""Produce inventory & quality/spoilage assessment endpoints with RBAC and ownership checks."""

import json
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.database.connection import get_db
from app.intelligence.decision_engine import generate_orchestrated_decision
from app.intelligence.quality_engine import evaluate_spoilage_risk
from app.models.entities import Farmer, ProduceInventory, QualityAssessment, User
from app.schemas.schemas import (
    InventoryCreate,
    InventoryOut,
    QualityAssessmentOut,
    QualityEvaluateRequest,
)
from app.services.activity_service import log_activity
from app.utils.auth_utils import get_current_user, require_roles

inventory_router = APIRouter(prefix="/api/inventory", tags=["Produce Inventory"])
quality_router = APIRouter(prefix="/api/quality", tags=["Quality & Spoilage"])


def _to_inv_out(inv: ProduceInventory) -> InventoryOut:
    return InventoryOut(
        id=inv.id,
        lot_code=inv.lot_code,
        farmer_id=inv.farmer_id,
        farmer_name=inv.farmer.name if inv.farmer else None,
        crop_name=inv.crop_name,
        crop_type=inv.crop_type,
        available_qty_kg=inv.available_qty_kg,
        harvest_date=inv.harvest_date,
        location=inv.location,
        quality_grade=inv.quality_grade,
        expected_price_per_kg=inv.expected_price_per_kg,
        storage_temp_c=inv.storage_temp_c,
        humidity_pct=inv.humidity_pct,
        transport_delay_hours=inv.transport_delay_hours,
        storage_condition=inv.storage_condition,
        status=inv.status,
        is_demo_record=inv.is_demo_record,
        created_at=inv.created_at,
    )


@inventory_router.get("", response_model=List[InventoryOut])
def list_inventory(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(ProduceInventory)
    if current_user.role == "farmer":
        q = q.filter(ProduceInventory.farmer_id == current_user.farmer_id)
    elif current_user.role == "buyer":
        q = q.filter(ProduceInventory.status.in_(["available", "matched", "in_storage"]))
    items = q.order_by(ProduceInventory.created_at.desc()).all()
    return [_to_inv_out(i) for i in items]


@inventory_router.post("", response_model=InventoryOut, status_code=status.HTTP_201_CREATED)
def create_inventory(
    payload: InventoryCreate,
    current_user: User = Depends(require_roles("admin", "farmer")),
    db: Session = Depends(get_db),
):
    if current_user.role == "farmer" and payload.farmer_id != current_user.farmer_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Farmers can only register produce lots for their own account.",
        )
    farmer = db.query(Farmer).filter(Farmer.id == payload.farmer_id).first()
    if not farmer:
        raise HTTPException(status_code=404, detail="Farmer not found.")

    count = db.query(ProduceInventory).count() + 101
    lot_code = f"LOT-{payload.crop_name[:3].upper()}-{count}"
    while db.query(ProduceInventory).filter(ProduceInventory.lot_code == lot_code).first():
        count += 1
        lot_code = f"LOT-{payload.crop_name[:3].upper()}-{count}"

    inv = ProduceInventory(lot_code=lot_code, **payload.model_dump())
    db.add(inv)
    db.commit()
    db.refresh(inv)

    risk = evaluate_spoilage_risk(
        crop_name=inv.crop_name,
        harvest_date=inv.harvest_date,
        quantity_kg=inv.available_qty_kg,
        storage_temp_c=inv.storage_temp_c,
        humidity_pct=inv.humidity_pct,
        transport_delay_hours=inv.transport_delay_hours,
        quality_condition="Good" if "A" in inv.quality_grade else "Moderate",
        storage_condition=inv.storage_condition,
    )
    qa = QualityAssessment(
        inventory_id=inv.id,
        crop_name=inv.crop_name,
        harvest_date=inv.harvest_date,
        quantity_kg=inv.available_qty_kg,
        storage_temp_c=inv.storage_temp_c,
        humidity_pct=inv.humidity_pct,
        transport_delay_hours=inv.transport_delay_hours,
        quality_condition="Good" if "A" in inv.quality_grade else "Moderate",
        storage_condition=inv.storage_condition,
        risk_score=risk["risk_score"],
        risk_category=risk["risk_category"],
        handling_priority=risk["handling_priority"],
        factors_json=json.dumps(risk["factors"]),
        suggested_action=risk["suggested_action"],
        model_layer_note=risk["model_layer_note"],
    )
    db.add(qa)
    db.commit()

    generate_orchestrated_decision(db, inv, module_source="Inventory Registration")

    log_activity(
        db,
        actor=farmer.name,
        module="Inventory",
        action="Produce Lot Registered",
        details=f"Lot {inv.lot_code}: {inv.available_qty_kg:.0f} kg {inv.crop_name} at {inv.location} ({risk['risk_category']} spoilage risk).",
        severity="warning" if risk["risk_category"] == "High" else "success",
    )
    return _to_inv_out(inv)


@inventory_router.delete("/{inventory_id}")
def delete_inventory(
    inventory_id: int,
    current_user: User = Depends(require_roles("admin", "farmer")),
    db: Session = Depends(get_db),
):
    inv = db.query(ProduceInventory).filter(ProduceInventory.id == inventory_id).first()
    if not inv:
        raise HTTPException(status_code=404, detail="Inventory lot not found.")
    if current_user.role == "farmer" and inv.farmer_id != current_user.farmer_id:
        raise HTTPException(status_code=403, detail="You can only delete your own produce lots.")
    db.delete(inv)
    db.commit()
    return {"message": "Inventory lot removed."}


@quality_router.get("/assessments", response_model=List[QualityAssessmentOut])
def list_quality_assessments(
    current_user: User = Depends(require_roles("admin", "farmer")),
    db: Session = Depends(get_db),
):
    q = db.query(QualityAssessment)
    if current_user.role == "farmer":
        own_inv_ids = [
            i.id
            for i in db.query(ProduceInventory.id)
            .filter(ProduceInventory.farmer_id == current_user.farmer_id)
            .all()
        ]
        if not own_inv_ids:
            return []
        q = q.filter(QualityAssessment.inventory_id.in_(own_inv_ids))
    rows = q.order_by(QualityAssessment.created_at.desc()).limit(30).all()
    out = []
    for r in rows:
        try:
            factors = json.loads(r.factors_json)
        except Exception:
            factors = []
        out.append(
            QualityAssessmentOut(
                id=r.id,
                inventory_id=r.inventory_id,
                crop_name=r.crop_name,
                harvest_date=r.harvest_date,
                quantity_kg=r.quantity_kg,
                storage_temp_c=r.storage_temp_c,
                humidity_pct=r.humidity_pct,
                transport_delay_hours=r.transport_delay_hours,
                quality_condition=r.quality_condition,
                storage_condition=r.storage_condition,
                risk_score=r.risk_score,
                risk_category=r.risk_category,
                handling_priority=r.handling_priority,
                factors=factors,
                suggested_action=r.suggested_action,
                model_layer_note=r.model_layer_note,
                created_at=r.created_at,
            )
        )
    return out


@quality_router.post("/evaluate")
def evaluate_quality(
    payload: QualityEvaluateRequest,
    current_user: User = Depends(require_roles("admin", "farmer")),
    db: Session = Depends(get_db),
):
    inv_id = payload.inventory_id
    if current_user.role == "farmer" and inv_id is not None:
        inv = db.query(ProduceInventory).filter(ProduceInventory.id == inv_id).first()
        if not inv or inv.farmer_id != current_user.farmer_id:
            raise HTTPException(status_code=403, detail="You can only assess your own produce lots.")

    risk = evaluate_spoilage_risk(
        crop_name=payload.crop_name,
        harvest_date=payload.harvest_date,
        quantity_kg=payload.quantity_kg,
        storage_temp_c=payload.storage_temp_c,
        humidity_pct=payload.humidity_pct,
        transport_delay_hours=payload.transport_delay_hours,
        quality_condition=payload.quality_condition,
        storage_condition=payload.storage_condition,
    )

    saved_id = None
    if payload.save_record:
        # Link farmer standalone check to their latest lot if not explicitly specified so it stays visible to them
        if current_user.role == "farmer" and inv_id is None:
            latest_lot = (
                db.query(ProduceInventory)
                .filter(ProduceInventory.farmer_id == current_user.farmer_id)
                .order_by(ProduceInventory.id.desc())
                .first()
            )
            inv_id = latest_lot.id if latest_lot else None

        qa = QualityAssessment(
            inventory_id=inv_id,
            crop_name=payload.crop_name,
            harvest_date=payload.harvest_date,
            quantity_kg=payload.quantity_kg,
            storage_temp_c=payload.storage_temp_c,
            humidity_pct=payload.humidity_pct,
            transport_delay_hours=payload.transport_delay_hours,
            quality_condition=payload.quality_condition,
            storage_condition=payload.storage_condition,
            risk_score=risk["risk_score"],
            risk_category=risk["risk_category"],
            handling_priority=risk["handling_priority"],
            factors_json=json.dumps(risk["factors"]),
            suggested_action=risk["suggested_action"],
            model_layer_note=risk["model_layer_note"],
        )
        db.add(qa)
        db.commit()
        db.refresh(qa)
        saved_id = qa.id

        log_activity(
            db,
            actor=current_user.full_name,
            module="Quality & Spoilage",
            action=f"{risk['risk_category']} Risk Assessed",
            details=f"{payload.crop_name} ({payload.quantity_kg:.0f} kg): score {risk['risk_score']}/100 at {payload.storage_temp_c}°C, {payload.humidity_pct}% RH.",
            severity="critical" if risk["risk_category"] == "High" else "info",
        )

    return {"id": saved_id, **risk}
