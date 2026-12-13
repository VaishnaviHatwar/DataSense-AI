
import os
import logging
from io import BytesIO
from typing import TypedDict
from datetime import datetime, timedelta, timezone

import pandas as pd
import numpy as np
import jwt

from dotenv import load_dotenv
from google import genai

from fastapi import (
    FastAPI,
    UploadFile,
    File,
    HTTPException,
    Depends,
    status
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import OAuth2PasswordBearer

from sqlalchemy.orm import Session
from sqlalchemy import inspect, text
from sqlalchemy.exc import IntegrityError

from pydantic import BaseModel, Field

from pwdlib import PasswordHash

from sklearn.ensemble import IsolationForest

from langgraph.graph import StateGraph, START, END

from database import engine, SessionLocal, Base
from models import AnalysisHistory, User


# ==========================================
# ENVIRONMENT AND CONFIGURATION
# ==========================================

load_dotenv(
    dotenv_path=os.path.join(os.path.dirname(__file__), ".env")
)

logging.basicConfig(level=logging.INFO)

# Create database tables.
Base.metadata.create_all(bind=engine)

# Migrate existing SQLite database if user_id is missing.
inspector = inspect(engine)

if inspector.has_table("analysis_history"):
    existing_columns = [
        column["name"]
        for column in inspector.get_columns("analysis_history")
    ]

    if "user_id" not in existing_columns:
        with engine.begin() as connection:
            connection.execute(
                text(
                    "ALTER TABLE analysis_history "
                    "ADD COLUMN user_id INTEGER"
                )
            )

        logging.info(
            "Database migration completed: user_id column added."
        )


app = FastAPI(
    title="DataSense AI",
    description="AI-Powered Data Quality Monitoring Platform",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
allow_origins=[
    "http://localhost:5173",
    "https://datasense-ai-frontend.onrender.com"
],    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ==========================================
# AUTHENTICATION CONFIGURATION
# ==========================================

SECRET_KEY = os.getenv("JWT_SECRET_KEY")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24

password_hash = PasswordHash.recommended()

oauth2_scheme = OAuth2PasswordBearer(
    tokenUrl="/login"
)


def get_secret_key():

    if not SECRET_KEY:
        raise HTTPException(
            status_code=500,
            detail="JWT_SECRET_KEY is not configured."
        )

    return SECRET_KEY


def hash_password(password: str) -> str:

    return password_hash.hash(password)


def verify_password(
    plain_password: str,
    hashed_password: str
) -> bool:

    return password_hash.verify(
        plain_password,
        hashed_password
    )


def create_access_token(user_id: int) -> str:

    secret = get_secret_key()

    expire = (
        datetime.now(timezone.utc)
        + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    )

    payload = {
        "sub": str(user_id),
        "exp": expire
    }

    return jwt.encode(
        payload,
        secret,
        algorithm=ALGORITHM
    )


# ==========================================
# REQUEST MODELS
# ==========================================

class RegisterRequest(BaseModel):

    name: str = Field(min_length=2, max_length=100)
    email: str = Field(min_length=5, max_length=255)
    password: str = Field(min_length=8, max_length=128)


class LoginRequest(BaseModel):

    email: str
    password: str


# ==========================================
# DATABASE SESSION
# ==========================================

def get_db():

    db = SessionLocal()

    try:
        yield db

    finally:
        db.close()


# ==========================================
# CURRENT USER AUTHENTICATION
# ==========================================

def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db)
):

    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or expired authentication token.",
        headers={"WWW-Authenticate": "Bearer"}
    )

    try:

        payload = jwt.decode(
            token,
            get_secret_key(),
            algorithms=[ALGORITHM]
        )

        user_id = payload.get("sub")

        if user_id is None:
            raise credentials_exception

        user_id = int(user_id)

    except (jwt.InvalidTokenError, ValueError, TypeError):
        raise credentials_exception

    user = (
        db.query(User)
        .filter(User.id == user_id)
        .first()
    )

    if user is None:
        raise credentials_exception

    return user


# ==========================================
# REGISTRATION ENDPOINT
# ==========================================

@app.post("/register", status_code=status.HTTP_201_CREATED)
def register_user(
    request: RegisterRequest,
    db: Session = Depends(get_db)
):

    name = request.name.strip()
    email = request.email.strip().lower()
    password = request.password

    if len(name) < 2:
        raise HTTPException(
            status_code=400,
            detail="Please enter a valid name."
        )

    if (
        "@" not in email
        or "." not in email.split("@")[-1]
        or " " in email
    ):
        raise HTTPException(
            status_code=400,
            detail="Please enter a valid email address."
        )

    existing_user = (
        db.query(User)
        .filter(User.email == email)
        .first()
    )

    if existing_user:
        raise HTTPException(
            status_code=409,
            detail="An account with this email already exists."
        )

    user = User(
        name=name,
        email=email,
        hashed_password=hash_password(password)
    )

    try:

        db.add(user)
        db.commit()
        db.refresh(user)

    except IntegrityError:

        db.rollback()

        raise HTTPException(
            status_code=409,
            detail="An account with this email already exists."
        )

    return {
        "message": "Account created successfully.",
        "user": {
            "id": user.id,
            "name": user.name,
            "email": user.email
        }
    }


