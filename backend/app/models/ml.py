from __future__ import annotations

from datetime import date, datetime
from typing import Any, Dict, Optional

from sqlalchemy import (
    BigInteger,
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    LargeBinary,
    Numeric,
    String,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class ModelRun(Base):
    __tablename__ = "model_runs"
    __table_args__ = (
        Index("uq_model_runs_active", "is_active", unique=True, postgresql_where=text("is_active = true")),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    model_name: Mapped[str] = mapped_column(String(40), nullable=False)
    model_version: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    model_path: Mapped[Optional[str]] = mapped_column(String(255))
    # Artefak model (joblib) disimpan di database agar tetap ada di hosting tanpa penyimpanan permanen
    artifact: Mapped[Optional[bytes]] = mapped_column(LargeBinary)
    training_rows: Mapped[int] = mapped_column(Integer, nullable=False)
    date_range_start: Mapped[Optional[date]] = mapped_column(Date)
    date_range_end: Mapped[Optional[date]] = mapped_column(Date)
    features: Mapped[Optional[Dict[str, Any]]] = mapped_column(JSONB)
    hyperparams: Mapped[Optional[Dict[str, Any]]] = mapped_column(JSONB)
    metrics: Mapped[Optional[Dict[str, Any]]] = mapped_column(JSONB)
    duration_seconds: Mapped[Optional[float]] = mapped_column(Numeric(10, 2))
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    trained_by: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    trained_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    trainer = relationship("User")


class Prediction(Base):
    __tablename__ = "predictions"
    __table_args__ = (
        UniqueConstraint("model_run_id", "product_id", "forecast_date", name="uq_prediction_run_product_date"),
        Index("ix_predictions_product_date", "product_id", "forecast_date"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    model_run_id: Mapped[int] = mapped_column(ForeignKey("model_runs.id", ondelete="CASCADE"), nullable=False, index=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"), nullable=False, index=True)
    forecast_date: Mapped[date] = mapped_column(Date, nullable=False)
    predicted_qty: Mapped[float] = mapped_column(Numeric(10, 2), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    product = relationship("Product")
    model_run = relationship("ModelRun")
