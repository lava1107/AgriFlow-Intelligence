"""Role-scoped dashboard analytics service computing metrics strictly from database records."""

import json
from collections import defaultdict
from typing import Any, Dict, List
from sqlalchemy.orm import Session
from app.intelligence.quality_engine import evaluate_spoilage_risk
from app.models.entities import (
    AIRecommendation,
    ActivityLog,
    Buyer,
    BuyerMatch,
    BuyerRequest,
    Crop,
    DeliveryAssignment,
    DisruptionEvent,
    Farmer,
    HarvestRecord,
    ProduceInventory,
    StorageFacility,
    TransportVehicle,
    User,
)


def _format_activities(activities: List[ActivityLog]) -> List[Dict[str, Any]]:
    return [
        {
            "id": a.id,
            "actor": a.actor,
            "module": a.module,
            "action": a.action,
            "details": a.details,
            "severity": a.severity,
            "created_at": a.created_at.isoformat(),
        }
        for a in activities
    ]


def get_dashboard_analytics(db: Session, current_user: User) -> Dict[str, Any]:
    if current_user.role == "farmer":
        return _get_farmer_dashboard(db, current_user)
    if current_user.role == "buyer":
        return _get_buyer_dashboard(db, current_user)
    return _get_admin_dashboard(db)


