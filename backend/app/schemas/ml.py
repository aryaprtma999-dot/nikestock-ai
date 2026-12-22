from datetime import date, datetime
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field


class ModelRunOut(BaseModel):
    id: int
    model_name: str
    model_version: str
    training_rows: int
    date_range_start: Optional[date] = None
    date_range_end: Optional[date] = None
    features: Optional[Dict[str, Any]] = None
    hyperparams: Optional[Dict[str, Any]] = None
    metrics: Optional[Dict[str, Any]] = None
    duration_seconds: Optional[float] = None
    is_active: bool
    trained_by_name: Optional[str] = None
    trained_at: datetime


class TrainRequest(BaseModel):
    pass


class PredictRequest(BaseModel):
    horizon_days: Literal[7, 14, 30] = Field(default=7)


class PredictResponse(BaseModel):
    model_version: str
    model_name: str
    horizon_days: int
    generated_at: datetime
    products_count: int
    recommendations_created: int
    total_predicted_units: float
    skipped_products: List[str] = []


class DailyPoint(BaseModel):
    date: date
    qty: float


class PredictionProductSummary(BaseModel):
    product_id: int
    sku: str
    nama: str
    kategori: str
    stok: int
    total_predicted: float
    avg_daily: float
    daily: List[DailyPoint]
    recommendation_qty: Optional[int] = None
    recommendation_status: Optional[str] = None
    model_version: str


class ForecastDetail(BaseModel):
    product_id: int
    sku: str
    nama: str
    kategori: str
    stok: int
    stok_minimum: int
    lead_time_days: int
    model_version: str
    model_name: str
    horizon_days: int
    history: List[DailyPoint]
    forecast: List[DailyPoint]
    recommendation: Optional[Dict[str, Any]] = None
