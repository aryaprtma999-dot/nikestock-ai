"""Perhitungan & alur persetujuan rekomendasi restock.

Rumus (lihat docs/01-analisis-kebutuhan.md bagian 7):
  periode H     = horizon prediksi (hari)
  D_H           = total prediksi permintaan selama H hari
  D_LT          = total prediksi selama lead_time_days
  sigma         = standar deviasi penjualan harian 90 hari terakhir sebelum horizon
  SS            = z * sigma * sqrt(LT), z = 1.65 (service level 95%)
  ROP           = D_LT + SS
  tersedia A    = stok + on_order
  Q             = max(0, ceil(D_H + SS - A))
  urgensi       : kritis bila A <= SS; tinggi bila A < ROP; sedang bila Q > 0; rendah bila Q = 0
"""
from __future__ import annotations

import math
from datetime import datetime, timedelta, timezone
from typing import Dict, Optional

import pandas as pd
from fastapi import HTTPException
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session, joinedload

from app.models.ml import Prediction
from app.models.product import Product
from app.models.recommendation import RecommendationStatus, RestockRecommendation, UrgencyLevel
from app.models.sale import Sale
from app.models.stock import MovementType
from app.services.stock_service import apply_movement

Z = 1.65
REVIEW_PERIOD_DAYS = 7


def _daily_sigma(db: Session, product_id: int, first_forecast_date) -> float:
    end = first_forecast_date - timedelta(days=1)
    start = end - timedelta(days=89)
    rows = db.execute(
        select(Sale.tanggal, func.sum(Sale.jumlah))
        .where(Sale.product_id == product_id, Sale.tanggal >= start, Sale.tanggal <= end)
        .group_by(Sale.tanggal)
    ).all()
    if not rows:
        return 0.0
    series = pd.Series({d: float(q) for d, q in rows})
    full_index = pd.date_range(start, end, freq="D").date
    series = series.reindex(full_index, fill_value=0.0)
    if len(series) < 2:
        return 0.0
    return float(series.std(ddof=1))


def _urgency(available: float, safety_stock: float, reorder_point: float, qty: int) -> UrgencyLevel:
    if qty <= 0:
        return UrgencyLevel.rendah
    if available <= safety_stock:
        return UrgencyLevel.kritis
    if available < reorder_point:
        return UrgencyLevel.tinggi
    return UrgencyLevel.sedang


def generate_from_forecast(db: Session, run, forecast_df: pd.DataFrame, expire_pending: bool = True) -> Dict[str, int]:
    """Buat rekomendasi dari DataFrame prediksi [product_id, forecast_date, predicted_qty]. Tidak commit."""
    now = datetime.now(timezone.utc)
    expired = 0
    if expire_pending:
        result = db.execute(
            update(RestockRecommendation)
            .where(RestockRecommendation.status == RecommendationStatus.menunggu)
            .values(status=RecommendationStatus.kedaluwarsa, diputuskan_pada=now)
        )
        expired = int(result.rowcount or 0)

    # on order = total qty rekomendasi disetujui yang belum diterima
    on_order_rows = db.execute(
        select(RestockRecommendation.product_id, func.coalesce(func.sum(RestockRecommendation.rekomendasi_qty), 0))
        .where(RestockRecommendation.status == RecommendationStatus.disetujui)
        .group_by(RestockRecommendation.product_id)
    ).all()
    on_order = {int(pid): int(qty) for pid, qty in on_order_rows}

    product_ids = [int(pid) for pid in forecast_df["product_id"].unique().tolist()]
    products = {
        p.id: p
        for p in db.execute(select(Product).where(Product.id.in_(product_ids))).scalars().all()
    }

    created = 0
    for pid_raw, grp in forecast_df.groupby("product_id"):
        pid = int(pid_raw)
        product = products.get(pid)
        if product is None or not product.is_active:
            continue
        if pid in on_order:
            # masih ada restock yang sudah disetujui dan belum diterima -> jangan buat usulan baru
            continue

        grp = grp.sort_values("forecast_date")
        periode = int(len(grp))
        lead_time = int(product.lead_time_days)
        first_forecast_date = grp["forecast_date"].iloc[0]
        d_total = float(grp["predicted_qty"].sum())
        d_lead = float(grp["predicted_qty"].iloc[:lead_time].sum())
        sigma = _daily_sigma(db, pid, first_forecast_date)

        safety_stock = Z * sigma * math.sqrt(lead_time)
        reorder_point = d_lead + safety_stock
        available = float(product.stok)
        target = d_total + safety_stock
        raw_qty = target - available
        if raw_qty <= 0:
            continue
        qty = int(math.ceil(raw_qty))
        urgency = _urgency(available, safety_stock, reorder_point, qty)

        rec = RestockRecommendation(
            product_id=pid,
            model_run_id=run.id,
            periode_hari=periode,
            prediksi_permintaan=round(d_total, 2),
            prediksi_lead_time=round(d_lead, 2),
            safety_stock=round(safety_stock, 2),
            reorder_point=round(reorder_point, 2),
            stok_saat_ini=product.stok,
            stok_on_order=0,
            rekomendasi_qty=qty,
            estimasi_biaya=round(qty * float(product.harga_modal), 2),
            urgensi=urgency,
            status=RecommendationStatus.menunggu,
            dibuat_pada=now,
        )
        db.add(rec)
        created += 1
    db.flush()
    return {"created": created, "expired": expired}


