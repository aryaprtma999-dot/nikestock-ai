from __future__ import annotations

import enum
from datetime import datetime
from typing import Optional

from sqlalchemy import BigInteger, CheckConstraint, DateTime, Enum as SAEnum, ForeignKey, Index, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class MovementType(str, enum.Enum):
    masuk = "masuk"
    keluar = "keluar"
    penjualan = "penjualan"
    penyesuaian = "penyesuaian"


class StockMovement(Base):
    __tablename__ = "stock_movements"
    __table_args__ = (
        CheckConstraint("jumlah > 0", name="ck_movements_jumlah_pos"),
        Index("ix_movements_product_created", "product_id", "created_at"),
        Index("ix_movements_tipe_created", "tipe", "created_at"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id", ondelete="RESTRICT"), nullable=False, index=True)
    tipe: Mapped[MovementType] = mapped_column(SAEnum(MovementType, name="movement_type"), nullable=False)
    jumlah: Mapped[int] = mapped_column(Integer, nullable=False)
    stok_sebelum: Mapped[int] = mapped_column(Integer, nullable=False)
    stok_sesudah: Mapped[int] = mapped_column(Integer, nullable=False)
    referensi_tipe: Mapped[Optional[str]] = mapped_column(String(30))
    referensi_id: Mapped[Optional[int]] = mapped_column(BigInteger)
    catatan: Mapped[Optional[str]] = mapped_column(String(255))
    created_by: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    product = relationship("Product")
    user = relationship("User")
