"""Farmer management CRUD and ownership-protected farmer profile endpoints."""

from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.database.connection import get_db
from app.models.entities import (
    BuyerMatch,
    Crop,
    DeliveryAssignment,
    Farmer,
    HarvestRecord,
    ProduceInventory,
    User,
)
from app.schemas.schemas import FarmerCreate, FarmerOut, FarmerUpdate
from app.services.activity_service import log_activity
from app.utils.auth_utils import require_roles

router = APIRouter(prefix="/api/farmers", tags=["Farmers"])


def _ensure_farmer_access(farmer_id: int, current_user: User) -> None:
    if current_user.role == "admin":
        return
    if current_user.role == "farmer" and current_user.farmer_id == farmer_id:
        return
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="You do not have permission to access another farmer's records.",
    )


@router.get("", response_model=List[FarmerOut])
def list_farmers(
    search: Optional[str] = Query(None),
    district: Optional[str] = Query(None),
    crop: Optional[str] = Query(None),
    current_user: User = Depends(require_roles("admin", "farmer")),
    db: Session = Depends(get_db),
):
    query = db.query(Farmer)
    if current_user.role == "farmer":
        if not current_user.farmer_id:
            return []
        query = query.filter(Farmer.id == current_user.farmer_id)
    if search:
        like = f"%{search.strip()}%"
        query = query.filter(
            (Farmer.name.ilike(like))
            | (Farmer.farmer_code.ilike(like))
            | (Farmer.village.ilike(like))
            | (Farmer.district.ilike(like))
        )
    if district:
        query = query.filter(Farmer.district.ilike(f"%{district.strip()}%"))
    if crop:
        query = query.filter(Farmer.main_crops.ilike(f"%{crop.strip()}%"))
    return query.order_by(Farmer.id.desc()).all()


@router.get("/me", response_model=FarmerOut)
def get_my_farmer(
    current_user: User = Depends(require_roles("farmer")),
    db: Session = Depends(get_db),
):
    if not current_user.farmer_id:
        raise HTTPException(status_code=404, detail="No farmer profile linked to this account.")
    farmer = db.query(Farmer).filter(Farmer.id == current_user.farmer_id).first()
    if not farmer:
        raise HTTPException(status_code=404, detail="Farmer profile not found.")
    return farmer


