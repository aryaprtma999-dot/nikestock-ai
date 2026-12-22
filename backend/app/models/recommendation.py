from __future__ import annotations

import enum
from datetime import datetime
from decimal import Decimal
from typing import Optional

from sqlalchemy import (
    BigInteger,
    DateTime,
    Enum as SAEnum,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class UrgencyLevel(str, enum.Enum):
    kritis = "kritis"
    tinggi = "tinggi"
    sedang = "sedang"
    rendah = "rendah"


class RecommendationStatus(str, enum.Enum):
    menunggu = "menunggu"
    disetujui = "disetujui"
    ditolak = "ditolak"
    diterima = "diterima"
    kedaluwarsa = "kedaluwarsa"


class RestockRecommendation(Base):
    __tablename__ = "restock_recommendations"
    __table_args__ = (
        Index(
            "uq_pending_recommendation_per_product",
            "product_id",
            unique=True,
            postgresql_where=text("status = 'menunggu'"),
        ),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id", ondelete="RESTRICT"), nullable=False, index=True)
    model_run_id: Mapped[Optional[int]] = mapped_column(ForeignKey("model_runs.id", ondelete="SET NULL"))
    periode_hari: Mapped[int] = mapped_column(Integer, nullable=False)
    prediksi_permintaan: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    prediksi_lead_time: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=0)
    safety_stock: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    reorder_point: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    stok_saat_ini: Mapped[int] = mapped_column(Integer, nullable=False)
    stok_on_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    rekomendasi_qty: Mapped[int] = mapped_column(Integer, nullable=False)
    estimasi_biaya: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    urgensi: Mapped[UrgencyLevel] = mapped_column(SAEnum(UrgencyLevel, name="urgency_level"), nullable=False)
    status: Mapped[RecommendationStatus] = mapped_column(
        SAEnum(RecommendationStatus, name="recommendation_status"),
        nullable=False,
        default=RecommendationStatus.menunggu,
        server_default="menunggu",
    )
    catatan: Mapped[Optional[str]] = mapped_column(String(255))
    diputuskan_oleh: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    diputuskan_pada: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    dibuat_pada: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    product = relationship("Product")
    model_run = relationship("ModelRun")
    decision_user = relationship("User")
