"""Central Agentic Decision and Coordination Engine.

Reads state across harvest/inventory, quality/spoilage, market matching,
adaptive logistics, and smart storage to synthesize explainable action plans
while keeping commercial decisions under human approval.
"""

import json
from typing import Any, Dict, Optional
from sqlalchemy.orm import Session
from app.intelligence.logistics_engine import recommend_vehicles_for_delivery
from app.intelligence.matching_engine import generate_matches_for_inventory
from app.intelligence.quality_engine import evaluate_spoilage_risk
from app.intelligence.storage_engine import recommend_storage_for_inventory
from app.models.entities import (
    AIRecommendation,
    BuyerMatch,
    BuyerRequest,
    DisruptionEvent,
    ProduceInventory,
)
from app.services.activity_service import log_activity


def generate_orchestrated_decision(
    db: Session,
    inventory: ProduceInventory,
    module_source: str = "AI Decision Orchestrator",
    is_demo: bool = False,
) -> AIRecommendation:
    """Evaluate an inventory lot end-to-end and persist an explainable AIRecommendation."""
    # 1. Quality & Spoilage Assessment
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

    # 2. Market Matching
    matches = generate_matches_for_inventory(db, inventory, persist=True)
    top_match = matches[0] if matches else None

    # 3. Storage & Vehicle Assessment
    storage_recs = recommend_storage_for_inventory(db, inventory)
    top_storage = storage_recs[0] if storage_recs else None

    prefer_reefer = risk["risk_category"] in ("High", "Medium")
    top_vehicle = None
    if top_match:
        vehicles = recommend_vehicles_for_delivery(
            db,
            origin=inventory.location,
            destination=top_match["buyer_location"],
            quantity_kg=top_match["matched_qty_kg"],
            prefer_refrigerated=prefer_reefer,
        )
        top_vehicle = vehicles[0] if vehicles else None

    farmer_name = inventory.farmer.name if inventory.farmer else f"Farmer #{inventory.farmer_id}"
    situation = (
        f"{farmer_name} ({inventory.location}) registered {inventory.available_qty_kg:,.0f} kg of "
        f"{inventory.quality_grade} {inventory.crop_name} stored in {inventory.storage_condition} at "
        f"{inventory.storage_temp_c:.0f}°C and {inventory.humidity_pct:.0f}% RH."
    )

    if risk["risk_category"] == "High":
        detected_issue = (
            f"High spoilage risk detected (score {risk['risk_score']}/100): "
            f"{'; '.join(risk['factors'][:2])}. Immediate market dispatch or cold-chain intervention needed."
        )
    elif risk["risk_category"] == "Medium":
        detected_issue = (
            f"Moderate spoilage risk (score {risk['risk_score']}/100) under {inventory.storage_condition}. "
            f"Proactive buyer dispatch recommended within 24 hours."
        )
    else:
        detected_issue = "No critical spoilage threat; optimizing buyer net return and logistics cost."

    if top_match:
        vehicle_text = (
            f"via {top_vehicle['vehicle_type']} ({top_vehicle['vehicle_number']}, est. transport ₹{top_vehicle['estimated_cost']:,.0f})"
            if top_vehicle
            else "(assign nearest available carrier)"
        )
        storage_text = (
            f" If dispatch is delayed >4 hrs, buffer at {top_storage['name']} ({top_storage['location']})."
            if top_storage
            else ""
        )
        recommended_action = (
            f"Dispatch {top_match['matched_qty_kg']:,.0f} kg {inventory.crop_name} to {top_match['buyer_name']} "
            f"({top_match['buyer_location']}) at ₹{top_match['offered_price_per_kg']:.2f}/kg {vehicle_text}.{storage_text}"
        )
        expected_benefit = (
            f"Estimated Net Return: ₹{top_match['estimated_net_return']:,.0f} "
            f"(Match Score {top_match['match_score']}/100; saves produce from {risk['risk_category'].lower()}-risk thermal spoilage)."
        )
        runner_up_note = ""
        if len(matches) > 1:
            second = matches[1]
            runner_up_note = (
                f" Compared against {len(matches)} open buyers — runner-up {second['buyer_name']} "
                f"({second['buyer_location']}) yields ₹{second['estimated_net_return']:,.0f} net return "
                f"over {second['estimated_distance_km']:.0f} km."
            )
        reasoning = (
            f"1) Spoilage Engine scored {risk['risk_score']}/100 ({risk['risk_category']}). "
            f"2) Market Engine selected {top_match['buyer_name']} ({top_match['buyer_location']}) because "
            f"{top_match['reason']}.{runner_up_note} "
            f"3) Logistics & Storage verified feasible transport and cold-chain backup. "
            f"Final commercial commitment awaits human approval."
        )
        priority = "Immediate" if risk["risk_category"] == "High" else "High"
    else:
        storage_text = (
            f"Allocate to {top_storage['name']} ({top_storage['location']}, {top_storage['temp_range_c']})"
            if top_storage
            else "Seek emergency cold storage capacity"
        )
        recommended_action = f"No open matching buyer request found. {storage_text} and open new buyer outreach."
        expected_benefit = "Prevents immediate post-harvest deterioration while awaiting buyer bids."
        reasoning = f"Spoilage risk is {risk['risk_score']}/100 ({risk['risk_category']}). Storage fallback prioritized."
        priority = "High"

    supporting_data = {
        "inventory_lot": inventory.lot_code,
        "quantity_kg": inventory.available_qty_kg,
        "risk_score": risk["risk_score"],
        "risk_category": risk["risk_category"],
        "risk_factors": risk["factors"],
        "top_match": top_match,
        "candidate_matches": matches[:4],
        "recommended_vehicle": top_vehicle,
        "recommended_storage": top_storage,
        "estimates_note": "Distances, transit hours, and net returns use simulated prototype network parameters.",
    }

    # Supersede earlier pending recommendations for the same inventory lot
    prior_pending = (
        db.query(AIRecommendation)
        .filter(
            AIRecommendation.inventory_id == inventory.id,
            AIRecommendation.approval_status == "pending",
        )
        .all()
    )
    for old in prior_pending:
        old.approval_status = "superseded"

    rec_code = f"REC-{inventory.id}-{db.query(AIRecommendation).count() + 1}"
    rec = AIRecommendation(
        recommendation_code=rec_code,
        inventory_id=inventory.id,
        module_source=module_source,
        situation_summary=situation,
        detected_issue=detected_issue,
        supporting_data_json=json.dumps(supporting_data),
        recommended_action=recommended_action,
        expected_benefit=expected_benefit,
        priority=priority,
        confidence_note=f"Deterministic multi-module evaluation ({len(matches)} buyer bid(s) analyzed; simulated transit rates)",
        reasoning=reasoning,
        approval_status="pending",
        is_demo_record=is_demo or inventory.is_demo_record,
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)

    log_activity(
        db,
        actor="AI Decision Engine",
        module="Decision Center",
        action="Recommendation Generated",
        details=f"{rec.recommendation_code}: {recommended_action}",
        severity="warning" if risk["risk_category"] == "High" else "info",
    )
    return rec


