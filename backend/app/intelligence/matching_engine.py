"""Intelligent Market Matching Engine.

Matches available farmer produce inventory with open buyer requests using:
- Crop & quality compatibility
- Quantity feasibility
- NetworkX route distance & simulated transport cost
- Estimated Net Return = (Offered Price * Qty) - Estimated Transport Cost - Other Costs
- Spoilage urgency weighting (high spoilage risk prioritizes rapid/feasible delivery)
"""

from datetime import date
from typing import Any, Dict, List
from sqlalchemy.orm import Session
from app.intelligence.quality_engine import evaluate_spoilage_risk
from app.models.entities import BuyerMatch, BuyerRequest, ProduceInventory, TransportVehicle
from app.utils.geo_network import compute_shortest_route

QUALITY_RANK = {"Grade A+": 4, "Grade A": 3, "Grade B": 2, "Grade C": 1}


def _avg_vehicle_rate(db: Session, qty_kg: float, is_perishable: bool) -> float:
    vehicles = (
        db.query(TransportVehicle)
        .filter(
            TransportVehicle.availability_status == "available",
            TransportVehicle.capacity_kg >= qty_kg,
        )
        .all()
    )
    if is_perishable:
        reefers = [v for v in vehicles if v.is_refrigerated]
        if reefers:
            return min(v.cost_per_km for v in reefers)
    if vehicles:
        return min(v.cost_per_km for v in vehicles)
    return 24.0  # Baseline fallback INR/km


