"""Quality and Spoilage Risk Intelligence Engine.

Uses transparent condition-based agricultural rules and optionally integrates
a trained Scikit-learn model (when available in ml/models/) as an auxiliary layer.
"""

import json
import os
from datetime import date
from typing import Any, Dict, List, Optional, Tuple
import joblib
import numpy as np

# Crop sensitivity profile (illustrative prototype thresholds)
CROP_PROFILES: Dict[str, Dict[str, Any]] = {
    "tomatoes": {"perishability": 1.30, "ideal_temp_max": 15.0, "ideal_humidity": (80, 90)},
    "spinach": {"perishability": 1.35, "ideal_temp_max": 10.0, "ideal_humidity": (85, 95)},
    "bananas": {"perishability": 1.20, "ideal_temp_max": 16.0, "ideal_humidity": (80, 90)},
    "mangoes": {"perishability": 1.15, "ideal_temp_max": 16.0, "ideal_humidity": (80, 90)},
    "okra": {"perishability": 1.20, "ideal_temp_max": 14.0, "ideal_humidity": (85, 92)},
    "brinjal": {"perishability": 1.10, "ideal_temp_max": 14.0, "ideal_humidity": (85, 92)},
    "onions": {"perishability": 0.65, "ideal_temp_max": 28.0, "ideal_humidity": (60, 75)},
    "potatoes": {"perishability": 0.70, "ideal_temp_max": 18.0, "ideal_humidity": (80, 90)},
    "turmeric": {"perishability": 0.45, "ideal_temp_max": 30.0, "ideal_humidity": (55, 70)},
}

_ML_MODEL_CACHE = None


def _load_optional_ml_model():
    global _ML_MODEL_CACHE
    if _ML_MODEL_CACHE is not None:
        return _ML_MODEL_CACHE
    candidate = os.path.abspath(
        os.path.join(
            os.path.dirname(__file__), "..", "..", "..", "ml", "models", "spoilage_risk_model.joblib"
        )
    )
    if os.path.exists(candidate):
        try:
            _ML_MODEL_CACHE = joblib.load(candidate)
            return _ML_MODEL_CACHE
        except Exception:
            return None
    return None


