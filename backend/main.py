
from fastapi import FastAPI, UploadFile, File, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from io import BytesIO

import pandas as pd
import numpy as np

from sklearn.ensemble import IsolationForest

from database import engine, SessionLocal, Base
from models import AnalysisHistory


# Create database tables
Base.metadata.create_all(bind=engine)


app = FastAPI(
    title="DataSense AI",
    description="AI-Powered Data Quality Monitoring Platform",
    version="1.0.0"
)


# Allow frontend connectivity during development
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Database session dependency
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@app.get("/")
def home():
    return {
        "message": "Welcome to DataSense AI!",
        "status": "Backend is running successfully"
    }


@app.get("/health")
def health_check():
    return {"status": "healthy"}


@app.post("/analyze")
async def analyze_dataset(
    file: UploadFile = File(...),
    db: Session = Depends(get_db)
):

    # Validate file type
    if not file.filename.lower().endswith(".csv"):
        raise HTTPException(
            status_code=400,
            detail="Only CSV files are supported."
        )

    try:
        contents = await file.read()

        if not contents:
            raise HTTPException(
                status_code=400,
                detail="Uploaded file is empty."
            )

        if len(contents) > 10 * 1024 * 1024:
            raise HTTPException(
                status_code=413,
                detail="File size must not exceed 10 MB."
            )

        df = pd.read_csv(BytesIO(contents))

        if df.empty or len(df.columns) == 0:
            raise HTTPException(
                status_code=400,
                detail="Dataset contains no data."
            )

        if len(df.columns) > 1000 or len(df) > 100000:
            raise HTTPException(
                status_code=400,
                detail="Dataset exceeds the supported row or column limit."
            )

        # Dataset information
        total_rows = len(df)
        total_columns = len(df.columns)
        total_cells = total_rows * total_columns

        # Missing value analysis
        missing_values = df.isnull().sum()
        total_missing = int(missing_values.sum())

        missing_details = {
            str(column): int(count)
            for column, count in missing_values.items()
            if count > 0
        }

        # Duplicate row analysis
        duplicate_count = int(df.duplicated().sum())

        # Numerical anomaly detection
        numeric_df = df.select_dtypes(include=np.number)
        anomaly_count = 0

        if len(numeric_df.columns) > 0 and len(numeric_df) >= 10:

            clean_numeric = numeric_df.replace(
                [np.inf, -np.inf], np.nan
            ).dropna()

            if len(clean_numeric) >= 10:

                model = IsolationForest(
                    contamination=0.05,
                    random_state=42
                )

                predictions = model.fit_predict(clean_numeric)
                anomaly_count = int((predictions == -1).sum())

        # Quality score calculation
        missing_percentage = (total_missing / total_cells) * 100
        duplicate_percentage = (duplicate_count / total_rows) * 100
        anomaly_percentage = (anomaly_count / total_rows) * 100

        quality_score = round(
            max(
                0,
                100 - (
                    missing_percentage * 0.4
                    + duplicate_percentage * 0.3
                    + anomaly_percentage * 0.3
                )
            ),
            2
        )

        # Column profiling
        column_details = []

        for column in df.columns:
            column_details.append({
                "column_name": str(column),
                "data_type": str(df[column].dtype),
                "missing_values": int(df[column].isnull().sum()),
                "unique_values": int(df[column].nunique())
            })

        # Save analysis results to database
        history = AnalysisHistory(
            filename=file.filename,
            total_rows=total_rows,
            total_columns=total_columns,
            total_cells=total_cells,
            quality_score=quality_score,
            missing_values=total_missing,
            duplicate_rows=duplicate_count,
            anomalies_detected=anomaly_count,
            missing_value_details=missing_details,
            column_profiles=column_details
        )

        db.add(history)
        db.commit()
        db.refresh(history)

        # Return analysis results
        return {
            "analysis_id": history.id,
            "filename": file.filename,
            "dataset_overview": {
                "total_rows": total_rows,
                "total_columns": total_columns,
                "total_cells": total_cells
            },
            "data_quality": {
                "quality_score": quality_score,
                "missing_values": total_missing,
                "duplicate_rows": duplicate_count,
                "anomalies_detected": anomaly_count
            },
            "missing_value_details": missing_details,
            "column_profiles": column_details
        }

    except HTTPException:
        raise

    except Exception as error:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail=f"Unable to analyse CSV file: {str(error)}"
        )


@app.get("/history")
def get_analysis_history(db: Session = Depends(get_db)):

    history_records = (
        db.query(AnalysisHistory)
        .order_by(AnalysisHistory.id.desc())
        .all()
    )

    return [
        {
            "analysis_id": record.id,
            "filename": record.filename,
            "dataset_overview": {
                "total_rows": record.total_rows,
                "total_columns": record.total_columns,
                "total_cells": record.total_cells
            },
            "data_quality": {
                "quality_score": record.quality_score,
                "missing_values": record.missing_values,
                "duplicate_rows": record.duplicate_rows,
                "anomalies_detected": record.anomalies_detected
            },
            "missing_value_details": record.missing_value_details,
            "column_profiles": record.column_profiles,
            "created_at": record.created_at
        }
        for record in history_records
    ]
