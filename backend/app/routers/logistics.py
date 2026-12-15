"""Vehicles and Adaptive Logistics endpoints with RBAC & ownership filtering."""

from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.database.connection import get_db
from app.intelligence.logistics_engine import (
    create_delivery_plan,
    recommend_vehicles_for_delivery,
    simulate_vehicle_disruption,
)
from app.models.entities import (
    BuyerRequest,
    DeliveryAssignment,
    LogisticsRoute,
    ProduceInventory,
    TransportVehicle,
    User,
)
from app.schemas.schemas import (
    DeliveryAssignmentOut,
    LogisticsPlanRequest,
    VehicleCreate,
    VehicleOut,
)
from app.services.activity_service import log_activity
from app.utils.auth_utils import get_current_user, require_roles

vehicles_router = APIRouter(prefix="/api/vehicles", tags=["Vehicles"])
logistics_router = APIRouter(prefix="/api/logistics", tags=["Adaptive Logistics"])


@vehicles_router.get("", response_model=List[VehicleOut])
def list_vehicles(
    _admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return db.query(TransportVehicle).order_by(TransportVehicle.id.asc()).all()


@vehicles_router.post("", response_model=VehicleOut, status_code=status.HTTP_201_CREATED)
def create_vehicle(
    payload: VehicleCreate,
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    if db.query(TransportVehicle).filter(TransportVehicle.vehicle_number == payload.vehicle_number).first():
        raise HTTPException(status_code=400, detail="Vehicle registration number already exists.")
    count = db.query(TransportVehicle).count() + 101
    code = f"VEH-{count}"
    while db.query(TransportVehicle).filter(TransportVehicle.vehicle_code == code).first():
        count += 1
        code = f"VEH-{count}"
    veh = TransportVehicle(vehicle_code=code, **payload.model_dump())
    db.add(veh)
    db.commit()
    db.refresh(veh)
    log_activity(
        db,
        actor=admin.full_name,
        module="Logistics",
        action="Vehicle Registered",
        details=f"Registered {veh.vehicle_type} {veh.vehicle_number} ({veh.capacity_kg:.0f} kg) at {veh.current_location}.",
        severity="success",
    )
    return veh


@vehicles_router.patch("/{vehicle_id}/availability", response_model=VehicleOut)
def update_vehicle_availability(
    vehicle_id: int,
    availability_status: str,
    _admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    veh = db.query(TransportVehicle).filter(TransportVehicle.id == vehicle_id).first()
    if not veh:
        raise HTTPException(status_code=404, detail="Vehicle not found.")
    veh.availability_status = availability_status
    db.commit()
    db.refresh(veh)
    return veh


@logistics_router.get("/routes")
def list_routes(
    _admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    routes = db.query(LogisticsRoute).all()
    return [
        {
            "id": r.id,
            "origin": r.origin,
            "destination": r.destination,
            "distance_km": r.distance_km,
            "estimated_hours": r.estimated_hours,
            "route_path": r.route_path,
            "road_condition": r.road_condition,
            "is_simulated": r.is_simulated,
        }
        for r in routes
    ]


@logistics_router.get("/assignments", response_model=List[DeliveryAssignmentOut])
def list_assignments(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(DeliveryAssignment)
    if current_user.role == "farmer":
        own_inv_ids = [
            i.id
            for i in db.query(ProduceInventory.id)
            .filter(ProduceInventory.farmer_id == current_user.farmer_id)
            .all()
        ]
        if not own_inv_ids:
            return []
        q = q.filter(DeliveryAssignment.inventory_id.in_(own_inv_ids))
    elif current_user.role == "buyer":
        own_req_ids = [
            r.id
            for r in db.query(BuyerRequest.id)
            .filter(BuyerRequest.buyer_id == current_user.buyer_id)
            .all()
        ]
        if not own_req_ids:
            return []
        q = q.filter(DeliveryAssignment.buyer_request_id.in_(own_req_ids))

    rows = q.order_by(DeliveryAssignment.created_at.desc()).all()
    return [
        DeliveryAssignmentOut(
            id=d.id,
            assignment_code=d.assignment_code,
            inventory_id=d.inventory_id,
            buyer_request_id=d.buyer_request_id,
            vehicle_id=d.vehicle_id,
            vehicle_number=d.vehicle.vehicle_number if d.vehicle else None,
            vehicle_type=d.vehicle.vehicle_type if d.vehicle else None,
            vehicle_capacity_kg=d.vehicle.capacity_kg if d.vehicle else None,
            origin=d.origin,
            destination=d.destination,
            route_sequence=d.route_sequence,
            assigned_qty_kg=d.assigned_qty_kg,
            estimated_distance_km=d.estimated_distance_km,
            estimated_cost=d.estimated_cost,
            priority=d.priority,
            status=d.status,
            explanation=d.explanation,
            created_at=d.created_at,
        )
        for d in rows
    ]


@logistics_router.get("/recommend")
def recommend_vehicles(
    origin: str,
    destination: str,
    quantity_kg: float,
    prefer_refrigerated: bool = False,
    _admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return {
        "simulated_note": "Distances, travel times, and costs are simulated estimates over the prototype South India hub graph.",
        "candidates": recommend_vehicles_for_delivery(
            db,
            origin=origin,
            destination=destination,
            quantity_kg=quantity_kg,
            prefer_refrigerated=prefer_refrigerated,
        ),
    }


@logistics_router.post("/plan")
def plan_or_assign_delivery(
    payload: LogisticsPlanRequest,
    _admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    inv = db.query(ProduceInventory).filter(ProduceInventory.id == payload.inventory_id).first()
    if not inv:
        raise HTTPException(status_code=404, detail="Produce lot not found.")

    res = create_delivery_plan(
        db,
        inventory=inv,
        destination=payload.destination,
        buyer_request_id=payload.buyer_request_id,
        vehicle_id=payload.vehicle_id,
        assign=payload.assign,
    )
    if "error" in res:
        raise HTTPException(status_code=400, detail=res["error"])
    assignment = res.get("assignment")
    return {
        "assignment_id": assignment.id if assignment else None,
        "assignment_code": assignment.assignment_code if assignment else None,
        "recommended": res["recommended"],
        "alternatives": res["alternatives"],
        "explanation": res["explanation"],
    }


@logistics_router.post("/assignments/{assignment_id}/disrupt")
def trigger_vehicle_disruption(
    assignment_id: int,
    reason: Optional[str] = "Vehicle breakdown reported prior to loading",
    _admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    res = simulate_vehicle_disruption(db, assignment_id=assignment_id, reason=reason or "Vehicle unavailable")
    if "error" in res:
        raise HTTPException(status_code=404, detail=res["error"])
    return res


@logistics_router.patch("/assignments/{assignment_id}/complete")
def complete_delivery(
    assignment_id: int,
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    d = db.query(DeliveryAssignment).filter(DeliveryAssignment.id == assignment_id).first()
    if not d:
        raise HTTPException(status_code=404, detail="Delivery assignment not found.")
    d.status = "completed"
    if d.vehicle:
        d.vehicle.availability_status = "available"
        d.vehicle.current_location = d.destination
    if d.inventory:
        d.inventory.status = "sold"
    db.commit()
    log_activity(
        db,
        actor=admin.full_name,
        module="Logistics",
        action="Delivery Completed",
        details=f"Delivery {d.assignment_code} completed at {d.destination}.",
        severity="success",
    )
    return {"message": f"Delivery {d.assignment_code} marked completed."}
