from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional
import pandas as pd
import numpy as np

from db import get_db, Experiment, TestType, ExperimentStatus
from engine import (
    test_proportions, test_continuous, test_multivariant,
    power_analysis_proportions, power_analysis_continuous,
    sequential_test_sprt
)

router = APIRouter(prefix="/stats", tags=["stats"])


class PowerRequest(BaseModel):
    test_type: str
    baseline_rate: Optional[float] = None
    baseline_mean: Optional[float] = None
    baseline_std: Optional[float] = None
    mde: float
    alpha: float = 0.05
    power: float = 0.80


@router.post("/power")
def run_power_analysis(req: PowerRequest):
    if req.test_type == "proportions":
        if req.baseline_rate is None:
            raise HTTPException(status_code=400, detail="baseline_rate required for proportions test")
        return power_analysis_proportions(req.baseline_rate, req.mde, req.alpha, req.power)
    else:
        if req.baseline_mean is None or req.baseline_std is None:
            raise HTTPException(status_code=400, detail="baseline_mean and baseline_std required for continuous test")
        return power_analysis_continuous(req.baseline_mean, req.baseline_std, req.mde, req.alpha, req.power)


@router.post("/run/{experiment_id}")
def run_analysis(experiment_id: str, db: Session = Depends(get_db)):
    exp = db.query(Experiment).filter(Experiment.id == experiment_id).first()
    if not exp:
        raise HTTPException(status_code=404, detail="Experiment not found")
    if not exp.sample_data:
        raise HTTPException(status_code=400, detail="No data uploaded for this experiment")

    records = exp.sample_data.get("records", [])
    df = pd.DataFrame(records)

    metric_col = exp.metric_column
    variant_col = exp.variant_column
    control = exp.control_variant
    alpha = exp.alpha
    power = exp.power

    if metric_col not in df.columns:
        raise HTTPException(status_code=400, detail=f"Column '{metric_col}' not found in data")
    if variant_col not in df.columns:
        raise HTTPException(status_code=400, detail=f"Column '{variant_col}' not found in data")

    df[metric_col] = pd.to_numeric(df[metric_col], errors="coerce")
    df = df.dropna(subset=[metric_col, variant_col])

    variants = df[variant_col].unique().tolist()
    treatment_variants = [v for v in variants if str(v) != str(control)]
    is_proportion = set(df[metric_col].dropna().unique()).issubset({0, 1, 0.0, 1.0})

    results = {
        "test_type": exp.test_type,
        "metric_column": metric_col,
        "variant_column": variant_col,
        "control": control,
        "alpha": alpha,
        "is_proportion": is_proportion,
        "variants": variants,
        "n_total": len(df),
        "per_variant": {}
    }

    for v in variants:
        group = df[df[variant_col] == v][metric_col]
        results["per_variant"][str(v)] = {
            "n": int(len(group)),
            "mean": round(float(group.mean()), 6),
            "std": round(float(group.std()), 6),
            "conversion_rate": round(float(group.mean()), 6) if is_proportion else None
        }

    if exp.test_type == TestType.sequential:
        if len(treatment_variants) != 1:
            raise HTTPException(status_code=400, detail="Sequential test requires exactly one treatment variant")
        treatment = str(treatment_variants[0])
        control_data = df[df[variant_col] == control][metric_col]
        treatment_data = df[df[variant_col] == treatment][metric_col]
        results["sequential"] = sequential_test_sprt(
            df, metric_col, variant_col, str(control), treatment, alpha, power, is_proportion
        )
        if is_proportion:
            results["pairwise"] = [{"control": str(control), "treatment": treatment, **test_proportions(control_data, treatment_data, alpha)}]
        else:
            results["pairwise"] = [{"control": str(control), "treatment": treatment, **test_continuous(control_data, treatment_data, alpha)}]

    elif exp.test_type == TestType.multivariant or len(treatment_variants) > 1:
        results["multivariant"] = test_multivariant(df, metric_col, variant_col, str(control), alpha, is_proportion)
        results["pairwise"] = results["multivariant"].get("pairwise", [])

    else:
        treatment = str(treatment_variants[0]) if treatment_variants else None
        if not treatment:
            raise HTTPException(status_code=400, detail="No treatment variant found")
        control_data = df[df[variant_col] == str(control)][metric_col]
        treatment_data = df[df[variant_col] == treatment][metric_col]
        if is_proportion or exp.test_type == TestType.proportions:
            result = test_proportions(control_data, treatment_data, alpha)
        else:
            result = test_continuous(control_data, treatment_data, alpha)
        results["pairwise"] = [{"control": str(control), "treatment": treatment, **result}]

    if is_proportion:
        baseline_rate = results["per_variant"].get(str(control), {}).get("mean", 0.05)
        results["power_analysis"] = power_analysis_proportions(baseline_rate, 0.02, alpha, power)
    else:
        baseline_mean = results["per_variant"].get(str(control), {}).get("mean", 1.0)
        baseline_std = results["per_variant"].get(str(control), {}).get("std", 1.0) or 1.0
        results["power_analysis"] = power_analysis_continuous(baseline_mean, baseline_std, baseline_std * 0.1, alpha, power)

    exp.results = results
    exp.status = ExperimentStatus.completed
    db.commit()
    return results


@router.get("/results/{experiment_id}")
def get_results(experiment_id: str, db: Session = Depends(get_db)):
    exp = db.query(Experiment).filter(Experiment.id == experiment_id).first()
    if not exp:
        raise HTTPException(status_code=404, detail="Experiment not found")
    if not exp.results:
        raise HTTPException(status_code=404, detail="No results yet. Run the analysis first.")
    return exp.results