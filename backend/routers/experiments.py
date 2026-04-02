from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from sqlalchemy.orm import Session
from typing import Optional
from datetime import datetime
import uuid
import pandas as pd
import numpy as np
import io

from db import get_db, Experiment, TestType, ExperimentStatus

router = APIRouter(prefix="/experiments", tags=["experiments"])


@router.get("")
def list_experiments(db: Session = Depends(get_db)):
    experiments = db.query(Experiment).order_by(Experiment.created_at.desc()).all()
    return [
        {
            "id": e.id,
            "name": e.name,
            "description": e.description,
            "test_type": e.test_type,
            "status": e.status,
            "metric_column": e.metric_column,
            "variant_column": e.variant_column,
            "control_variant": e.control_variant,
            "alpha": e.alpha,
            "power": e.power,
            "created_at": e.created_at.isoformat() if e.created_at else None,
            "has_results": e.results is not None
        }
        for e in experiments
    ]


@router.post("")
async def create_experiment(
    name: str = Form(...),
    description: str = Form(""),
    test_type: str = Form(...),
    metric_column: str = Form(...),
    variant_column: str = Form(...),
    control_variant: str = Form(...),
    alpha: float = Form(0.05),
    power: float = Form(0.80),
    file: UploadFile = File(...),
    db: Session = Depends(get_db)
):
    contents = await file.read()
    df = pd.read_csv(io.BytesIO(contents))
    sample = df.head(5000).replace({np.nan: None}).to_dict(orient="records")
    exp = Experiment(
        id=str(uuid.uuid4()),
        name=name,
        description=description,
        test_type=TestType(test_type),
        metric_column=metric_column,
        variant_column=variant_column,
        control_variant=control_variant,
        alpha=alpha,
        power=power,
        status=ExperimentStatus.running,
        sample_data={
            "records": sample,
            "total_rows": len(df),
            "columns": df.columns.tolist()
        }
    )
    db.add(exp)
    db.commit()
    db.refresh(exp)
    return {"id": exp.id, "message": "Experiment created"}


@router.get("/{experiment_id}")
def get_experiment(experiment_id: str, db: Session = Depends(get_db)):
    exp = db.query(Experiment).filter(Experiment.id == experiment_id).first()
    if not exp:
        raise HTTPException(status_code=404, detail="Experiment not found")
    return {
        "id": exp.id,
        "name": exp.name,
        "description": exp.description,
        "test_type": exp.test_type,
        "status": exp.status,
        "metric_column": exp.metric_column,
        "variant_column": exp.variant_column,
        "control_variant": exp.control_variant,
        "alpha": exp.alpha,
        "power": exp.power,
        "created_at": exp.created_at.isoformat() if exp.created_at else None,
        "results": exp.results,
        "sample_data": exp.sample_data
    }


@router.delete("/{experiment_id}")
def delete_experiment(experiment_id: str, db: Session = Depends(get_db)):
    exp = db.query(Experiment).filter(Experiment.id == experiment_id).first()
    if not exp:
        raise HTTPException(status_code=404, detail="Experiment not found")
    db.delete(exp)
    db.commit()
    return {"message": "Deleted"}