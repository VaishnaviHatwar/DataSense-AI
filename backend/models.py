
from sqlalchemy import Column, Integer, String, Float, DateTime, JSON
from datetime import datetime, timezone

from database import Base


class AnalysisHistory(Base):
    __tablename__ = "analysis_history"

    id = Column(Integer, primary_key=True, index=True)
    filename = Column(String, nullable=False)

    total_rows = Column(Integer, nullable=False)
    total_columns = Column(Integer, nullable=False)
    total_cells = Column(Integer, nullable=False)

    quality_score = Column(Float, nullable=False)
    missing_values = Column(Integer, nullable=False)
    duplicate_rows = Column(Integer, nullable=False)
    anomalies_detected = Column(Integer, nullable=False)

    missing_value_details = Column(JSON)
    column_profiles = Column(JSON)

    created_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc)
    )