def generate_matches_for_inventory(
    db: Session, inventory: ProduceInventory, persist: bool = True
) -> List[Dict[str, Any]]:
    """Compute ranked buyer matches for a given produce inventory lot."""
    open_requests = (
        db.query(BuyerRequest)
        .filter(
            BuyerRequest.status.in_(["open", "matched"]),
        )
        .all()
    )

    # Assess spoilage risk to inform urgency weighting
    risk = evaluate_spoilage_risk(
        crop_name=inventory.crop_name,
        harvest_date=inventory.harvest_date,
        quantity_kg=inventory.available_qty_kg,
        storage_temp_c=inventory.storage_temp_c,
        humidity_pct=inventory.humidity_pct,
        transport_delay_hours=inventory.transport_delay_hours,
        quality_condition="Good" if "A" in inventory.quality_grade else "Moderate",
        storage_condition=inventory.storage_condition,
    )
    is_urgent = risk["risk_category"] in ("High", "Medium")

    inv_quality_rank = QUALITY_RANK.get(inventory.quality_grade, 3)
    candidates: List[Dict[str, Any]] = []

    for req in open_requests:
        if req.required_crop.strip().lower() != inventory.crop_name.strip().lower():
            continue

        matched_qty = min(float(inventory.available_qty_kg), float(req.required_qty_kg))
        if matched_qty <= 0:
            continue

        # Quality compatibility check
        req_quality_rank = QUALITY_RANK.get(req.required_quality, 3)
        quality_ok = inv_quality_rank >= req_quality_rank
        quality_factor = 1.0 if quality_ok else 0.65

        # Route & simulated transport cost
        route = compute_shortest_route(inventory.location, req.preferred_location)
        dist_km = route["distance_km"]
        rate_per_km = _avg_vehicle_rate(db, matched_qty, is_perishable=is_urgent)
        handling_loading_cost = round(matched_qty * 0.45 + 180.0, 2)  # Crate + mandi handling estimate
        est_transport_cost = round(dist_km * rate_per_km, 2)
        gross_revenue = round(req.offered_price_per_kg * matched_qty, 2)
        est_net_return = round(gross_revenue - est_transport_cost - handling_loading_cost, 2)

        # Days to deadline
        days_to_deadline = max(0, (req.delivery_deadline - date.today()).days)

        # Multi-criteria score (0-100): balances net return, distance feasibility, urgency, quality, buyer reliability
        qty_coverage = matched_qty / max(float(inventory.available_qty_kg), 1.0)
        net_per_kg = est_net_return / max(matched_qty, 1.0)

        price_score = min(40.0, max(5.0, (net_per_kg / max(inventory.expected_price_per_kg, 1.0)) * 32.0))
        distance_penalty = min(22.0, dist_km / 24.0)
        proximity_score = max(3.0, 25.0 - distance_penalty)
        urgency_score = (20.0 if dist_km <= 180 else 10.0) if is_urgent else 15.0
        if days_to_deadline <= 1 and dist_km > 250:
            urgency_score -= 6.0
        reliability = float(req.buyer.reliability_score if req.buyer else 0.88)
        quality_rel_score = (10.0 * quality_factor) + (5.0 * reliability)
        coverage_bonus = 5.0 * qty_coverage

        match_score = round(
            min(99.0, max(15.0, price_score + proximity_score + urgency_score + quality_rel_score + coverage_bonus - 5.0)),
            1,
        )

        reasons: List[str] = [
            f"Crop match ({inventory.crop_name}, {inventory.quality_grade} vs {req.required_quality})",
            f"Covers {matched_qty:.0f} kg of {inventory.available_qty_kg:.0f} kg available",
            f"Simulated route {route['route_sequence']} ({dist_km:.0f} km, ~{route['estimated_hours']} hrs)",
            f"Net return ₹{est_net_return:,.0f} after ₹{est_transport_cost:,.0f} transport & ₹{handling_loading_cost:,.0f} handling",
        ]
        if is_urgent and dist_km <= 180:
            reasons.append(f"Preferred for {risk['risk_category']} spoilage risk due to short transit corridor")
        elif is_urgent and dist_km > 250:
            reasons.append(f"Longer haul ({dist_km:.0f} km) requires refrigerated transport due to {risk['risk_category']} spoilage risk")

        candidates.append(
            {
                "inventory_id": inventory.id,
                "buyer_request_id": req.id,
                "buyer_name": req.buyer.name if req.buyer else "Buyer",
                "buyer_type": req.buyer.buyer_type if req.buyer else "Buyer",
                "buyer_location": req.preferred_location,
                "required_crop": req.required_crop,
                "requested_qty_kg": req.required_qty_kg,
                "matched_qty_kg": matched_qty,
                "offered_price_per_kg": req.offered_price_per_kg,
                "estimated_distance_km": dist_km,
                "estimated_transport_cost": est_transport_cost,
                "other_costs": handling_loading_cost,
                "estimated_net_return": est_net_return,
                "match_score": match_score,
                "route_sequence": route["route_sequence"],
                "reason": "; ".join(reasons),
            }
        )

    candidates.sort(key=lambda x: x["match_score"], reverse=True)

    if persist:
        # Preserve accepted/rejected matches, refresh recommended ones
        existing_by_req = {
            m.buyer_request_id: m
            for m in db.query(BuyerMatch).filter(BuyerMatch.inventory_id == inventory.id).all()
        }
        active_req_ids = {c["buyer_request_id"] for c in candidates}

        for req_id, existing in existing_by_req.items():
            if req_id not in active_req_ids and existing.status in ("recommended", "pending_confirmation"):
                existing.status = "cancelled"

        for c in candidates:
            existing = existing_by_req.get(c["buyer_request_id"])
            if existing:
                if existing.status in ("accepted", "rejected"):
                    c["id"] = existing.id
                    c["status"] = existing.status
                    continue
                existing.matched_qty_kg = c["matched_qty_kg"]
                existing.offered_price_per_kg = c["offered_price_per_kg"]
                existing.estimated_distance_km = c["estimated_distance_km"]
                existing.estimated_transport_cost = c["estimated_transport_cost"]
                existing.other_costs = c["other_costs"]
                existing.estimated_net_return = c["estimated_net_return"]
                existing.match_score = c["match_score"]
                existing.reason = c["reason"]
                if existing.status == "cancelled":
                    existing.status = "recommended"
                db.flush()
                c["id"] = existing.id
                c["status"] = existing.status
            else:
                new_match = BuyerMatch(
                    inventory_id=inventory.id,
                    buyer_request_id=c["buyer_request_id"],
                    matched_qty_kg=c["matched_qty_kg"],
                    offered_price_per_kg=c["offered_price_per_kg"],
                    estimated_distance_km=c["estimated_distance_km"],
                    estimated_transport_cost=c["estimated_transport_cost"],
                    other_costs=c["other_costs"],
                    estimated_net_return=c["estimated_net_return"],
                    match_score=c["match_score"],
                    reason=c["reason"],
                    status="recommended",
                )
                db.add(new_match)
                db.flush()
                c["id"] = new_match.id
                c["status"] = new_match.status
        db.commit()

    return candidates
