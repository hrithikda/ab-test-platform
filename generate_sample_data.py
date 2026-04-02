import pandas as pd
import numpy as np

np.random.seed(42)
n = 5000

variants = np.random.choice(["control", "treatment_a", "treatment_b"], size=n, p=[0.40, 0.30, 0.30])

base_conversion = {"control": 0.12, "treatment_a": 0.15, "treatment_b": 0.13}
base_revenue = {"control": 48.0, "treatment_a": 54.5, "treatment_b": 50.2}
base_session = {"control": 3.8, "treatment_a": 4.1, "treatment_b": 3.9}

converted = np.array([np.random.binomial(1, base_conversion[v]) for v in variants])
revenue = np.array([
    np.random.exponential(base_revenue[v]) if converted[i] else 0.0
    for i, v in enumerate(variants)
])
session_duration = np.array([
    max(0, np.random.normal(base_session[v], 1.5))
    for v in variants
])

user_ids = [f"user_{i:05d}" for i in range(n)]
timestamps = pd.date_range("2024-01-01", periods=n, freq="10min")

df = pd.DataFrame({
    "user_id": user_ids,
    "timestamp": timestamps.strftime("%Y-%m-%d %H:%M:%S"),
    "variant": variants,
    "converted": converted,
    "revenue": np.round(revenue, 2),
    "session_duration_min": np.round(session_duration, 2),
    "page_views": np.random.poisson(4.2, n),
    "device": np.random.choice(["mobile", "desktop", "tablet"], size=n, p=[0.55, 0.38, 0.07]),
    "country": np.random.choice(["US", "UK", "CA", "AU", "DE"], size=n, p=[0.52, 0.18, 0.14, 0.10, 0.06])
})

df.to_csv("data/sample_experiment.csv", index=False)
print(f"Generated {n} rows")
print(df.groupby("variant")[["converted", "revenue", "session_duration_min"]].mean().round(4))