# ==========================================
# LOGIN ENDPOINT
# ==========================================

@app.post("/login")
def login_user(
    request: LoginRequest,
    db: Session = Depends(get_db)
):

    email = request.email.strip().lower()

    user = (
        db.query(User)
        .filter(User.email == email)
        .first()
    )

    if (
        not user
        or not verify_password(
            request.password,
            user.hashed_password
        )
    ):
        raise HTTPException(
            status_code=401,
            detail="Incorrect email or password."
        )

    access_token = create_access_token(user.id)

    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
            "id": user.id,
            "name": user.name,
            "email": user.email
        }
    }


# ==========================================
# CURRENT USER ENDPOINT
# ==========================================

@app.get("/me")
def get_user_profile(
    current_user: User = Depends(get_current_user)
):

    return {
        "id": current_user.id,
        "name": current_user.name,
        "email": current_user.email
    }


# ==========================================
# GEMINI HELPER FUNCTION
# ==========================================

def call_gemini(prompt: str) -> str:

    api_key = os.getenv("GEMINI_API_KEY")

    if not api_key:
        raise ValueError(
            "Gemini API key is not configured."
        )

    client = genai.Client(api_key=api_key)

    model_name = os.getenv(
        "GEMINI_MODEL",
        "gemini-3.8-flash"
    )

    response = client.models.generate_content(
        model=model_name,
        contents=prompt
    )

    if not response.text:
        raise ValueError(
            "Gemini returned an empty response."
        )

    return response.text


# ==========================================
# LANGGRAPH STATE
# ==========================================

class RecommendationState(TypedDict):

    prompt: str
    assessment: str
    issue_analysis: str
    recommendations: str


# ==========================================
# NODE 1: DATA ASSESSMENT
# ==========================================

def data_assessment_node(state: RecommendationState):

    prompt = f"""
    You are a professional Data Quality Assessment Assistant.

    Evaluate the overall quality of the dataset using only
    the information provided below.

    Dataset Analysis Results:

    {state["prompt"]}

    Provide:
    1. Overall dataset quality assessment.
    2. Interpretation of the quality score.
    3. Dataset size and integrity observations.

    Do not invent statistics or assume information
    that is not provided.
    Keep the assessment concise and professional.
    """

    assessment = call_gemini(prompt)

    logging.info(
        "LangGraph: Data assessment completed."
    )

    return {
        "assessment": assessment
    }


# ==========================================
# NODE 2: DATA QUALITY ISSUE ANALYSIS
# ==========================================

def issue_analysis_node(state: RecommendationState):

    prompt = f"""
    You are a Data Quality Issue Analysis Assistant.

    Analyse the dataset results and the initial assessment.

    Dataset Analysis Results:

    {state["prompt"]}

    Initial Data Assessment:

    {state["assessment"]}

    Identify and explain:
    1. Missing value issues.
    2. Duplicate records.
    3. Detected anomalies.
    4. Column-level data quality concerns.

    Only report issues supported by the supplied results.
    Do not invent column names, statistics, or findings.

    Keep the analysis structured and concise.
    """

    issue_analysis = call_gemini(prompt)

    logging.info(
        "LangGraph: Issue analysis completed."
    )

    return {
        "issue_analysis": issue_analysis
    }


# ==========================================
# NODE 3: ACTIONABLE RECOMMENDATIONS
# ==========================================

def recommendation_node(state: RecommendationState):

    prompt = f"""
    You are a Professional Data Quality Recommendation Assistant.

    Generate practical recommendations using the following
    information.

    Dataset Analysis Results:

    {state["prompt"]}

    Overall Assessment:

    {state["assessment"]}

    Identified Data Quality Issues:

    {state["issue_analysis"]}

    Provide the following sections:

    1. Overall Dataset Quality Assessment
    2. Important Data Quality Issues
    3. Specific Actionable Recommendations
    4. Suggested Improvements

    Include practical suggestions for:
    - Handling missing values.
    - Removing duplicate records.
    - Correcting data types where appropriate.
    - Improving future data validation.

    Important rules:
    - Do not invent dataset statistics.
    - Do not claim that an issue exists unless supported
      by the supplied analysis.
    - Distinguish detected facts from suggested actions.
    - Keep recommendations practical and professional.

    Return a clearly structured response.
    """

    recommendations = call_gemini(prompt)

    logging.info(
        "LangGraph: Recommendations generated."
    )

    return {
        "recommendations": recommendations
    }


