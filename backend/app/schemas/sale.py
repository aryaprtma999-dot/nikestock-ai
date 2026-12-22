from datetime import date, datetime
from typing import Optional

from pydantic import BaseModel, Field


class SaleCreate(BaseModel):
    product_id: int
    tanggal: date
    jumlah: int = Field(gt=0, le=100000)
    harga_satuan: Optional[float] = Field(default=None, ge=0)
    is_promo: bool = False
    keterangan: Optional[str] = Field(default=None, max_length=255)


class SaleOut(BaseModel):
    id: int
    invoice_no: str
    product_id: int
    product_name: str
    product_sku: str
    tanggal: date
    jumlah: int
    harga_satuan: float
    total_harga: float
    is_promo: bool
    keterangan: Optional[str] = None
    user_name: str
    created_at: datetime
