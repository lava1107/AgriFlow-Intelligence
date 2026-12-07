"""Dashboard analytics service computing all metrics strictly from database records."""

import json
from collections import defaultdict
from typing import Any, Dict, List
from sqlalchemy.orm import Session
from app.intelligence.quality_engine import evaluate_spoilage_risk
from app.models.entities import (
    AIRecommendation,
    ActivityLog,
    BuyerRequest,
    Crop,
    DeliveryAssignment,
    DisruptionEvent,
    Farmer,
    HarvestRecord,
    ProduceInventory,
    StorageFacility,
    TransportVehicle,
)


def get_dashboard_analytics(db: Session) -> Dict[str, Any]:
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
    activities = (
        db.query(ActivityLog)
        .order_by(ActivityLog.created_at.desc())
        .limit(10)
        .all()
    )
    harvest_records = db.query(HarvestRecord).all()
    disruptions = db.query(DisruptionEvent).order_by(DisruptionEvent.created_at.desc()).limit(5).all()

    active_inventory = [i for i in inventory if i.status in ("available", "matched", "in_storage")]
    total_available_kg = sum(float(i.available_qty_kg) for i in active_inventory)
    expected_harvest_kg = sum(float(c.estimated_harvest_qty_kg) for c in crops)
    active_buyer_requests = [r for r in buyer_requests if r.status in ("open", "matched")]

    # Evaluate live spoilage risk across active lots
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

    # Chart 1: Crop-wise available quantity
    crop_avail_map = defaultdict(float)
    for inv in active_inventory:
        crop_avail_map[inv.crop_name] += float(inv.available_qty_kg)
    crop_wise_available = [
        {"crop": k, "available_kg": round(v, 1)}
        for k, v in sorted(crop_avail_map.items(), key=lambda x: x[1], reverse=True)
    ]

    # Chart 2: Expected harvest vs buyer demand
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
        {
            "crop": c,
            "supply_kg": round(harvest_map[c], 1),
            "demand_kg": round(demand_map[c], 1),
        }
        for c in all_crops
    ]

    # Chart 3: Spoilage risk distribution
    spoilage_distribution = [
        {"name": "Low Risk", "value": risk_counts["Low"], "color": "#2E7D4F"},
        {"name": "Medium Risk", "value": risk_counts["Medium"], "color": "#F29A38"},
        {"name": "High Risk", "value": risk_counts["High"], "color": "#D9534F"},
    ]

    # Chart 4: Monthly supply-chain activity (derived from harvest_records + deliveries)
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
        {
            "month": m,
            "harvested_kg": round(monthly_harvest[m], 1),
            "demand_kg": round(monthly_demand[m], 1),
        }
        for m in month_labels
    ]

    # Chart 5: Produce distribution by location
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
        "recent_activities": [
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
        ],
    }
