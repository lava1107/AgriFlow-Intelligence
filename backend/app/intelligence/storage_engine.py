"""Smart Storage Recommendation & Suitability Engine."""

from typing import Any, Dict, List
from sqlalchemy.orm import Session
from app.intelligence.quality_engine import evaluate_spoilage_risk
from app.models.entities import ProduceInventory, StorageFacility
from app.utils.geo_network import compute_shortest_route


def recommend_storage_for_inventory(db: Session, inventory: ProduceInventory) -> List[Dict[str, Any]]:
    facilities = db.query(StorageFacility).all()
    risk = evaluate_spoilage_risk(
        crop_name=inventory.crop_name,
        harvest_date=inventory.harvest_date,
        quantity_kg=inventory.available_qty_kg,
        storage_temp_c=inventory.storage_temp_c,
        humidity_pct=inventory.humidity_pct,
        transport_delay_hours=inventory.transport_delay_hours,
        storage_condition=inventory.storage_condition,
    )
    needs_cold = risk["risk_category"] in ("High", "Medium") or inventory.crop_name.lower() in (
        "tomatoes",
        "spinach",
        "bananas",
        "mangoes",
        "okra",
    )

    recommendations: List[Dict[str, Any]] = []
    for f in facilities:
        available = max(0.0, f.total_capacity_kg - f.occupied_capacity_kg)
        if available < inventory.available_qty_kg:
            continue

        supported_list = [s.strip().lower() for s in f.supported_crops.split(",")]
        crop_supported = (
            inventory.crop_name.strip().lower() in supported_list
            or inventory.crop_type.strip().lower() in supported_list
            or "all vegetables" in supported_list
            or "perishables" in supported_list
        )
        is_cold_type = "cold" in f.storage_type.lower() or "controlled" in f.storage_type.lower()
        route = compute_shortest_route(inventory.location, f.location)
        dist = route["distance_km"]

        score = 50.0
        reasons: List[str] = []
        if crop_supported:
            score += 20.0
            reasons.append(f"Supports {inventory.crop_name} ({f.temp_range_c}, {f.humidity_range_pct} RH)")
        else:
            score -= 12.0
            reasons.append(f"General category storage (verify compatibility for {inventory.crop_name})")

        if needs_cold and is_cold_type:
            score += 22.0
            reasons.append(f"{f.storage_type} addresses {risk['risk_category']} thermal spoilage risk")
        elif needs_cold and not is_cold_type:
            score -= 18.0
            reasons.append("Non-refrigerated storage; not ideal for high-perishability produce")

        if f.condition_status == "Optimal":
            score += 6.0
        elif f.condition_status != "Optimal":
            score -= 15.0
            reasons.append(f"Facility condition alert: {f.condition_status}")

        score -= min(18.0, dist / 20.0)
        reasons.append(f"{dist:.0f} km from {inventory.location}; {available:,.0f} kg free capacity")

        recommendations.append(
            {
                "facility_id": f.id,
                "facility_code": f.facility_code,
                "name": f.name,
                "location": f.location,
                "storage_type": f.storage_type,
                "available_capacity_kg": available,
                "temp_range_c": f.temp_range_c,
                "humidity_range_pct": f.humidity_range_pct,
                "cost_per_ton_day": f.cost_per_ton_day,
                "distance_km": dist,
                "suitability_score": round(max(5.0, min(99.0, score)), 1),
                "is_suitable": score >= 60.0,
                "reasons": reasons,
            }
        )

    recommendations.sort(key=lambda x: x["suitability_score"], reverse=True)
    return recommendations
