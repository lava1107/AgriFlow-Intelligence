"""Harvest Intelligence Engine.

Tracks expected agricultural supply, compares against active buyer demand,
and runs a Scikit-learn baseline regression forecast (clearly labeled illustrative)
when sufficient harvest history exists.
"""

from datetime import date, timedelta
from typing import Any, Dict, List, Optional
import numpy as np
import pandas as pd
from sklearn.linear_model import Ridge
from sqlalchemy.orm import Session
from app.models.entities import BuyerRequest, Crop, HarvestRecord, ProduceInventory


def compute_harvest_intelligence(db: Session, farmer_id: Optional[int] = None) -> Dict[str, Any]:
    crop_q = db.query(Crop)
    harvest_q = db.query(HarvestRecord)
    inv_q = db.query(ProduceInventory).filter(ProduceInventory.status.in_(["available", "matched", "in_storage"]))
    if farmer_id is not None:
        crop_q = crop_q.filter(Crop.farmer_id == farmer_id)
        harvest_q = harvest_q.filter(HarvestRecord.farmer_id == farmer_id)
        inv_q = inv_q.filter(ProduceInventory.farmer_id == farmer_id)

    crops = crop_q.all()
    harvests = harvest_q.all()
    inventory = inv_q.all()
    open_requests = db.query(BuyerRequest).filter(BuyerRequest.status.in_(["open", "matched"])).all()

    # Aggregate crop-wise supply & demand
    crop_map: Dict[str, Dict[str, Any]] = {}

    def _ensure(name: str):
        key = name.strip().title()
        if key not in crop_map:
            crop_map[key] = {
                "crop_name": key,
                "expected_harvest_kg": 0.0,
                "current_available_kg": 0.0,
                "total_supply_kg": 0.0,
                "buyer_demand_kg": 0.0,
                "imbalance_kg": 0.0,
                "status": "Balanced",
                "urgent_attention": False,
                "next_harvest_date": None,
                "locations": set(),
            }
        return crop_map[key]

    for c in crops:
        entry = _ensure(c.crop_name)
        entry["expected_harvest_kg"] += float(c.estimated_harvest_qty_kg or 0.0)
        entry["locations"].add(c.location)
        if entry["next_harvest_date"] is None or c.expected_harvest_date < entry["next_harvest_date"]:
            entry["next_harvest_date"] = c.expected_harvest_date

    for inv in inventory:
        entry = _ensure(inv.crop_name)
        entry["current_available_kg"] += float(inv.available_qty_kg or 0.0)
        entry["locations"].add(inv.location)

    for req in open_requests:
        entry = _ensure(req.required_crop)
        entry["buyer_demand_kg"] += float(req.required_qty_kg or 0.0)

    # Scikit-learn baseline yield/supply trend estimation on historical harvest records
    ml_forecasts: Dict[str, Dict[str, Any]] = {}
    if len(harvests) >= 4:
        df = pd.DataFrame(
            [
                {
                    "crop_name": h.crop_name.strip().title(),
                    "month": h.harvest_date.month,
                    "day_of_year": h.harvest_date.timetuple().tm_yday,
                    "qty": float(h.quantity_kg),
                }
                for h in harvests
            ]
        )
        for crop_name, grp in df.groupby("crop_name"):
            if len(grp) >= 3:
                X = grp[["month", "day_of_year"]].values
                y = grp["qty"].values
                model = Ridge(alpha=1.0)
                model.fit(X, y)
                next_month = (date.today() + timedelta(days=14)).month
                next_doy = (date.today() + timedelta(days=14)).timetuple().tm_yday
                pred = max(0.0, float(model.predict(np.array([[next_month, next_doy]]))[0]))
                std_ratio = float(np.std(y) / max(np.mean(y), 1.0))
                conf = round(float(np.clip(0.85 - std_ratio * 0.4, 0.45, 0.88)), 2)
                ml_forecasts[crop_name] = {
                    "predicted_lot_kg": round(pred, 1),
                    "confidence": conf,
                    "method": "Scikit-learn Ridge Regression (Baseline / Illustrative)",
                    "sample_count": int(len(grp)),
                }

    crop_summaries: List[Dict[str, Any]] = []
    alerts: List[Dict[str, Any]] = []

    for key, item in sorted(crop_map.items()):
        total_supply = item["expected_harvest_kg"] + item["current_available_kg"]
        demand = item["buyer_demand_kg"]
        imbalance = total_supply - demand

        if demand == 0 and total_supply > 0:
            bal_status = "Potential Surplus"
            urgent = total_supply >= 800
        elif imbalance > max(250.0, demand * 0.25):
            bal_status = "Potential Surplus"
            urgent = True
        elif imbalance < -max(150.0, demand * 0.20):
            bal_status = "Potential Shortage"
            urgent = True
        else:
            bal_status = "Balanced"
            urgent = False

        forecast = ml_forecasts.get(
            key,
            {
                "predicted_lot_kg": round(total_supply / max(1, len(item["locations"])), 1),
                "confidence": None,
                "method": "Direct Sum Baseline (Insufficient historical rows for ML validation)",
                "sample_count": 0,
            },
        )

        record = {
            "crop_name": key,
            "expected_harvest_kg": round(item["expected_harvest_kg"], 1),
            "current_available_kg": round(item["current_available_kg"], 1),
            "total_supply_kg": round(total_supply, 1),
            "buyer_demand_kg": round(demand, 1),
            "imbalance_kg": round(imbalance, 1),
            "status": bal_status,
            "urgent_attention": urgent,
            "next_harvest_date": item["next_harvest_date"].isoformat() if item["next_harvest_date"] else None,
            "locations": sorted(list(item["locations"])),
            "forecast": forecast,
        }
        crop_summaries.append(record)

        if urgent:
            alerts.append(
                {
                    "crop_name": key,
                    "alert_type": bal_status,
                    "imbalance_kg": round(imbalance, 1),
                    "message": (
                        f"{key}: {bal_status} of {abs(imbalance):.0f} kg "
                        f"(Supply {total_supply:.0f} kg vs Buyer Demand {demand:.0f} kg)."
                    ),
                }
            )

    upcoming_harvests = [
        {
            "id": c.id,
            "crop_name": c.crop_name,
            "crop_type": c.crop_type,
            "farmer_id": c.farmer_id,
            "farmer_name": c.farmer.name if c.farmer else "Unknown",
            "location": c.location,
            "expected_harvest_date": c.expected_harvest_date.isoformat(),
            "estimated_harvest_qty_kg": c.estimated_harvest_qty_kg,
            "current_available_qty_kg": c.current_available_qty_kg,
            "status": c.status,
        }
        for c in sorted(crops, key=lambda x: x.expected_harvest_date)
    ]

    return {
        "disclaimer": "Supply forecasts combine recorded farmer commitments with illustrative baseline models; validate before commercial contracts.",
        "crop_summaries": crop_summaries,
        "upcoming_harvests": upcoming_harvests,
        "alerts": alerts,
    }
