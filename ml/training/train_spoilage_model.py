"""Train illustrative Scikit-learn RandomForest classifier for spoilage risk auxiliary scoring."""

import os
import joblib
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_PATH = os.path.join(BASE_DIR, "datasets", "spoilage_risk_sample.csv")
MODEL_DIR = os.path.join(BASE_DIR, "models")
MODEL_PATH = os.path.join(MODEL_DIR, "spoilage_risk_model.joblib")


def train():
    df = pd.read_csv(DATA_PATH)
    features = [
        "perishability",
        "storage_temp_c",
        "humidity_pct",
        "transport_delay_hours",
        "age_days",
        "is_cold_storage",
    ]
    X = df[features]
    y = df["risk_label"]

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.25, random_state=42, stratify=y
    )
    clf = RandomForestClassifier(n_estimators=80, max_depth=5, random_state=42)
    clf.fit(X_train, y_train)

    preds = clf.predict(X_test)
    print("Illustrative Spoilage Model Evaluation (Synthetic Sample Dataset):")
    print(classification_report(y_test, preds, zero_division=0))

    os.makedirs(MODEL_DIR, exist_ok=True)
    joblib.dump({"model": clf, "features": features}, MODEL_PATH)
    print(f"Saved model bundle to {MODEL_PATH}")


if __name__ == "__main__":
    train()
