"""Evaluate trained prototype ML models on illustrative sample datasets."""

import os
import joblib
import pandas as pd
from sklearn.metrics import accuracy_score, mean_absolute_error

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def evaluate():
    spoilage_path = os.path.join(BASE_DIR, "models", "spoilage_risk_model.joblib")
    if os.path.exists(spoilage_path):
        bundle = joblib.load(spoilage_path)
        df = pd.read_csv(os.path.join(BASE_DIR, "datasets", "spoilage_risk_sample.csv"))
        preds = bundle["model"].predict(df[bundle["features"]])
        acc = accuracy_score(df["risk_label"], preds)
        print(f"Spoilage Classifier (illustrative dataset) accuracy: {acc:.2%}")
    else:
        print("Spoilage model not trained yet. Run ml/training/train_spoilage_model.py")

    harvest_path = os.path.join(BASE_DIR, "models", "harvest_yield_model.joblib")
    if os.path.exists(harvest_path):
        bundle = joblib.load(harvest_path)
        df = pd.read_csv(os.path.join(BASE_DIR, "datasets", "harvest_yield_sample.csv"))
        preds = bundle["model"].predict(df[bundle["features"]])
        mae = mean_absolute_error(df["yield_kg"], preds)
        print(f"Harvest Baseline Regressor (illustrative dataset) MAE: {mae:.1f} kg")


if __name__ == "__main__":
    evaluate()
