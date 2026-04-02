from fastapi import APIRouter, UploadFile, File, HTTPException
import pandas as pd
import numpy as np
import io

router = APIRouter(prefix="/upload", tags=["upload"])


@router.post("/preview")
async def preview_csv(file: UploadFile = File(...)):
    if not file.filename.endswith(".csv"):
        raise HTTPException(status_code=400, detail="Only CSV files are supported")
    contents = await file.read()
    try:
        df = pd.read_csv(io.BytesIO(contents))
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Could not parse CSV: {str(e)}")
    if len(df) > 100000:
        raise HTTPException(status_code=400, detail="File too large. Max 100,000 rows.")
    columns = []
    for col in df.columns:
        unique_vals = df[col].dropna().unique().tolist()
        is_binary = set(unique_vals).issubset({0, 1, 0.0, 1.0, True, False})
        columns.append({
            "name": col,
            "dtype": str(df[col].dtype),
            "unique_count": int(df[col].nunique()),
            "null_count": int(df[col].isnull().sum()),
            "sample_values": [str(v) for v in unique_vals[:8]],
            "likely_metric": bool(df[col].dtype in ["float64", "int64"] and not is_binary),
            "likely_variant": bool(df[col].nunique() <= 10 and df[col].dtype == object),
            "likely_binary_metric": bool(is_binary)
        })
    return {
        "filename": file.filename,
        "rows": len(df),
        "columns": columns,
        "preview": df.head(5).replace({np.nan: None}).to_dict(orient="records")
    }


@router.post("/validate")
async def validate_config(
    file: UploadFile = File(...),
    metric_column: str = "",
    variant_column: str = "",
    control_variant: str = ""
):
    contents = await file.read()
    df = pd.read_csv(io.BytesIO(contents))
    errors = []
    warnings = []
    if metric_column not in df.columns:
        errors.append(f"Metric column '{metric_column}' not found in CSV")
    if variant_column not in df.columns:
        errors.append(f"Variant column '{variant_column}' not found in CSV")
    if errors:
        return {"valid": False, "errors": errors, "warnings": warnings}
    if control_variant not in df[variant_column].unique():
        errors.append(f"Control variant '{control_variant}' not found in variant column")
    variant_counts = df[variant_column].value_counts().to_dict()
    total = sum(variant_counts.values())
    for v, count in variant_counts.items():
        pct = count / total
        if pct < 0.05:
            warnings.append(f"Variant '{v}' has very few samples ({count}, {pct:.1%})")
    null_pct = df[metric_column].isnull().mean()
    if null_pct > 0.1:
        warnings.append(f"Metric column has {null_pct:.1%} missing values")
    return {
        "valid": len(errors) == 0,
        "errors": errors,
        "warnings": warnings,
        "variant_counts": {str(k): int(v) for k, v in variant_counts.items()},
        "metric_summary": {
            "mean": round(float(df[metric_column].mean()), 6),
            "std": round(float(df[metric_column].std()), 6),
            "min": round(float(df[metric_column].min()), 6),
            "max": round(float(df[metric_column].max()), 6)
        }
    }