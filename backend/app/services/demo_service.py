"""End-to-End 1,000 kg Tomato Demonstration Scenario Service (Madurai - Farmer Ravi)."""

from datetime import date, timedelta
import threading
from typing import Any, Dict
from sqlalchemy.orm import Session
from app.intelligence.decision_engine import (
    generate_orchestrated_decision,
    simulate_buyer_cancellation,
)
from app.intelligence.logistics_engine import (
    create_delivery_plan,
    simulate_vehicle_disruption,
)
from app.intelligence.quality_engine import evaluate_spoilage_risk
from app.intelligence.storage_engine import recommend_storage_for_inventory
from app.models.entities import (
    AIRecommendation,
    Buyer,
    BuyerMatch,
    BuyerRequest,
    DeliveryAssignment,
    DisruptionEvent,
    Farmer,
    ProduceInventory,
    QualityAssessment,
    TransportVehicle,
)
from app.services.activity_service import log_activity


_demo_reset_lock = threading.Lock()


def reset_and_run_tomato_demo(db: Session) -> Dict[str, Any]:
    """Safely initialize or reset the 1,000 kg Madurai Tomato scenario without duplicating records."""
    with _demo_reset_lock:
        db.expire_all()
        return _reset_and_run_tomato_demo_impl(db)


def _reset_and_run_tomato_demo_impl(db: Session) -> Dict[str, Any]:
    # 1. Ensure Farmer Ravi from Madurai exists
    ravi = db.query(Farmer).filter(Farmer.farmer_code == "FRM-1001").first()
    if not ravi:
        ravi = Farmer(
            farmer_code="FRM-1001",
            name="Ravi Sundaram",
            phone="+91 98421 55102",
            village="Alanganallur",
            district="Madurai",
            state="Tamil Nadu",
            farm_area_acres=6.5,
            main_crops="Tomatoes, Okra, Brinjal",
        )
        db.add(ravi)
        db.flush()

    # 2. Ensure Demo Buyers & Re-open demo buyer requests cleanly
    demo_buyers_spec = [
        ("BUY-1001", "Madurai FreshMart Retail", "Supermarket Chain", "Kavitha Rajan", "+91 94430 11220", "Madurai", 0.96),
        ("BUY-1002", "Trichy Agro Wholesale Mandi", "Wholesale Mandi", "Senthil Nathan", "+91 94431 22334", "Trichy", 0.92),
        ("BUY-1003", "Coimbatore Farm2Plate Superstore", "Supermarket Chain", "Priya Menon", "+91 98940 77889", "Coimbatore", 0.95),
        ("BUY-1004", "Chennai Metro Produce Hub", "Export Aggregator", "Arvind Krishnan", "+91 98400 99112", "Chennai", 0.89),
    ]
    buyer_map: Dict[str, Buyer] = {}
    for code, name, btype, contact, phone, loc, rel in demo_buyers_spec:
        b = db.query(Buyer).filter(Buyer.buyer_code == code).first()
        if not b:
            b = Buyer(
                buyer_code=code,
                name=name,
                buyer_type=btype,
                contact_person=contact,
                phone=phone,
                location=loc,
                reliability_score=rel,
            )
            db.add(b)
            db.flush()
        buyer_map[code] = b

    demo_reqs_spec = [
        ("REQ-DEMO-TOM-1", "BUY-1003", "Tomatoes", 1000.0, "Coimbatore", 34.5, "Grade A", 2),
        ("REQ-DEMO-TOM-2", "BUY-1001", "Tomatoes", 1000.0, "Madurai", 30.0, "Grade A", 1),
        ("REQ-DEMO-TOM-3", "BUY-1002", "Tomatoes", 1000.0, "Trichy", 32.0, "Grade A", 2),
        ("REQ-DEMO-TOM-4", "BUY-1004", "Tomatoes", 1000.0, "Chennai", 36.0, "Grade A", 3),
    ]
    for rcode, bcode, crop, qty, loc, price, qual, days_ahead in demo_reqs_spec:
        req = db.query(BuyerRequest).filter(BuyerRequest.request_code == rcode).first()
        if req:
            req.required_qty_kg = qty
            req.offered_price_per_kg = price
            req.delivery_deadline = date.today() + timedelta(days=days_ahead)
            req.status = "open"
            req.is_demo_record = True
        else:
            req = BuyerRequest(
                request_code=rcode,
                buyer_id=buyer_map[bcode].id,
                required_crop=crop,
                required_qty_kg=qty,
                preferred_location=loc,
                offered_price_per_kg=price,
                required_quality=qual,
                delivery_deadline=date.today() + timedelta(days=days_ahead),
                status="open",
                is_demo_record=True,
            )
            db.add(req)
    db.flush()

    # Make sure at least the core Madurai/Dindigul vehicles are available for demo reset
    for v in db.query(TransportVehicle).all():
        if v.availability_status == "unavailable" or v.vehicle_code in ("VEH-101", "VEH-102", "VEH-103"):
            v.availability_status = "available"

    # 3. Upsert Ravi's 1,000 kg Tomato Lot safely
    lot = db.query(ProduceInventory).filter(ProduceInventory.lot_code == "LOT-DEMO-TOMATO-1000").first()
    if lot:
        # Clean previous demo matches/recommendations/deliveries tied to this lot so it's fresh
        db.query(BuyerMatch).filter(BuyerMatch.inventory_id == lot.id).delete()
        db.query(QualityAssessment).filter(QualityAssessment.inventory_id == lot.id).delete()
        db.query(DeliveryAssignment).filter(DeliveryAssignment.inventory_id == lot.id).delete()
        db.query(AIRecommendation).filter(AIRecommendation.inventory_id == lot.id).delete()
        lot.farmer_id = ravi.id
        lot.crop_name = "Tomatoes"
        lot.crop_type = "Vegetable"
        lot.available_qty_kg = 1000.0
        lot.harvest_date = date.today()
        lot.location = "Madurai"
        lot.quality_grade = "Grade A"
        lot.expected_price_per_kg = 29.0
        lot.storage_temp_c = 28.0
        lot.humidity_pct = 75.0
        lot.transport_delay_hours = 3.0
        lot.storage_condition = "Ambient Shed"
        lot.status = "available"
        lot.is_demo_record = True
    else:
        lot = ProduceInventory(
            lot_code="LOT-DEMO-TOMATO-1000",
            farmer_id=ravi.id,
            crop_name="Tomatoes",
            crop_type="Vegetable",
            available_qty_kg=1000.0,
            harvest_date=date.today(),
            location="Madurai",
            quality_grade="Grade A",
            expected_price_per_kg=29.0,
            storage_temp_c=28.0,
            humidity_pct=75.0,
            transport_delay_hours=3.0,
            storage_condition="Ambient Shed",
            status="available",
            is_demo_record=True,
        )
        db.add(lot)
    db.commit()
    db.refresh(lot)

    # 4. Run Quality & Spoilage Assessment
    import json
    risk = evaluate_spoilage_risk(
        crop_name=lot.crop_name,
        harvest_date=lot.harvest_date,
        quantity_kg=lot.available_qty_kg,
        storage_temp_c=lot.storage_temp_c,
        humidity_pct=lot.humidity_pct,
        transport_delay_hours=lot.transport_delay_hours,
        quality_condition="Good",
        storage_condition=lot.storage_condition,
    )
    qa = QualityAssessment(
        inventory_id=lot.id,
        crop_name=lot.crop_name,
        harvest_date=lot.harvest_date,
        quantity_kg=lot.available_qty_kg,
        storage_temp_c=lot.storage_temp_c,
        humidity_pct=lot.humidity_pct,
        transport_delay_hours=lot.transport_delay_hours,
        quality_condition="Good",
        storage_condition=lot.storage_condition,
        risk_score=risk["risk_score"],
        risk_category=risk["risk_category"],
        handling_priority=risk["handling_priority"],
        factors_json=json.dumps(risk["factors"]),
        suggested_action=risk["suggested_action"],
        model_layer_note=risk["model_layer_note"],
    )
    db.add(qa)
    db.commit()

    # 5. Orchestrate full AI recommendation (matching + logistics + storage)
    rec = generate_orchestrated_decision(
        db,
        inventory=lot,
        module_source="Demo Scenario (1,000 kg Tomatoes)",
        is_demo=True,
    )
    supp = json.loads(rec.supporting_data_json)
    top_match = supp.get("top_match")

    # Also preview logistics plan (without locking vehicle until human approves, or preview)
    logistics_preview = (
        create_delivery_plan(
            db,
            inventory=lot,
            destination=top_match["buyer_location"],
            buyer_request_id=top_match["buyer_request_id"],
            assign=False,
        )
        if top_match
        else {}
    )
    storage_recs = recommend_storage_for_inventory(db, lot)

    log_activity(
        db,
        actor="Demo Runner",
        module="End-to-End Demo",
        action="Tomato Scenario Initialized",
        details="Loaded Ravi's 1,000 kg Madurai Tomatoes (28°C, 75% RH), computed spoilage risk, ranked 4 buyers, and generated AI action plan.",
        severity="info",
    )

    return {
        "scenario_title": "Madurai 1,000 kg Tomatoes — Predictive & Adaptive Coordination",
        "farmer": {
            "id": ravi.id,
            "farmer_code": ravi.farmer_code,
            "name": ravi.name,
            "location": f"{ravi.village}, {ravi.district}, {ravi.state}",
        },
        "inventory": {
            "id": lot.id,
            "lot_code": lot.lot_code,
            "crop_name": lot.crop_name,
            "available_qty_kg": lot.available_qty_kg,
            "quality_grade": lot.quality_grade,
            "storage_temp_c": lot.storage_temp_c,
            "humidity_pct": lot.humidity_pct,
            "storage_condition": lot.storage_condition,
            "harvest_date": lot.harvest_date.isoformat(),
        },
        "quality_assessment": risk,
        "buyer_matches": supp.get("candidate_matches", []),
        "logistics_preview": logistics_preview,
        "storage_recommendations": storage_recs[:3],
        "recommendation": {
            "id": rec.id,
            "recommendation_code": rec.recommendation_code,
            "situation_summary": rec.situation_summary,
            "detected_issue": rec.detected_issue,
            "recommended_action": rec.recommended_action,
            "expected_benefit": rec.expected_benefit,
            "priority": rec.priority,
            "reasoning": rec.reasoning,
            "approval_status": rec.approval_status,
        },
    }