@router.post("", response_model=FarmerOut, status_code=status.HTTP_201_CREATED)
def create_farmer(
    payload: FarmerCreate,
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    code = payload.farmer_code
    if not code:
        count = db.query(Farmer).count() + 1001
        code = f"FRM-{count}"
        while db.query(Farmer).filter(Farmer.farmer_code == code).first():
            count += 1
            code = f"FRM-{count}"
    elif db.query(Farmer).filter(Farmer.farmer_code == code).first():
        raise HTTPException(status_code=400, detail="Farmer ID already exists.")

    farmer = Farmer(
        farmer_code=code,
        name=payload.name,
        phone=payload.phone,
        village=payload.village,
        district=payload.district,
        state=payload.state,
        farm_area_acres=payload.farm_area_acres,
        main_crops=payload.main_crops,
    )
    db.add(farmer)
    db.commit()
    db.refresh(farmer)

    log_activity(
        db,
        actor=admin.full_name,
        module="Farmers",
        action="Farmer Registered",
        details=f"Registered {farmer.name} ({farmer.farmer_code}) in {farmer.village}, {farmer.district}.",
        severity="success",
    )
    return farmer


@router.get("/{farmer_id}", response_model=FarmerOut)
def get_farmer(
    farmer_id: int,
    current_user: User = Depends(require_roles("admin", "farmer")),
    db: Session = Depends(get_db),
):
    _ensure_farmer_access(farmer_id, current_user)
    farmer = db.query(Farmer).filter(Farmer.id == farmer_id).first()
    if not farmer:
        raise HTTPException(status_code=404, detail="Farmer not found.")
    return farmer


@router.get("/{farmer_id}/profile")
def get_farmer_profile(
    farmer_id: int,
    current_user: User = Depends(require_roles("admin", "farmer")),
    db: Session = Depends(get_db),
):
    _ensure_farmer_access(farmer_id, current_user)
    farmer = db.query(Farmer).filter(Farmer.id == farmer_id).first()
    if not farmer:
        raise HTTPException(status_code=404, detail="Farmer not found.")

    crops = db.query(Crop).filter(Crop.farmer_id == farmer_id).all()
    harvests = (
        db.query(HarvestRecord)
        .filter(HarvestRecord.farmer_id == farmer_id)
        .order_by(HarvestRecord.harvest_date.desc())
        .all()
    )
    inventory = (
        db.query(ProduceInventory)
        .filter(ProduceInventory.farmer_id == farmer_id)
        .order_by(ProduceInventory.created_at.desc())
        .all()
    )
    inv_ids = [i.id for i in inventory]
    matches = (
        db.query(BuyerMatch)
        .filter(BuyerMatch.inventory_id.in_(inv_ids))
        .order_by(BuyerMatch.match_score.desc())
        .all()
        if inv_ids
        else []
    )
    deliveries = (
        db.query(DeliveryAssignment)
        .filter(DeliveryAssignment.inventory_id.in_(inv_ids))
        .order_by(DeliveryAssignment.created_at.desc())
        .all()
        if inv_ids
        else []
    )

    return {
        "farmer": FarmerOut.model_validate(farmer),
        "crops": [
            {
                "id": c.id,
                "crop_name": c.crop_name,
                "crop_type": c.crop_type,
                "variety": c.variety,
                "planted_area_acres": c.planted_area_acres,
                "expected_harvest_date": c.expected_harvest_date.isoformat(),
                "estimated_harvest_qty_kg": c.estimated_harvest_qty_kg,
                "current_available_qty_kg": c.current_available_qty_kg,
                "status": c.status,
            }
            for c in crops
        ],
        "harvest_history": [
            {
                "id": h.id,
                "crop_name": h.crop_name,
                "harvest_date": h.harvest_date.isoformat(),
                "quantity_kg": h.quantity_kg,
                "quality_grade": h.quality_grade,
                "season": h.season,
                "location": h.location,
            }
            for h in harvests
        ],
        "available_produce": [
            {
                "id": i.id,
                "lot_code": i.lot_code,
                "crop_name": i.crop_name,
                "available_qty_kg": i.available_qty_kg,
                "quality_grade": i.quality_grade,
                "expected_price_per_kg": i.expected_price_per_kg,
                "storage_temp_c": i.storage_temp_c,
                "humidity_pct": i.humidity_pct,
                "storage_condition": i.storage_condition,
                "status": i.status,
            }
            for i in inventory
        ],
        "active_buyer_matches": [
            {
                "id": m.id,
                "buyer_name": m.buyer_request.buyer.name if m.buyer_request and m.buyer_request.buyer else "Buyer",
                "required_crop": m.buyer_request.required_crop if m.buyer_request else "",
                "matched_qty_kg": m.matched_qty_kg,
                "offered_price_per_kg": m.offered_price_per_kg,
                "estimated_net_return": m.estimated_net_return,
                "match_score": m.match_score,
                "status": m.status,
            }
            for m in matches
        ],
        "delivery_history": [
            {
                "id": d.id,
                "assignment_code": d.assignment_code,
                "origin": d.origin,
                "destination": d.destination,
                "assigned_qty_kg": d.assigned_qty_kg,
                "estimated_cost": d.estimated_cost,
                "status": d.status,
                "vehicle_number": d.vehicle.vehicle_number if d.vehicle else None,
            }
            for d in deliveries
        ],
    }


@router.put("/{farmer_id}", response_model=FarmerOut)
def update_farmer(
    farmer_id: int,
    payload: FarmerUpdate,
    current_user: User = Depends(require_roles("admin", "farmer")),
    db: Session = Depends(get_db),
):
    _ensure_farmer_access(farmer_id, current_user)
    farmer = db.query(Farmer).filter(Farmer.id == farmer_id).first()
    if not farmer:
        raise HTTPException(status_code=404, detail="Farmer not found.")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(farmer, field, value)
    db.commit()
    db.refresh(farmer)
    log_activity(
        db,
        actor=current_user.full_name,
        module="Farmers",
        action="Farmer Updated",
        details=f"Updated profile for {farmer.name} ({farmer.farmer_code}).",
        severity="info",
    )
    return farmer


@router.delete("/{farmer_id}", status_code=status.HTTP_200_OK)
def delete_farmer(
    farmer_id: int,
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    farmer = db.query(Farmer).filter(Farmer.id == farmer_id).first()
    if not farmer:
        raise HTTPException(status_code=404, detail="Farmer not found.")
    name = farmer.name
    code = farmer.farmer_code
    db.delete(farmer)
    db.commit()
    log_activity(
        db,
        actor=admin.full_name,
        module="Farmers",
        action="Farmer Deleted",
        details=f"Removed farmer record {name} ({code}).",
        severity="warning",
    )
    return {"message": f"Farmer {name} deleted successfully."}