def _get_admin_dashboard(db: Session) -> Dict[str, Any]:
    farmers = db.query(Farmer).all()
    crops = db.query(Crop).all()
    inventory = db.query(ProduceInventory).all()
    buyer_requests = db.query(BuyerRequest).all()
    facilities = db.query(StorageFacility).all()
    vehicles = db.query(TransportVehicle).all()
    deliveries = db.query(DeliveryAssignment).all()
    recommendations = (
        db.query(AIRecommendation)
        .filter(AIRecommendation.approval_status.in_(["pending", "approved"]))
        .order_by(AIRecommendation.created_at.desc())
        .limit(6)
        .all()
    )
    activities = db.query(ActivityLog).order_by(ActivityLog.created_at.desc()).limit(10).all()
    harvest_records = db.query(HarvestRecord).all()
    disruptions = db.query(DisruptionEvent).order_by(DisruptionEvent.created_at.desc()).limit(5).all()

    active_inventory = [i for i in inventory if i.status in ("available", "matched", "in_storage")]
    total_available_kg = sum(float(i.available_qty_kg) for i in active_inventory)
    expected_harvest_kg = sum(float(c.estimated_harvest_qty_kg) for c in crops)
    active_buyer_requests = [r for r in buyer_requests if r.status in ("open", "matched")]

    risk_counts = {"Low": 0, "Medium": 0, "High": 0}
    high_risk_qty_kg = 0.0
    high_priority_alerts: List[Dict[str, Any]] = []

    for inv in active_inventory:
        r = evaluate_spoilage_risk(
            crop_name=inv.crop_name,
            harvest_date=inv.harvest_date,
            quantity_kg=inv.available_qty_kg,
            storage_temp_c=inv.storage_temp_c,
            humidity_pct=inv.humidity_pct,
            transport_delay_hours=inv.transport_delay_hours,
            quality_condition="Good" if "A" in inv.quality_grade else "Moderate",
            storage_condition=inv.storage_condition,
        )
        cat = r["risk_category"]
        risk_counts[cat] = risk_counts.get(cat, 0) + 1
        if cat == "High":
            high_risk_qty_kg += float(inv.available_qty_kg)
            high_priority_alerts.append(
                {
                    "id": f"risk-{inv.id}",
                    "type": "High Spoilage Risk",
                    "severity": "critical",
                    "title": f"{inv.crop_name} ({inv.available_qty_kg:,.0f} kg) in {inv.location}",
                    "message": f"Risk Score {r['risk_score']}/100 ({inv.storage_temp_c:.0f}°C, {inv.storage_condition}). {r['suggested_action']}",
                }
            )

    for d in disruptions[:2]:
        high_priority_alerts.append(
            {
                "id": f"dis-{d.id}",
                "type": d.event_type.replace("_", " ").title(),
                "severity": "warning",
                "title": d.description,
                "message": d.resolution_summary,
            }
        )

    total_storage_cap = sum(float(f.total_capacity_kg) for f in facilities)
    occupied_storage_cap = sum(float(f.occupied_capacity_kg) for f in facilities)
    available_storage_kg = max(0.0, total_storage_cap - occupied_storage_cap)

    active_vehicles = len([v for v in vehicles if v.availability_status in ("available", "assigned")])
    completed_deliveries = len([d for d in deliveries if d.status == "completed"])

    crop_avail_map = defaultdict(float)
    for inv in active_inventory:
        crop_avail_map[inv.crop_name] += float(inv.available_qty_kg)
    crop_wise_available = [
        {"crop": k, "available_kg": round(v, 1)}
        for k, v in sorted(crop_avail_map.items(), key=lambda x: x[1], reverse=True)
    ]

    harvest_map = defaultdict(float)
    demand_map = defaultdict(float)
    for c in crops:
        harvest_map[c.crop_name] += float(c.estimated_harvest_qty_kg)
    for inv in active_inventory:
        harvest_map[inv.crop_name] += float(inv.available_qty_kg)
    for req in active_buyer_requests:
        demand_map[req.required_crop] += float(req.required_qty_kg)
    all_crops = sorted(set(harvest_map.keys()) | set(demand_map.keys()))
    harvest_vs_demand = [
        {"crop": c, "supply_kg": round(harvest_map[c], 1), "demand_kg": round(demand_map[c], 1)}
        for c in all_crops
    ]

    spoilage_distribution = [
        {"name": "Low Risk", "value": risk_counts["Low"], "color": "#2E7D4F"},
        {"name": "Medium Risk", "value": risk_counts["Medium"], "color": "#F29A38"},
        {"name": "High Risk", "value": risk_counts["High"], "color": "#D9534F"},
    ]

    month_labels = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
    month_num_map = {7: "Jul", 8: "Aug", 9: "Sep", 10: "Oct", 11: "Nov", 12: "Dec"}
    monthly_harvest = defaultdict(float)
    monthly_demand = defaultdict(float)
    for h in harvest_records:
        m = month_num_map.get(h.harvest_date.month)
        if m:
            monthly_harvest[m] += float(h.quantity_kg)
    for r in buyer_requests:
        m = month_num_map.get(r.delivery_deadline.month, "Dec")
        monthly_demand[m] += float(r.required_qty_kg)
    monthly_activity = [
        {"month": m, "harvested_kg": round(monthly_harvest[m], 1), "demand_kg": round(monthly_demand[m], 1)}
        for m in month_labels
    ]

    loc_map = defaultdict(float)
    for inv in active_inventory:
        loc_map[inv.location] += float(inv.available_qty_kg)
    location_distribution = [
        {"location": k, "quantity_kg": round(v, 1)}
        for k, v in sorted(loc_map.items(), key=lambda x: x[1], reverse=True)
    ]

    rec_items = []
    for rec in recommendations:
        try:
            supp = json.loads(rec.supporting_data_json)
        except Exception:
            supp = {}
        rec_items.append(
            {
                "id": rec.id,
                "recommendation_code": rec.recommendation_code,
                "module_source": rec.module_source,
                "situation_summary": rec.situation_summary,
                "detected_issue": rec.detected_issue,
                "recommended_action": rec.recommended_action,
                "expected_benefit": rec.expected_benefit,
                "priority": rec.priority,
                "approval_status": rec.approval_status,
                "top_match": supp.get("top_match"),
            }
        )

    return {
        "role": "admin",
        "kpis": {
            "total_farmers": len(farmers),
            "total_available_produce_kg": round(total_available_kg, 1),
            "expected_harvest_kg": round(expected_harvest_kg, 1),
            "active_buyer_requests": len(active_buyer_requests),
            "high_spoilage_risk_kg": round(high_risk_qty_kg, 1),
            "high_spoilage_lots": risk_counts["High"],
            "available_storage_kg": round(available_storage_kg, 1),
            "total_storage_kg": round(total_storage_cap, 1),
            "active_vehicles": active_vehicles,
            "total_vehicles": len(vehicles),
            "completed_deliveries": completed_deliveries,
            "total_deliveries": len(deliveries),
        },
        "charts": {
            "crop_wise_available": crop_wise_available,
            "harvest_vs_demand": harvest_vs_demand,
            "spoilage_distribution": spoilage_distribution,
            "monthly_activity": monthly_activity,
            "location_distribution": location_distribution,
        },
        "high_priority_alerts": high_priority_alerts[:6],
        "ai_recommendations": rec_items,
        "recent_activities": _format_activities(activities),
    }