def run_demo_buyer_cancellation(db: Session) -> Dict[str, Any]:
    """Trigger Step 9-11 of the demo: cancel top buyer for Ravi's 1,000 kg tomatoes and adapt."""
    lot = db.query(ProduceInventory).filter(ProduceInventory.lot_code == "LOT-DEMO-TOMATO-1000").first()
    if not lot:
        reset_and_run_tomato_demo(db)
        lot = db.query(ProduceInventory).filter(ProduceInventory.lot_code == "LOT-DEMO-TOMATO-1000").first()

    result = simulate_buyer_cancellation(
        db,
        inventory_id=lot.id,
        reason="Buyer cancelled order due to unexpected cold-room dock congestion",
    )
    if "error" in result:
        return result

    rec = result["updated_recommendation"]
    import json
    supp = json.loads(rec.supporting_data_json)
    return {
        "previous_buyer": result["previous_buyer"],
        "change_explanation": result["change_explanation"],
        "updated_matches": supp.get("candidate_matches", []),
        "recommended_vehicle": supp.get("recommended_vehicle"),
        "recommended_storage": supp.get("recommended_storage"),
        "updated_recommendation": {
            "id": rec.id,
            "recommendation_code": rec.recommendation_code,
            "situation_summary": rec.situation_summary,
            "detected_issue": rec.detected_issue,
            "recommended_action": rec.recommended_action,
            "expected_benefit": rec.expected_benefit,
            "priority": rec.priority,
            "reasoning": rec.reasoning,
            "approval_status": rec.approval_status,
        },
    }


