from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field

from app.models.product import Product


class CategoryCreate(BaseModel):
    nama: str = Field(min_length=2, max_length=80)
    deskripsi: Optional[str] = None


class CategoryUpdate(BaseModel):
    nama: Optional[str] = Field(default=None, min_length=2, max_length=80)
    deskripsi: Optional[str] = None


class CategoryOut(BaseModel):
    id: int
    nama: str
    deskripsi: Optional[str] = None
    product_count: int = 0


class ProductCreate(BaseModel):
    sku: str = Field(min_length=2, max_length=30)
    nama: str = Field(min_length=2, max_length=150)
    kategori_id: int
    ukuran: Optional[str] = Field(default=None, max_length=10)
    warna: Optional[str] = Field(default=None, max_length=50)
    harga_jual: float = Field(ge=0)
    harga_modal: float = Field(ge=0)
    stok: int = Field(default=0, ge=0)
    stok_minimum: int = Field(default=5, ge=0)
    lead_time_days: int = Field(default=7, ge=1, le=90)
    is_active: bool = True


class ProductUpdate(BaseModel):
    sku: Optional[str] = Field(default=None, min_length=2, max_length=30)
    nama: Optional[str] = Field(default=None, min_length=2, max_length=150)
    kategori_id: Optional[int] = None
    ukuran: Optional[str] = Field(default=None, max_length=10)
    warna: Optional[str] = Field(default=None, max_length=50)
    harga_jual: Optional[float] = Field(default=None, ge=0)
    harga_modal: Optional[float] = Field(default=None, ge=0)
    stok_minimum: Optional[int] = Field(default=None, ge=0)
    lead_time_days: Optional[int] = Field(default=None, ge=1, le=90)
    is_active: Optional[bool] = None


class ProductOut(BaseModel):
    id: int
    sku: str
    nama: str
    kategori_id: int
    category_name: str
    ukuran: Optional[str] = None
    warna: Optional[str] = None
    harga_jual: float
    harga_modal: float
    stok: int
    stok_minimum: int
    lead_time_days: int
    is_active: bool
    is_low_stock: bool
    created_at: datetime
    updated_at: datetime

    @classmethod
    def from_orm_product(cls, p: Product) -> "ProductOut":
        return cls(
            id=p.id,
            sku=p.sku,
            nama=p.nama,
            kategori_id=p.kategori_id,
            category_name=p.category.nama if p.category else "",
            ukuran=p.ukuran,
            warna=p.warna,
            harga_jual=float(p.harga_jual),
            harga_modal=float(p.harga_modal),
            stok=p.stok,
            stok_minimum=p.stok_minimum,
            lead_time_days=p.lead_time_days,
            is_active=p.is_active,
            is_low_stock=p.stok <= p.stok_minimum,
            created_at=p.created_at,
            updated_at=p.updated_at,
        )
