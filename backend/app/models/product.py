from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import List, Optional

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Integer, Numeric, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class Category(Base):
    __tablename__ = "categories"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    nama: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    deskripsi: Mapped[Optional[str]] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    products: Mapped[List["Product"]] = relationship(back_populates="category")


class Product(Base):
    __tablename__ = "products"
    __table_args__ = (
        CheckConstraint("stok >= 0", name="ck_products_stok_nonneg"),
        CheckConstraint("stok_minimum >= 0", name="ck_products_stok_min_nonneg"),
        CheckConstraint("lead_time_days > 0", name="ck_products_lead_time_pos"),
        CheckConstraint("harga_jual >= 0", name="ck_products_harga_jual_nonneg"),
        CheckConstraint("harga_modal >= 0", name="ck_products_harga_modal_nonneg"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    sku: Mapped[str] = mapped_column(String(30), unique=True, nullable=False, index=True)
    nama: Mapped[str] = mapped_column(String(150), nullable=False, index=True)
    kategori_id: Mapped[int] = mapped_column(ForeignKey("categories.id", ondelete="RESTRICT"), nullable=False, index=True)
    ukuran: Mapped[Optional[str]] = mapped_column(String(10))
    warna: Mapped[Optional[str]] = mapped_column(String(50))
    harga_jual: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    harga_modal: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    stok: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    stok_minimum: Mapped[int] = mapped_column(Integer, nullable=False, default=5, server_default="5")
    lead_time_days: Mapped[int] = mapped_column(Integer, nullable=False, default=7, server_default="7")
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default="true")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    category: Mapped["Category"] = relationship(back_populates="products")

    @property
    def is_low_stock(self) -> bool:
        return self.stok <= self.stok_minimum
