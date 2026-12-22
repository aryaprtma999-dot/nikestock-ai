from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field, model_validator

from app.models.stock import MovementType


class StockMovementCreate(BaseModel):
    product_id: int
    tipe: MovementType
    jumlah: int = Field(description="Positif untuk masuk/keluar/penjualan; bertanda untuk penyesuaian")
    catatan: Optional[str] = Field(default=None, max_length=255)

    @model_validator(mode="after")
    def validate_jumlah(self) -> "StockMovementCreate":
        if self.tipe == MovementType.penyesuaian:
            if self.jumlah == 0:
                raise ValueError("Jumlah penyesuaian tidak boleh 0")
        elif self.jumlah <= 0:
            raise ValueError("Jumlah harus lebih dari 0")
        return self


class StockMovementOut(BaseModel):
    id: int
    product_id: int
    product_name: str
    product_sku: str
    tipe: MovementType
    jumlah: int
    stok_sebelum: int
    stok_sesudah: int
    referensi_tipe: Optional[str] = None
    referensi_id: Optional[int] = None
    catatan: Optional[str] = None
    created_by: int
    created_by_name: str
    created_at: datetime
