"""Train illustrative Scikit-learn Ridge baseline model for crop yield estimation."""

import os
import joblib
import pandas as pd
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_PATH = os.path.join(BASE_DIR, "datasets", "harvest_yield_sample.csv")
MODEL_DIR = os.path.join(BASE_DIR, "models")
MODEL_PATH = os.path.join(MODEL_DIR, "harvest_yield_model.joblib")


def train():
    df = pd.read_csv(DATA_PATH)
    X = df[["month", "area_acres", "rainfall_mm", "temp_c"]]
    y = df["yield_kg"]

    model = Ridge(alpha=1.0)
    model.fit(X, y)
    preds = model.predict(X)
    mae = mean_absolute_error(y, preds)
    print(f"Illustrative Harvest Baseline Ridge MAE: {mae:.1f} kg (in-sample synthetic data)")

    os.makedirs(MODEL_DIR, exist_ok=True)
    joblib.dump({"model": model, "features": list(X.columns)}, MODEL_PATH)
    print(f"Saved harvest model to {MODEL_PATH}")


if __name__ == "__main__":
    train()
