from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from typing import Optional

from sqlalchemy import BigInteger, Boolean, CheckConstraint, Date, DateTime, ForeignKey, Index, Integer, Numeric, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class Sale(Base):
    __tablename__ = "sales"
    __table_args__ = (
        CheckConstraint("jumlah > 0", name="ck_sales_jumlah_pos"),
        CheckConstraint("harga_satuan >= 0", name="ck_sales_harga_nonneg"),
        Index("ix_sales_product_tanggal", "product_id", "tanggal"),
        Index("ix_sales_tanggal", "tanggal"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    invoice_no: Mapped[str] = mapped_column(String(30), unique=True, nullable=False)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id", ondelete="RESTRICT"), nullable=False, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    tanggal: Mapped[date] = mapped_column(Date, nullable=False)
    jumlah: Mapped[int] = mapped_column(Integer, nullable=False)
    harga_satuan: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    total_harga: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    is_promo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    keterangan: Mapped[Optional[str]] = mapped_column(String(255))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    product = relationship("Product")
    user = relationship("User")
