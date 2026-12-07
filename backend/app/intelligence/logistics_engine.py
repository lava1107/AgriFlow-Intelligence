"""Adaptive Logistics & Route Optimization Engine using NetworkX."""

from typing import Any, Dict, List, Optional
from sqlalchemy.orm import Session
from app.intelligence.quality_engine import evaluate_spoilage_risk
from app.models.entities import (
    DeliveryAssignment,
    DisruptionEvent,
    ProduceInventory,
    TransportVehicle,
)
from app.services.activity_service import log_activity
from app.utils.geo_network import compute_shortest_route


def recommend_vehicles_for_delivery(
    db: Session,
    origin: str,
    destination: str,
    quantity_kg: float,
    prefer_refrigerated: bool = False,
) -> List[Dict[str, Any]]:
    """Rank available vehicles by capacity fit, refrigeration suitability, deadhead distance, and cost."""
    delivery_route = compute_shortest_route(origin, destination)
    delivery_dist = delivery_route["distance_km"]

    vehicles = (
        db.query(TransportVehicle)
        .filter(TransportVehicle.availability_status == "available")
        .all()
    )

    ranked: List[Dict[str, Any]] = []
    for v in vehicles:
        if v.capacity_kg < quantity_kg:
            continue
        deadhead = compute_shortest_route(v.current_location, origin)
        deadhead_dist = 0.0 if v.current_location.lower() == origin.lower() else deadhead["distance_km"]
        total_km = round(delivery_dist + deadhead_dist * 0.5, 1)
        est_cost = round(delivery_dist * v.cost_per_km + deadhead_dist * v.cost_per_km * 0.4, 2)

        # Suitability score
        cap_utilization = quantity_kg / v.capacity_kg
        score = 60.0 + cap_utilization * 18.0
        if prefer_refrigerated and v.is_refrigerated:
            score += 22.0
        elif prefer_refrigerated and not v.is_refrigerated:
            score -= 14.0
        score -= min(18.0, deadhead_dist / 15.0)
        score -= min(15.0, est_cost / 1200.0)

        ranked.append(
            {
                "vehicle_id": v.id,
                "vehicle_code": v.vehicle_code,
                "vehicle_number": v.vehicle_number,
                "vehicle_type": v.vehicle_type,
                "capacity_kg": v.capacity_kg,
                "current_location": v.current_location,
                "is_refrigerated": v.is_refrigerated,
                "cost_per_km": v.cost_per_km,
                "driver_name": v.driver_name,
                "delivery_distance_km": delivery_dist,
                "deadhead_distance_km": deadhead_dist,
                "effective_distance_km": total_km,
                "estimated_cost": est_cost,
                "route_sequence": delivery_route["route_sequence"],
                "estimated_hours": delivery_route["estimated_hours"],
                "suitability_score": round(max(10.0, min(99.0, score)), 1),
                "is_simulated": True,
            }
        )

    ranked.sort(key=lambda x: x["suitability_score"], reverse=True)
    return ranked


def create_delivery_plan(
    db: Session,
    inventory: ProduceInventory,
    destination: str,
    buyer_request_id: Optional[int] = None,
    vehicle_id: Optional[int] = None,
    assign: bool = True,
) -> Dict[str, Any]:
    risk = evaluate_spoilage_risk(
        crop_name=inventory.crop_name,
        harvest_date=inventory.harvest_date,
        quantity_kg=inventory.available_qty_kg,
        storage_temp_c=inventory.storage_temp_c,
        humidity_pct=inventory.humidity_pct,
        transport_delay_hours=inventory.transport_delay_hours,
        storage_condition=inventory.storage_condition,
    )
    prefer_reefer = risk["risk_category"] in ("High", "Medium")
    candidates = recommend_vehicles_for_delivery(
        db,
        origin=inventory.location,
        destination=destination,
        quantity_kg=inventory.available_qty_kg,
        prefer_refrigerated=prefer_reefer,
    )
    if not candidates:
        return {"error": "No available vehicle meets capacity requirements.", "candidates": []}

    chosen = candidates[0]
    if vehicle_id is not None:
        match = [c for c in candidates if c["vehicle_id"] == vehicle_id]
        if match:
            chosen = match[0]

    priority = risk["handling_priority"]
    explanation = (
        f"Selected {chosen['vehicle_type']} ({chosen['vehicle_number']}) from {chosen['current_location']} "
        f"for {inventory.available_qty_kg:.0f} kg {inventory.crop_name}. "
        f"Simulated route: {chosen['route_sequence']} ({chosen['delivery_distance_km']} km, ~{chosen['estimated_hours']} hrs). "
        f"Priority: {priority} ({risk['risk_category']} spoilage risk)."
    )

    if not assign:
        return {"recommended": chosen, "alternatives": candidates[1:], "explanation": explanation}

    code = f"DLV-{inventory.id}-{chosen['vehicle_id']}"
    existing = db.query(DeliveryAssignment).filter(DeliveryAssignment.assignment_code == code).first()
    if existing:
        code = f"DLV-{inventory.id}-{chosen['vehicle_id']}-{db.query(DeliveryAssignment).count() + 1}"

    assignment = DeliveryAssignment(
        assignment_code=code,
        inventory_id=inventory.id,
        buyer_request_id=buyer_request_id,
        vehicle_id=chosen["vehicle_id"],
        origin=inventory.location,
        destination=destination,
        route_sequence=chosen["route_sequence"],
        assigned_qty_kg=inventory.available_qty_kg,
        estimated_distance_km=chosen["delivery_distance_km"],
        estimated_cost=chosen["estimated_cost"],
        priority=priority,
        status="planned",
        explanation=explanation,
    )
    vehicle = db.query(TransportVehicle).filter(TransportVehicle.id == chosen["vehicle_id"]).first()
    if vehicle:
        vehicle.availability_status = "assigned"

    db.add(assignment)
    db.commit()
    db.refresh(assignment)

    log_activity(
        db,
        actor="Adaptive Logistics Engine",
        module="Logistics",
        action="Delivery Assigned",
        details=explanation,
        severity="info",
    )

    return {
        "assignment": assignment,
        "recommended": chosen,
        "alternatives": candidates[1:],
        "explanation": explanation,
    }