def _get_farmer_dashboard(db: Session, current_user: User) -> Dict[str, Any]:
    farmer = db.query(Farmer).filter(Farmer.id == current_user.farmer_id).first()
    if not farmer:
        return {
            "role": "farmer",
            "owner_profile": None,
            "kpis": {
                "my_available_produce_kg": 0.0,
                "my_available_lots": 0,
                "my_expected_harvest_kg": 0.0,
                "my_crop_count": 0,
                "my_active_matches": 0,
                "my_estimated_net_returns": 0.0,
                "my_spoilage_alerts": 0,
                "my_high_risk_kg": 0.0,
                "my_active_deliveries": 0,
                "my_completed_deliveries": 0,
            },
            "charts": {"crop_wise_available": [], "harvest_vs_demand": [], "spoilage_distribution": []},
            "spoilage_alerts": [],
            "top_matches": [],
            "active_deliveries": [],
            "recent_activities": [],
        }

    crops = db.query(Crop).filter(Crop.farmer_id == farmer.id).all()
    inventory = db.query(ProduceInventory).filter(ProduceInventory.farmer_id == farmer.id).all()
    active_inventory = [i for i in inventory if i.status in ("available", "matched", "in_storage")]
    inv_ids = [i.id for i in inventory]

    matches = (
        db.query(BuyerMatch)
        .filter(
            BuyerMatch.inventory_id.in_(inv_ids),
            BuyerMatch.status.in_(["recommended", "pending_confirmation", "accepted"]),
        )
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

    # Best estimated net return per active inventory lot
    best_net_by_lot: Dict[int, float] = {}
    for m in matches:
        if m.status == "accepted" or m.inventory_id not in best_net_by_lot:
            best_net_by_lot[m.inventory_id] = float(m.estimated_net_return)
    est_net_total = sum(best_net_by_lot.values())

    risk_counts = {"Low": 0, "Medium": 0, "High": 0}
    spoilage_alerts: List[Dict[str, Any]] = []
    high_risk_kg = 0.0
    for inv in active_inventory:
        r = evaluate_spoilage_risk(
            crop_name=inv.crop_name,
            harvest_date=inv.harvest_date,
            quantity_kg=inv.available_qty_kg,
            storage_temp_c=inv.storage_temp_c,
            humidity_pct=inv.humidity_pct,
            transport_delay_hours=inv.transport_delay_hours,
            quality_condition="Good" if "A" in inv.quality_grade else "Moderate",
            storage_condition=inv.storage_condition,
        )
        cat = r["risk_category"]
        risk_counts[cat] = risk_counts.get(cat, 0) + 1
        if cat in ("High", "Medium"):
            if cat == "High":
                high_risk_kg += float(inv.available_qty_kg)
            spoilage_alerts.append(
                {
                    "id": f"risk-{inv.id}",
                    "lot_code": inv.lot_code,
                    "crop_name": inv.crop_name,
                    "quantity_kg": inv.available_qty_kg,
                    "risk_score": r["risk_score"],
                    "risk_category": cat,
                    "suggested_action": r["suggested_action"],
                }
            )

    crop_avail_map = defaultdict(float)
    for inv in active_inventory:
        crop_avail_map[inv.crop_name] += float(inv.available_qty_kg)

    harvest_map = defaultdict(float)
    for c in crops:
        harvest_map[c.crop_name] += float(c.estimated_harvest_qty_kg)
    open_reqs = db.query(BuyerRequest).filter(BuyerRequest.status.in_(["open", "matched"])).all()
    demand_map = defaultdict(float)
    for req in open_reqs:
        if req.required_crop in set(harvest_map.keys()) | set(crop_avail_map.keys()):
            demand_map[req.required_crop] += float(req.required_qty_kg)
    my_crops_set = sorted(set(harvest_map.keys()) | set(crop_avail_map.keys()))

    # Scoped activities matching this farmer
    all_acts = db.query(ActivityLog).order_by(ActivityLog.created_at.desc()).limit(60).all()
    lot_codes = {i.lot_code for i in inventory}
    scoped_acts = [
        a
        for a in all_acts
        if farmer.name.lower() in a.actor.lower()
        or farmer.name.lower() in a.details.lower()
        or any(lc in a.details for lc in lot_codes)
    ][:8]

    active_deliveries = [d for d in deliveries if d.status in ("planned", "in_transit", "reassigned")]
    completed_deliveries = [d for d in deliveries if d.status == "completed"]

    return {
        "role": "farmer",
        "owner_profile": {
            "id": farmer.id,
            "farmer_code": farmer.farmer_code,
            "name": farmer.name,
            "location": f"{farmer.village}, {farmer.district}, {farmer.state}",
            "farm_area_acres": farmer.farm_area_acres,
            "main_crops": farmer.main_crops,
        },
        "kpis": {
            "my_available_produce_kg": round(sum(float(i.available_qty_kg) for i in active_inventory), 1),
            "my_available_lots": len(active_inventory),
            "my_expected_harvest_kg": round(sum(float(c.estimated_harvest_qty_kg) for c in crops), 1),
            "my_crop_count": len(crops),
            "my_active_matches": len(matches),
            "my_estimated_net_returns": round(est_net_total, 2),
            "my_spoilage_alerts": len(spoilage_alerts),
            "my_high_risk_kg": round(high_risk_kg, 1),
            "my_active_deliveries": len(active_deliveries),
            "my_completed_deliveries": len(completed_deliveries),
        },
        "charts": {
            "crop_wise_available": [
                {"crop": k, "available_kg": round(v, 1)} for k, v in crop_avail_map.items()
            ],
            "harvest_vs_demand": [
                {
                    "crop": c,
                    "supply_kg": round(harvest_map[c] + crop_avail_map[c], 1),
                    "demand_kg": round(demand_map[c], 1),
                }
                for c in my_crops_set
            ],
            "spoilage_distribution": [
                {"name": "Low Risk", "value": risk_counts["Low"], "color": "#2E7D4F"},
                {"name": "Medium Risk", "value": risk_counts["Medium"], "color": "#F29A38"},
                {"name": "High Risk", "value": risk_counts["High"], "color": "#D9534F"},
            ],
        },
        "spoilage_alerts": spoilage_alerts,
        "top_matches": [
            {
                "id": m.id,
                "inventory_id": m.inventory_id,
                "buyer_name": m.buyer_request.buyer.name if m.buyer_request and m.buyer_request.buyer else "Buyer",
                "buyer_location": m.buyer_request.preferred_location if m.buyer_request else "",
                "crop_name": m.inventory.crop_name if m.inventory else "",
                "matched_qty_kg": m.matched_qty_kg,
                "offered_price_per_kg": m.offered_price_per_kg,
                "estimated_net_return": m.estimated_net_return,
                "match_score": m.match_score,
                "status": m.status,
            }
            for m in matches[:6]
        ],
        "active_deliveries": [
            {
                "id": d.id,
                "assignment_code": d.assignment_code,
                "origin": d.origin,
                "destination": d.destination,
                "assigned_qty_kg": d.assigned_qty_kg,
                "vehicle_number": d.vehicle.vehicle_number if d.vehicle else None,
                "status": d.status,
            }
            for d in deliveries[:6]
        ],
        "recent_activities": _format_activities(scoped_acts),
    }


def _get_buyer_dashboard(db: Session, current_user: User) -> Dict[str, Any]:
    buyer = db.query(Buyer).filter(Buyer.id == current_user.buyer_id).first()
    available_inv = (
        db.query(ProduceInventory)
        .filter(ProduceInventory.status.in_(["available", "matched", "in_storage"]))
        .all()
    )
    total_market_avail_kg = sum(float(i.available_qty_kg) for i in available_inv)

    if not buyer:
        return {
            "role": "buyer",
            "owner_profile": None,
            "kpis": {
                "my_active_requests": 0,
                "available_produce_kg": round(total_market_avail_kg, 1),
                "available_lots_count": len(available_inv),
                "my_confirmed_matches": 0,
                "my_pending_orders": 0,
                "my_active_deliveries": 0,
            },
            "charts": {"crop_wise_available": [], "requests_vs_matched": []},
            "my_matches": [],
            "active_deliveries": [],
            "recent_activities": [],
        }

    my_requests = (
        db.query(BuyerRequest)
        .filter(BuyerRequest.buyer_id == buyer.id)
        .order_by(BuyerRequest.created_at.desc())
        .all()
    )
    my_req_ids = [r.id for r in my_requests]
    active_reqs = [r for r in my_requests if r.status in ("open", "matched")]

    my_matches = (
        db.query(BuyerMatch)
        .filter(BuyerMatch.buyer_request_id.in_(my_req_ids))
        .order_by(BuyerMatch.match_score.desc())
        .all()
        if my_req_ids
        else []
    )
    confirmed_matches = [m for m in my_matches if m.status == "accepted"]
    pending_orders = [m for m in my_matches if m.status in ("recommended", "pending_confirmation")]

    my_deliveries = (
        db.query(DeliveryAssignment)
        .filter(DeliveryAssignment.buyer_request_id.in_(my_req_ids))
        .order_by(DeliveryAssignment.created_at.desc())
        .all()
        if my_req_ids
        else []
    )
    active_deliveries = [d for d in my_deliveries if d.status in ("planned", "in_transit", "reassigned")]

    crop_avail_map = defaultdict(float)
    for inv in available_inv:
        crop_avail_map[inv.crop_name] += float(inv.available_qty_kg)

    req_crop_map = defaultdict(float)
    matched_crop_map = defaultdict(float)
    for r in active_reqs:
        req_crop_map[r.required_crop] += float(r.required_qty_kg)
    for m in my_matches:
        if m.status != "rejected" and m.status != "cancelled" and m.buyer_request:
            matched_crop_map[m.buyer_request.required_crop] += float(m.matched_qty_kg)

    all_acts = db.query(ActivityLog).order_by(ActivityLog.created_at.desc()).limit(60).all()
    req_codes = {r.request_code for r in my_requests}
    scoped_acts = [
        a
        for a in all_acts
        if buyer.name.lower() in a.actor.lower()
        or buyer.name.lower() in a.details.lower()
        or any(rc in a.details for rc in req_codes)
    ][:8]

    return {
        "role": "buyer",
        "owner_profile": {
            "id": buyer.id,
            "buyer_code": buyer.buyer_code,
            "name": buyer.name,
            "buyer_type": buyer.buyer_type,
            "contact_person": buyer.contact_person,
            "location": buyer.location,
        },
        "kpis": {
            "my_active_requests": len(active_reqs),
            "my_requested_kg": round(sum(float(r.required_qty_kg) for r in active_reqs), 1),
            "available_produce_kg": round(total_market_avail_kg, 1),
            "available_lots_count": len(available_inv),
            "my_confirmed_matches": len(confirmed_matches),
            "my_pending_orders": len(pending_orders),
            "my_active_deliveries": len(active_deliveries),
            "my_completed_deliveries": len([d for d in my_deliveries if d.status == "completed"]),
        },
        "charts": {
            "crop_wise_available": [
                {"crop": k, "available_kg": round(v, 1)}
                for k, v in sorted(crop_avail_map.items(), key=lambda x: x[1], reverse=True)
            ],
            "requests_vs_matched": [
                {
                    "crop": c,
                    "requested_kg": round(req_crop_map[c], 1),
                    "matched_kg": round(matched_crop_map[c], 1),
                }
                for c in sorted(set(req_crop_map.keys()) | set(matched_crop_map.keys()))
            ],
        },
        "my_matches": [
            {
                "id": m.id,
                "inventory_id": m.inventory_id,
                "lot_code": m.inventory.lot_code if m.inventory else "",
                "crop_name": m.inventory.crop_name if m.inventory else "",
                "farmer_name": m.inventory.farmer.name if m.inventory and m.inventory.farmer else "Farmer",
                "origin": m.inventory.location if m.inventory else "",
                "matched_qty_kg": m.matched_qty_kg,
                "offered_price_per_kg": m.offered_price_per_kg,
                "estimated_transport_cost": m.estimated_transport_cost,
                "estimated_net_return": m.estimated_net_return,
                "match_score": m.match_score,
                "status": m.status,
            }
            for m in my_matches[:6]
        ],
        "active_deliveries": [
            {
                "id": d.id,
                "assignment_code": d.assignment_code,
                "origin": d.origin,
                "destination": d.destination,
                "assigned_qty_kg": d.assigned_qty_kg,
                "vehicle_number": d.vehicle.vehicle_number if d.vehicle else None,
                "status": d.status,
            }
            for d in my_deliveries[:6]
        ],
        "recent_activities": _format_activities(scoped_acts),
    }