def generate_from_latest(db: Session):
    from app.services.ml_service import get_active_run

    run = get_active_run(db)
    rows = db.execute(
        select(Prediction).where(Prediction.model_run_id == run.id).order_by(Prediction.product_id, Prediction.forecast_date)
    ).scalars().all()
    if not rows:
        raise HTTPException(status_code=400, detail="Belum ada hasil prediksi untuk model aktif. Jalankan prediksi terlebih dahulu.")
    forecast_df = pd.DataFrame(
        [{"product_id": r.product_id, "forecast_date": r.forecast_date, "predicted_qty": float(r.predicted_qty)} for r in rows]
    )
    result = generate_from_forecast(db, run, forecast_df, expire_pending=True)
    db.commit()
    return {"created": result["created"], "expired": result["expired"], "model_version": run.model_version}


def recommendation_to_out(rec: RestockRecommendation) -> dict:
    available = rec.stok_saat_ini + rec.stok_on_order
    target = float(rec.prediksi_permintaan) + float(rec.safety_stock)
    alasan = (
        f"Prediksi permintaan {rec.periode_hari} hari = {float(rec.prediksi_permintaan):.0f} unit; "
        f"safety stock = {float(rec.safety_stock):.1f} unit (z=1,65); "
        f"ROP = {float(rec.reorder_point):.1f} unit; "
        f"stok tersedia (stok + on order) = {available} unit; "
        f"target stok = {target:.1f} unit; "
        f"kebutuhan restock = {target:.1f} - {available} = {rec.rekomendasi_qty} unit."
    )
    return {
        "id": rec.id,
        "product_id": rec.product_id,
        "product_name": rec.product.nama if rec.product else "",
        "product_sku": rec.product.sku if rec.product else "",
        "kategori": rec.product.category.nama if rec.product and rec.product.category else "",
        "model_version": rec.model_run.model_version if rec.model_run else None,
        "periode_hari": rec.periode_hari,
        "prediksi_permintaan": float(rec.prediksi_permintaan),
        "prediksi_lead_time": float(rec.prediksi_lead_time),
        "safety_stock": float(rec.safety_stock),
        "reorder_point": float(rec.reorder_point),
        "stok_saat_ini": rec.stok_saat_ini,
        "stok_on_order": rec.stok_on_order,
        "rekomendasi_qty": rec.rekomendasi_qty,
        "estimasi_biaya": float(rec.estimasi_biaya),
        "urgensi": rec.urgensi.value,
        "status": rec.status.value,
        "catatan": rec.catatan,
        "alasan": alasan,
        "diputuskan_oleh_name": rec.decision_user.nama if rec.decision_user else None,
        "diputuskan_pada": rec.diputuskan_pada,
        "dibuat_pada": rec.dibuat_pada,
    }