def run_demo_vehicle_unavailability(db: Session) -> Dict[str, Any]:
    """Simulate vehicle unavailability for Ravi's 1,000 kg tomato delivery and reassign dynamically."""
    import json

    lot = db.query(ProduceInventory).filter(ProduceInventory.lot_code == "LOT-DEMO-TOMATO-1000").first()
    if not lot:
        reset_and_run_tomato_demo(db)
        lot = db.query(ProduceInventory).filter(ProduceInventory.lot_code == "LOT-DEMO-TOMATO-1000").first()

    # Determine current recommended buyer destination from latest recommendation
    latest_rec = (
        db.query(AIRecommendation)
        .filter(
            AIRecommendation.inventory_id == lot.id,
            AIRecommendation.approval_status.in_(["pending", "approved"]),
        )
        .order_by(AIRecommendation.id.desc())
        .first()
    )
    destination = "Trichy"
    buyer_request_id = None
    buyer_name = "Current Matched Buyer"
    if latest_rec:
        try:
            supp = json.loads(latest_rec.supporting_data_json)
            top_match = supp.get("top_match")
            if top_match:
                destination = top_match.get("buyer_location", destination)
                buyer_request_id = top_match.get("buyer_request_id")
                buyer_name = top_match.get("buyer_name", buyer_name)
        except Exception:
            pass

    # Find or create an active delivery assignment for this lot to disrupt
    assignment = (
        db.query(DeliveryAssignment)
        .filter(
            DeliveryAssignment.inventory_id == lot.id,
            DeliveryAssignment.status.in_(["planned", "in_transit"]),
        )
        .order_by(DeliveryAssignment.id.desc())
        .first()
    )
    if not assignment:
        plan_res = create_delivery_plan(
            db,
            inventory=lot,
            destination=destination,
            buyer_request_id=buyer_request_id,
            assign=True,
        )
        if "error" in plan_res:
            return plan_res
        assignment = plan_res["assignment"]

    disruption = simulate_vehicle_disruption(
        db,
        assignment_id=assignment.id,
        reason="Primary carrier reported cooling compressor fault prior to dispatch (Simulated Demo Event)",
    )
    if "error" in disruption:
        return disruption

    return {
        "destination": assignment.destination,
        "buyer_name": buyer_name,
        "assignment_code": assignment.assignment_code,
        **disruption,
    }