def simulate_vehicle_disruption(db: Session, assignment_id: int, reason: str = "Mechanical breakdown reported") -> Dict[str, Any]:
    """Mark assigned vehicle unavailable and adaptively reassign to best feasible alternative."""
    assignment = db.query(DeliveryAssignment).filter(DeliveryAssignment.id == assignment_id).first()
    if not assignment:
        return {"error": "Delivery assignment not found."}

    old_vehicle = (
        db.query(TransportVehicle).filter(TransportVehicle.id == assignment.vehicle_id).first()
        if assignment.vehicle_id
        else None
    )
    old_cost = assignment.estimated_cost
    old_vehicle_label = f"{old_vehicle.vehicle_type} ({old_vehicle.vehicle_number})" if old_vehicle else "Previous vehicle"

    if old_vehicle:
        old_vehicle.availability_status = "unavailable"
        db.flush()

    inventory = db.query(ProduceInventory).filter(ProduceInventory.id == assignment.inventory_id).first()
    prefer_reefer = assignment.priority in ("Immediate", "High")
    alternatives = recommend_vehicles_for_delivery(
        db,
        origin=assignment.origin,
        destination=assignment.destination,
        quantity_kg=assignment.assigned_qty_kg,
        prefer_refrigerated=prefer_reefer,
    )

    if not alternatives:
        assignment.status = "disrupted"
        assignment.explanation = f"DISRUPTED: {old_vehicle_label} unavailable ({reason}). No immediate alternative vehicle found."
        db.commit()
        return {"status": "disrupted", "assignment": assignment, "alternatives": []}

    best = alternatives[0]
    new_vehicle = db.query(TransportVehicle).filter(TransportVehicle.id == best["vehicle_id"]).first()
    if new_vehicle:
        new_vehicle.availability_status = "assigned"

    cost_diff = round(best["estimated_cost"] - old_cost, 2)
    diff_sign = "+" if cost_diff >= 0 else ""
    explanation = (
        f"DISRUPTION RECOVERED: {old_vehicle_label} became unavailable ({reason}). "
        f"Reassigned to {best['vehicle_type']} ({best['vehicle_number']}) stationed at {best['current_location']} "
        f"(capacity {best['capacity_kg']:.0f} kg). "
        f"Updated route: {best['route_sequence']} ({best['delivery_distance_km']} km + {best['deadhead_distance_km']} km repositioning). "
        f"Cost updated from ₹{old_cost:,.0f} to ₹{best['estimated_cost']:,.0f} ({diff_sign}₹{cost_diff:,.0f})."
    )

    assignment.vehicle_id = best["vehicle_id"]
    assignment.route_sequence = best["route_sequence"]
    assignment.estimated_distance_km = best["delivery_distance_km"]
    assignment.estimated_cost = best["estimated_cost"]
    assignment.status = "reassigned"
    assignment.explanation = explanation

    event = DisruptionEvent(
        event_code=f"DIS-VEH-{assignment.id}-{db.query(DisruptionEvent).count() + 1}",
        event_type="vehicle_unavailable",
        entity_type="delivery_assignment",
        entity_id=assignment.id,
        description=f"{old_vehicle_label} marked unavailable: {reason}",
        impact_summary=f"Delivery {assignment.assignment_code} for {inventory.crop_name if inventory else 'produce'} impacted.",
        resolution_summary=explanation,
        status="resolved",
    )
    db.add(event)
    db.commit()
    db.refresh(assignment)

    log_activity(
        db,
        actor="Adaptive Logistics Engine",
        module="Disruption",
        action="Vehicle Reassigned",
        details=explanation,
        severity="warning",
    )

    return {
        "status": "reassigned",
        "previous_vehicle": old_vehicle_label,
        "previous_cost": old_cost,
        "new_vehicle": best,
        "cost_delta": cost_diff,
        "explanation": explanation,
        "assignment_id": assignment.id,
    }