def _base_query():
    return select(RestockRecommendation).options(
        joinedload(RestockRecommendation.product).joinedload(Product.category),
        joinedload(RestockRecommendation.model_run),
        joinedload(RestockRecommendation.decision_user),
    )


def _get_rec(db: Session, rec_id: int) -> RestockRecommendation:
    # populate_existing: pastikan relasi (product, decision_user, model_run) ikut disegarkan setelah commit
    rec = (
        db.execute(_base_query().where(RestockRecommendation.id == rec_id).execution_options(populate_existing=True))
        .scalars()
        .unique()
        .one_or_none()
    )
    if rec is None:
        raise HTTPException(status_code=404, detail="Rekomendasi tidak ditemukan")
    return rec


def list_recommendations(db: Session, status: Optional[str], urgensi: Optional[str], product_id: Optional[int], active_only: bool = True):
    from sqlalchemy import case

    stmt = _base_query()
    if status:
        try:
            stmt = stmt.where(RestockRecommendation.status == RecommendationStatus(status))
        except ValueError:
            raise HTTPException(status_code=400, detail="Status tidak valid")
    elif active_only:
        stmt = stmt.where(RestockRecommendation.status.in_([RecommendationStatus.menunggu, RecommendationStatus.disetujui]))
    if urgensi:
        try:
            stmt = stmt.where(RestockRecommendation.urgensi == UrgencyLevel(urgensi))
        except ValueError:
            raise HTTPException(status_code=400, detail="Urgensi tidak valid")
    if product_id:
        stmt = stmt.where(RestockRecommendation.product_id == product_id)
    priority = case(
        (RestockRecommendation.urgensi == UrgencyLevel.kritis, 0),
        (RestockRecommendation.urgensi == UrgencyLevel.tinggi, 1),
        (RestockRecommendation.urgensi == UrgencyLevel.sedang, 2),
        else_=3,
    )
    stmt = stmt.order_by(RestockRecommendation.dibuat_pada.desc(), priority.asc(), RestockRecommendation.estimasi_biaya.desc())
    return db.execute(stmt).scalars().unique().all()


def approve_recommendation(db: Session, rec_id: int, user) -> RestockRecommendation:
    rec = _get_rec(db, rec_id)
    if rec.status != RecommendationStatus.menunggu:
        raise HTTPException(status_code=409, detail=f"Rekomendasi berstatus '{rec.status.value}' tidak dapat disetujui")
    rec.status = RecommendationStatus.disetujui
    rec.diputuskan_oleh = user.id
    rec.diputuskan_pada = datetime.now(timezone.utc)
    db.commit()
    return _get_rec(db, rec_id)


def reject_recommendation(db: Session, rec_id: int, user, catatan: Optional[str]) -> RestockRecommendation:
    rec = _get_rec(db, rec_id)
    if rec.status != RecommendationStatus.menunggu:
        raise HTTPException(status_code=409, detail=f"Rekomendasi berstatus '{rec.status.value}' tidak dapat ditolak")
    rec.status = RecommendationStatus.ditolak
    rec.diputuskan_oleh = user.id
    rec.diputuskan_pada = datetime.now(timezone.utc)
    if catatan:
        rec.catatan = catatan
    db.commit()
    return _get_rec(db, rec_id)


def receive_recommendation(db: Session, rec_id: int, user) -> RestockRecommendation:
    rec = _get_rec(db, rec_id)
    if rec.status != RecommendationStatus.disetujui:
        raise HTTPException(status_code=409, detail="Hanya rekomendasi berstatus 'disetujui' yang dapat diterima barangnya")
    if rec.rekomendasi_qty <= 0:
        raise HTTPException(status_code=400, detail="Kuantitas rekomendasi tidak valid")
    try:
        apply_movement(
            db,
            product_id=rec.product_id,
            tipe=MovementType.masuk,
            jumlah=rec.rekomendasi_qty,
            created_by=user.id,
            catatan=f"Penerimaan restock #{rec.id}",
            referensi_tipe="restock",
            referensi_id=rec.id,
            commit=False,
        )
        rec.status = RecommendationStatus.diterima
        rec.diputuskan_pada = rec.diputuskan_pada or datetime.now(timezone.utc)
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    return _get_rec(db, rec_id)