def simulate_buyer_cancellation(
    db: Session,
    inventory_id: int,
    buyer_request_id: Optional[int] = None,
    reason: str = "Buyer cancelled order due to cold-room dock congestion",
) -> Dict[str, Any]:
    """Simulate cancellation of the top buyer request and adaptively re-orchestrate."""
    inventory = db.query(ProduceInventory).filter(ProduceInventory.id == inventory_id).first()
    if not inventory:
        return {"error": "Produce inventory lot not found."}

    # Find target buyer request (either specified or current top match)
    current_matches = (
        db.query(BuyerMatch)
        .filter(
            BuyerMatch.inventory_id == inventory.id,
            BuyerMatch.status.in_(["recommended", "pending_confirmation", "accepted"]),
        )
        .order_by(BuyerMatch.match_score.desc())
        .all()
    )

    target_req: Optional[BuyerRequest] = None
    previous_match_snapshot: Optional[Dict[str, Any]] = None

    if buyer_request_id:
        target_req = db.query(BuyerRequest).filter(BuyerRequest.id == buyer_request_id).first()
    elif current_matches:
        top = current_matches[0]
        target_req = db.query(BuyerRequest).filter(BuyerRequest.id == top.buyer_request_id).first()
        previous_match_snapshot = {
            "buyer_name": top.buyer_request.buyer.name if top.buyer_request and top.buyer_request.buyer else "Previous Buyer",
            "location": top.buyer_request.preferred_location if top.buyer_request else "",
            "net_return": top.estimated_net_return,
            "offered_price": top.offered_price_per_kg,
            "transport_cost": top.estimated_transport_cost,
        }

    if not target_req:
        return {"error": "No active buyer request found to cancel for this produce lot."}

    cancelled_buyer_name = target_req.buyer.name if target_req.buyer else f"Request #{target_req.id}"
    if previous_match_snapshot is None:
        m = next((x for x in current_matches if x.buyer_request_id == target_req.id), None)
        previous_match_snapshot = {
            "buyer_name": cancelled_buyer_name,
            "location": target_req.preferred_location,
            "net_return": m.estimated_net_return if m else target_req.offered_price_per_kg * inventory.available_qty_kg,
            "offered_price": target_req.offered_price_per_kg,
            "transport_cost": m.estimated_transport_cost if m else 0.0,
        }

    # Mark request & associated match cancelled
    target_req.status = "cancelled"
    for m in current_matches:
        if m.buyer_request_id == target_req.id:
            m.status = "cancelled"
    db.flush()

    # Re-run full decision orchestration on remaining buyers
    new_rec = generate_orchestrated_decision(
        db,
        inventory=inventory,
        module_source="Disruption Re-Orchestrator",
        is_demo=inventory.is_demo_record,
    )
    supp = json.loads(new_rec.supporting_data_json)
    new_top = supp.get("top_match")

    if new_top:
        net_delta = round(new_top["estimated_net_return"] - previous_match_snapshot["net_return"], 2)
        delta_text = f"+₹{net_delta:,.0f}" if net_delta >= 0 else f"-₹{abs(net_delta):,.0f}"
        comparison = (
            f"BUYER CANCELLATION ADAPTATION: {cancelled_buyer_name} ({previous_match_snapshot['location']}) "
            f"cancelled ({reason}). Re-evaluated remaining open buyers: switched recommendation to "
            f"{new_top['buyer_name']} ({new_top['buyer_location']}) at ₹{new_top['offered_price_per_kg']:.2f}/kg. "
            f"Net return updated from ₹{previous_match_snapshot['net_return']:,.0f} to "
            f"₹{new_top['estimated_net_return']:,.0f} ({delta_text}), with transport cost "
            f"₹{new_top['estimated_transport_cost']:,.0f} over {new_top['estimated_distance_km']:.0f} km. "
            f"Why preferable: maximizes feasible net return while keeping perishable transit aligned with spoilage risk."
        )
    else:
        comparison = (
            f"BUYER CANCELLATION ADAPTATION: {cancelled_buyer_name} cancelled ({reason}). "
            f"No remaining open buyer matched; shifted recommendation to cold-storage preservation."
        )

    new_rec.detected_issue = f"Buyer Cancellation Disruption: {cancelled_buyer_name} cancelled order ({reason})."
    new_rec.reasoning = f"{comparison} | {new_rec.reasoning}"
    supp["disruption_comparison"] = {
        "cancelled_buyer": previous_match_snapshot,
        "new_top_match": new_top,
        "change_explanation": comparison,
    }
    new_rec.supporting_data_json = json.dumps(supp)

    event = DisruptionEvent(
        event_code=f"DIS-BUY-{target_req.id}-{db.query(DisruptionEvent).count() + 1}",
        event_type="buyer_cancellation",
        entity_type="buyer_request",
        entity_id=target_req.id,
        description=f"{cancelled_buyer_name} cancelled request {target_req.request_code}: {reason}",
        impact_summary=f"Impacted {inventory.available_qty_kg:,.0f} kg {inventory.crop_name} ({inventory.lot_code}).",
        resolution_summary=comparison,
        status="resolved",
    )
    db.add(event)
    db.commit()
    db.refresh(new_rec)

    log_activity(
        db,
        actor="AI Decision Engine",
        module="Disruption",
        action="Buyer Cancellation Recovered",
        details=comparison,
        severity="critical",
    )

    return {
        "disruption_event": event,
        "previous_buyer": previous_match_snapshot,
        "updated_recommendation": new_rec,
        "change_explanation": comparison,
    }
