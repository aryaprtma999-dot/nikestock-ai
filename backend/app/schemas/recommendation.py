from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field


class RecommendationOut(BaseModel):
    id: int
    product_id: int
    product_name: str
    product_sku: str
    kategori: str
    model_version: Optional[str] = None
    periode_hari: int
    prediksi_permintaan: float
    prediksi_lead_time: float
    safety_stock: float
    reorder_point: float
    stok_saat_ini: int
    stok_on_order: int
    rekomendasi_qty: int
    estimasi_biaya: float
    urgensi: str
    status: str
    catatan: Optional[str] = None
    alasan: str
    diputuskan_oleh_name: Optional[str] = None
    diputuskan_pada: Optional[datetime] = None
    dibuat_pada: datetime


class RejectRequest(BaseModel):
    catatan: Optional[str] = Field(default=None, max_length=255)


class GenerateResponse(BaseModel):
    created: int
    expired: int
    model_version: str