def evaluate_spoilage_risk(
    crop_name: str,
    harvest_date: date,
    quantity_kg: float,
    storage_temp_c: float,
    humidity_pct: float,
    transport_delay_hours: float = 0.0,
    quality_condition: str = "Good",
    storage_condition: str = "Ambient Shed",
) -> Dict[str, Any]:
    """Compute transparent spoilage risk score (0-100), category, factors, and action."""
    key = crop_name.strip().lower()
    profile = CROP_PROFILES.get(
        key, {"perishability": 1.0, "ideal_temp_max": 18.0, "ideal_humidity": (70, 85)}
    )
    perish = profile["perishability"]
    ideal_temp_max = profile["ideal_temp_max"]
    hum_low, hum_high = profile["ideal_humidity"]

    score = 10.0  # Baseline inherent biological decay
    factors: List[str] = []

    # 1. Temperature stress
    temp_excess = max(0.0, storage_temp_c - ideal_temp_max)
    if temp_excess > 0:
        temp_pts = min(32.0, temp_excess * 1.9 * perish)
        score += temp_pts
        factors.append(
            f"Elevated storage temperature ({storage_temp_c:.1f}°C vs recommended <= {ideal_temp_max:.0f}°C for {crop_name}) adds +{temp_pts:.1f} risk points"
        )
    elif storage_temp_c < 2.0 and key in ("tomatoes", "bananas", "mangoes", "okra"):
        score += 12.0
        factors.append(
            f"Chilling injury risk at {storage_temp_c:.1f}°C for tropical/warm-season crop {crop_name} (+12.0 pts)"
        )

    # 2. Humidity & condensation/moisture stress
    if humidity_pct > hum_high:
        hum_pts = min(14.0, (humidity_pct - hum_high) * 0.9 * perish)
        score += hum_pts
        factors.append(f"High humidity ({humidity_pct:.0f}%) accelerates fungal/rot pressure (+{hum_pts:.1f} pts)")
    elif humidity_pct < hum_low - 15:
        hum_pts = min(10.0, (hum_low - 15 - humidity_pct) * 0.45)
        score += hum_pts
        factors.append(f"Low humidity ({humidity_pct:.0f}%) increases moisture loss/wilting (+{hum_pts:.1f} pts)")
    elif storage_temp_c >= 25.0 and humidity_pct >= 72.0:
        # Warm + humid synergy
        score += 9.0
        factors.append(
            f"Warm-humid combination ({storage_temp_c:.0f}°C, {humidity_pct:.0f}% RH) accelerates respiration (+9.0 pts)"
        )

    # 3. Days since harvest
    days_since_harvest = max(0, (date.today() - harvest_date).days)
    if days_since_harvest > 0:
        age_pts = min(22.0, days_since_harvest * 4.5 * perish)
        score += age_pts
        factors.append(f"{days_since_harvest} day(s) elapsed post-harvest (+{age_pts:.1f} pts)")

    # 4. Transportation delay
    if transport_delay_hours > 0:
        delay_pts = min(26.0, transport_delay_hours * 3.2 * perish)
        score += delay_pts
        factors.append(f"Transportation delay of {transport_delay_hours:.1f} hrs (+{delay_pts:.1f} pts)")

    # 5. Physical quality condition
    q_norm = quality_condition.strip().lower()
    if q_norm == "moderate":
        score += 12.0
        factors.append("Moderate initial physical condition reduces handling buffer (+12.0 pts)")
    elif q_norm in ("bruised", "damaged", "poor"):
        score += 24.0
        factors.append("Physical bruising/surface damage accelerates microbial spoilage (+24.0 pts)")

    # 6. Storage infrastructure
    s_norm = storage_condition.strip().lower()
    if "cold" in s_norm or "controlled" in s_norm:
        score -= 10.0
        factors.append("Cold / controlled storage mitigates thermal degradation (-10.0 pts)")
    elif "ambient" in s_norm:
        score += 10.0
        factors.append("Unrefrigerated ambient shed exposes produce to heat (+10.0 pts)")
    elif "open" in s_norm or "sun" in s_norm:
        score += 22.0
        factors.append("Open/unshaded storage causes severe heat and UV stress (+22.0 pts)")

    rule_score = float(np.clip(round(score, 1), 0.0, 100.0))

    # Optional Scikit-learn auxiliary layer
    ml_bundle = _load_optional_ml_model()
    model_note = "Rule-based agricultural scoring engine (illustrative prototype risk index; not a laboratory shelf-life test)."
    final_score = rule_score

    if ml_bundle is not None:
        try:
            clf = ml_bundle["model"]
            is_cold = 1.0 if ("cold" in s_norm or "controlled" in s_norm) else 0.0
            import pandas as pd
            feature_cols = ml_bundle.get("features") or [
                "perishability",
                "storage_temp_c",
                "humidity_pct",
                "transport_delay_hours",
                "age_days",
                "is_cold_storage",
            ]
            X = pd.DataFrame(
                [[perish, storage_temp_c, humidity_pct, transport_delay_hours, days_since_harvest, is_cold]],
                columns=feature_cols,
            )
            probs = clf.predict_proba(X)[0]
            # Expect classes sorted or mapped to risk weight [15, 50, 85]
            classes = list(clf.classes_)
            weight_map = {"Low": 18.0, "Medium": 52.0, "High": 86.0}
            ml_score = sum(float(p) * weight_map.get(str(c), 50.0) for c, p in zip(classes, probs))
            final_score = round(0.70 * rule_score + 0.30 * ml_score, 1)
            model_note = (
                f"Hybrid score: 70% transparent agricultural rules ({rule_score}) + "
                f"30% Scikit-learn classifier layer ({ml_score:.1f}). Not a laboratory shelf-life measurement."
            )
        except Exception:
            pass

    if final_score >= 65.0:
        category = "High"
        priority = "Immediate"
        action = (
            f"Prioritize immediate dispatch of {quantity_kg:.0f} kg {crop_name} to nearest verified buyer "
            f"via refrigerated/insulated transport, or transfer immediately to Cold Storage (10–15°C)."
        )
    elif final_score >= 38.0:
        category = "Medium"
        priority = "High"
        action = (
            f"Schedule dispatch within 24 hours for {quantity_kg:.0f} kg {crop_name}. "
            f"Move out of {storage_condition} into pre-cooled or ventilated storage if buyer pickup is delayed."
        )
    else:
        category = "Low"
        priority = "Standard"
        action = (
            f"Conditions are currently stable for {quantity_kg:.0f} kg {crop_name}. "
            f"Proceed with standard buyer matching and periodic temperature monitoring."
        )

    if not factors:
        factors.append("Storage temperature, humidity, and transit conditions are within acceptable baseline bounds.")

    return {
        "risk_score": final_score,
        "risk_category": category,
        "handling_priority": priority,
        "factors": factors,
        "suggested_action": action,
        "model_layer_note": model_note,
    }