# ==========================================
# BUILD THREE-NODE LANGGRAPH WORKFLOW
# ==========================================

def build_recommendation_graph():

    workflow = StateGraph(RecommendationState)

    workflow.add_node(
        "data_assessment",
        data_assessment_node
    )

    workflow.add_node(
        "issue_analysis",
        issue_analysis_node
    )

    workflow.add_node(
        "recommendations",
        recommendation_node
    )

    workflow.add_edge(
        START,
        "data_assessment"
    )

    workflow.add_edge(
        "data_assessment",
        "issue_analysis"
    )

    workflow.add_edge(
        "issue_analysis",
        "recommendations"
    )

    workflow.add_edge(
        "recommendations",
        END
    )

    return workflow.compile()


recommendation_graph = build_recommendation_graph()


# ==========================================
# HOME ENDPOINT
# ==========================================

@app.get("/")
def home():

    return {
        "message": "Welcome to DataSense AI!",
        "status": "Backend is running successfully"
    }


# ==========================================
# HEALTH CHECK ENDPOINT
# ==========================================

@app.get("/health")
def health_check():

    return {
        "status": "healthy"
    }


# ==========================================
# DATASET ANALYSIS ENDPOINT
# ==========================================

@app.post("/analyze")
async def analyze_dataset(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    if not file.filename or not file.filename.lower().endswith(".csv"):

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

                anomaly_count = int(
                    (predictions == -1).sum()
                )

        # Quality score calculation
        missing_percentage = (
            total_missing / total_cells
        ) * 100

        duplicate_percentage = (
            duplicate_count / total_rows
        ) * 100

        anomaly_percentage = (
            anomaly_count / total_rows
        ) * 100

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
                "missing_values": int(
                    df[column].isnull().sum()
                ),
                "unique_values": int(
                    df[column].nunique()
                )
            })

        # Save analysis results for the logged-in user
        history = AnalysisHistory(
            filename=file.filename,
            user_id=current_user.id,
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

    except Exception:

        db.rollback()

        logging.exception(
            "Dataset analysis failed."
        )

        raise HTTPException(
            status_code=400,
            detail="Unable to analyse CSV file."
        )


# ==========================================
# ANALYSIS HISTORY ENDPOINT
# ==========================================

@app.get("/history")
def get_analysis_history(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    history_records = (
        db.query(AnalysisHistory)
        .filter(
            AnalysisHistory.user_id == current_user.id
        )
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


# ==========================================
# GEMINI + LANGGRAPH AI RECOMMENDATIONS
# ==========================================

@app.get("/ai-recommendations/{analysis_id}")
def generate_ai_recommendations(
    analysis_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    if not os.getenv("GEMINI_API_KEY"):

        raise HTTPException(
            status_code=500,
            detail="Gemini API key is not configured."
        )

    # Only retrieve the logged-in user's analysis
    record = (
        db.query(AnalysisHistory)
        .filter(
            AnalysisHistory.id == analysis_id,
            AnalysisHistory.user_id == current_user.id
        )
        .first()
    )

    if not record:

        raise HTTPException(
            status_code=404,
            detail="Analysis record not found."
        )

    prompt = f"""
    Filename: {record.filename}

    Total Rows: {record.total_rows}
    Total Columns: {record.total_columns}
    Total Cells: {record.total_cells}

    Quality Score: {record.quality_score}

    Missing Values: {record.missing_values}
    Duplicate Rows: {record.duplicate_rows}
    Anomalies Detected: {record.anomalies_detected}

    Missing Value Details:
    {record.missing_value_details}

    Column Profiles:
    {record.column_profiles}
    """

    try:

        result = recommendation_graph.invoke({

            "prompt": prompt,

            "assessment": "",

            "issue_analysis": "",

            "recommendations": ""

        })

        if not result["recommendations"]:

            raise HTTPException(
                status_code=502,
                detail="Gemini returned an empty response."
            )

        logging.info(
            "LangGraph workflow completed for analysis ID %s",
            analysis_id
        )

        return {
            "analysis_id": analysis_id,
            "ai_recommendations": result["recommendations"]
        }

    except HTTPException:
        raise

    except Exception:

        logging.exception(
            "LangGraph recommendation workflow failed."
        )

        raise HTTPException(
            status_code=502,
            detail="Unable to generate AI recommendations."
        )
