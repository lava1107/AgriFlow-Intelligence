"""Smart Storage Management router with RBAC."""

from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.database.connection import get_db
from app.intelligence.storage_engine import recommend_storage_for_inventory
from app.models.entities import ProduceInventory, StorageAllocation, StorageFacility, User
from app.schemas.schemas import (
    StorageAssignRequest,
    StorageCapacityUpdate,
    StorageFacilityCreate,
    StorageFacilityOut,
)
from app.services.activity_service import log_activity
from app.utils.auth_utils import require_roles

router = APIRouter(prefix="/api/storage", tags=["Smart Storage"])


def _to_storage_out(f: StorageFacility) -> StorageFacilityOut:
    avail = max(0.0, float(f.total_capacity_kg) - float(f.occupied_capacity_kg))
    util = round((float(f.occupied_capacity_kg) / max(float(f.total_capacity_kg), 1.0)) * 100.0, 1)
    return StorageFacilityOut(
        id=f.id,
        facility_code=f.facility_code,
        name=f.name,
        location=f.location,
        storage_type=f.storage_type,
        total_capacity_kg=f.total_capacity_kg,
        occupied_capacity_kg=f.occupied_capacity_kg,
        supported_crops=f.supported_crops,
        temp_range_c=f.temp_range_c,
        humidity_range_pct=f.humidity_range_pct,
        cost_per_ton_day=f.cost_per_ton_day,
        condition_status=f.condition_status,
        available_capacity_kg=avail,
        utilization_pct=util,
        created_at=f.created_at,
    )


@router.get("/facilities", response_model=List[StorageFacilityOut])
def list_facilities(
    _admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    rows = db.query(StorageFacility).order_by(StorageFacility.id.asc()).all()
    return [_to_storage_out(f) for f in rows]


@router.post("/facilities", response_model=StorageFacilityOut, status_code=status.HTTP_201_CREATED)
def create_facility(
    payload: StorageFacilityCreate,
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    if payload.occupied_capacity_kg > payload.total_capacity_kg:
        raise HTTPException(status_code=400, detail="Occupied capacity cannot exceed total capacity.")
    count = db.query(StorageFacility).count() + 201
    code = f"STR-{count}"
    while db.query(StorageFacility).filter(StorageFacility.facility_code == code).first():
        count += 1
        code = f"STR-{count}"
    fac = StorageFacility(facility_code=code, **payload.model_dump())
    db.add(fac)
    db.commit()
    db.refresh(fac)
    log_activity(
        db,
        actor=admin.full_name,
        module="Smart Storage",
        action="Facility Registered",
        details=f"Registered {fac.name} ({fac.storage_type}, {fac.total_capacity_kg:,.0f} kg) in {fac.location}.",
        severity="success",
    )
    return _to_storage_out(fac)


@router.patch("/facilities/{facility_id}/capacity", response_model=StorageFacilityOut)
def update_facility_capacity(
    facility_id: int,
    payload: StorageCapacityUpdate,
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    fac = db.query(StorageFacility).filter(StorageFacility.id == facility_id).first()
    if not fac:
        raise HTTPException(status_code=404, detail="Storage facility not found.")
    if payload.occupied_capacity_kg > fac.total_capacity_kg:
        raise HTTPException(status_code=400, detail="Occupied capacity cannot exceed total capacity.")
    fac.occupied_capacity_kg = payload.occupied_capacity_kg
    if payload.condition_status:
        fac.condition_status = payload.condition_status
    db.commit()
    db.refresh(fac)
    log_activity(
        db,
        actor=admin.full_name,
        module="Smart Storage",
        action="Capacity Updated",
        details=f"{fac.name} occupied capacity updated to {fac.occupied_capacity_kg:,.0f}/{fac.total_capacity_kg:,.0f} kg.",
        severity="info",
    )
    return _to_storage_out(fac)


@router.get("/allocations")
def list_allocations(
    _admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    rows = db.query(StorageAllocation).order_by(StorageAllocation.created_at.desc()).all()
    return [
        {
            "id": a.id,
            "facility_id": a.facility_id,
            "facility_name": a.facility.name if a.facility else "Unknown",
            "facility_location": a.facility.location if a.facility else "",
            "storage_type": a.facility.storage_type if a.facility else "",
            "inventory_id": a.inventory_id,
            "lot_code": a.inventory.lot_code if a.inventory else "",
            "crop_name": a.inventory.crop_name if a.inventory else "",
            "allocated_qty_kg": a.allocated_qty_kg,
            "storage_condition_note": a.storage_condition_note,
            "is_suitable": a.is_suitable,
            "status": a.status,
            "created_at": a.created_at.isoformat(),
        }
        for a in rows
    ]


@router.post("/assign")
def assign_produce_to_storage(
    payload: StorageAssignRequest,
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    fac = db.query(StorageFacility).filter(StorageFacility.id == payload.facility_id).first()
    inv = db.query(ProduceInventory).filter(ProduceInventory.id == payload.inventory_id).first()
    if not fac or not inv:
        raise HTTPException(status_code=404, detail="Facility or produce lot not found.")

    avail = fac.total_capacity_kg - fac.occupied_capacity_kg
    if payload.allocated_qty_kg > avail:
        raise HTTPException(status_code=400, detail=f"Only {avail:,.0f} kg available at {fac.name}.")

    recs = recommend_storage_for_inventory(db, inv)
    matched_rec = next((r for r in recs if r["facility_id"] == fac.id), None)
    is_suitable = matched_rec["is_suitable"] if matched_rec else True
    note = (
        "; ".join(matched_rec["reasons"])
        if matched_rec
        else f"Assigned to {fac.storage_type} ({fac.temp_range_c})"
    )

    alloc = StorageAllocation(
        facility_id=fac.id,
        inventory_id=inv.id,
        allocated_qty_kg=payload.allocated_qty_kg,
        storage_condition_note=note,
        is_suitable=is_suitable,
        status="active",
    )
    fac.occupied_capacity_kg += payload.allocated_qty_kg
    inv.status = "in_storage"
    inv.storage_condition = fac.storage_type
    if "cold" in fac.storage_type.lower():
        inv.storage_temp_c = 12.0
        inv.humidity_pct = 85.0
    db.add(alloc)
    db.commit()
    db.refresh(alloc)

    log_activity(
        db,
        actor=admin.full_name,
        module="Smart Storage",
        action="Produce Stored",
        details=f"Allocated {payload.allocated_qty_kg:,.0f} kg {inv.crop_name} ({inv.lot_code}) to {fac.name}.",
        severity="success" if is_suitable else "warning",
    )
    return {"id": alloc.id, "is_suitable": is_suitable, "note": note}


@router.get("/recommend/{inventory_id}")
def recommend_storage(
    inventory_id: int,
    current_user: User = Depends(require_roles("admin", "farmer")),
    db: Session = Depends(get_db),
):
    inv = db.query(ProduceInventory).filter(ProduceInventory.id == inventory_id).first()
    if not inv:
        raise HTTPException(status_code=404, detail="Produce lot not found.")
    if current_user.role == "farmer" and inv.farmer_id != current_user.farmer_id:
        raise HTTPException(status_code=403, detail="You can only view storage recommendations for your own produce.")
    return {
        "inventory": {
            "id": inv.id,
            "lot_code": inv.lot_code,
            "crop_name": inv.crop_name,
            "available_qty_kg": inv.available_qty_kg,
            "location": inv.location,
            "current_storage": inv.storage_condition,
            "storage_temp_c": inv.storage_temp_c,
        },
        "recommendations": recommend_storage_for_inventory(db, inv),
    }
