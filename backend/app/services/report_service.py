import csv
import io
from datetime import date, datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.models.ml import ModelRun, Prediction
from app.models.product import Category, Product
from app.models.recommendation import RecommendationStatus, RestockRecommendation
from app.models.sale import Sale
from app.models.stock import StockMovement
from app.models.user import User
from app.services.ml_service import get_prediction_batch

Columns = List[Tuple[str, str]]


def _report(title: str, columns: Columns, rows: List[Dict[str, Any]]) -> Dict[str, Any]:
    return {
        "title": title,
        "columns": [{"key": k, "label": label} for k, label in columns],
        "rows": rows,
        "generated_at": datetime.now(timezone.utc),
    }


def to_csv(report: Dict[str, Any]) -> str:
    buffer = io.StringIO()
    columns = report["columns"]
    writer = csv.writer(buffer)
    writer.writerow([c["label"] for c in columns])
    for row in report["rows"]:
        values = []
        for c in columns:
            value = row.get(c["key"])
            if value is None:
                values.append("")
            elif isinstance(value, datetime):
                values.append(value.strftime("%Y-%m-%d %H:%M"))
            elif isinstance(value, date):
                values.append(value.isoformat())
            elif isinstance(value, float):
                values.append(f"{value:.2f}")
            else:
                values.append(str(value))
        writer.writerow(values)
    return "\ufeff" + buffer.getvalue()


def sales_report(db: Session, start_date: Optional[date], end_date: Optional[date], group_by: str) -> Dict[str, Any]:
    if group_by not in ("product", "category", "day"):
        raise HTTPException(status_code=400, detail="group_by harus product, category, atau day")
    conditions = []
    if start_date:
        conditions.append(Sale.tanggal >= start_date)
    if end_date:
        conditions.append(Sale.tanggal <= end_date)

    labels = {"product": "Laporan Penjualan per Produk", "category": "Laporan Penjualan per Kategori", "day": "Laporan Penjualan Harian"}
    if group_by == "product":
        stmt = (
            select(
                Product.sku,
                Product.nama,
                Category.nama,
                func.coalesce(func.sum(Sale.jumlah), 0),
                func.coalesce(func.sum(Sale.total_harga), 0),
                func.count(Sale.id),
            )
            .join(Product, Product.id == Sale.product_id)
            .join(Category, Category.id == Product.kategori_id)
        )
        columns: Columns = [("sku", "SKU"), ("produk", "Produk"), ("kategori", "Kategori"), ("unit_terjual", "Unit Terjual"), ("omzet", "Omzet (Rp)"), ("transaksi", "Transaksi")]
        for c in conditions:
            stmt = stmt.where(c)
        rows = db.execute(stmt.group_by(Product.sku, Product.nama, Category.nama).order_by(func.sum(Sale.total_harga).desc())).all()
        data = [
            {"sku": sku, "produk": nama, "kategori": kat, "unit_terjual": int(unit), "omzet": float(omzet), "transaksi": int(trx)}
            for sku, nama, kat, unit, omzet, trx in rows
        ]
    elif group_by == "category":
        stmt = (
            select(Category.nama, func.coalesce(func.sum(Sale.jumlah), 0), func.coalesce(func.sum(Sale.total_harga), 0), func.count(Sale.id))
            .join(Product, Product.id == Sale.product_id)
            .join(Category, Category.id == Product.kategori_id)
        )
        columns = [("kategori", "Kategori"), ("unit_terjual", "Unit Terjual"), ("omzet", "Omzet (Rp)"), ("transaksi", "Transaksi")]
        for c in conditions:
            stmt = stmt.where(c)
        rows = db.execute(stmt.group_by(Category.nama).order_by(func.sum(Sale.total_harga).desc())).all()
        data = [{"kategori": kat, "unit_terjual": int(unit), "omzet": float(omzet), "transaksi": int(trx)} for kat, unit, omzet, trx in rows]
    else:
        stmt = select(Sale.tanggal, func.coalesce(func.sum(Sale.jumlah), 0), func.coalesce(func.sum(Sale.total_harga), 0), func.count(Sale.id))
        columns = [("tanggal", "Tanggal"), ("unit_terjual", "Unit Terjual"), ("omzet", "Omzet (Rp)"), ("transaksi", "Transaksi")]
        for c in conditions:
            stmt = stmt.where(c)
        rows = db.execute(stmt.group_by(Sale.tanggal).order_by(Sale.tanggal.asc())).all()
        data = [{"tanggal": tgl, "unit_terjual": int(unit), "omzet": float(omzet), "transaksi": int(trx)} for tgl, unit, omzet, trx in rows]

    return _report(labels[group_by], columns, data)


def stock_movements_report(db: Session, start_date: Optional[date], end_date: Optional[date], product_id: Optional[int]) -> Dict[str, Any]:
    from datetime import datetime as dt

    stmt = (
        select(StockMovement)
        .options(joinedload(StockMovement.product), joinedload(StockMovement.user))
        .order_by(StockMovement.created_at.desc(), StockMovement.id.desc())
    )
    if product_id:
        stmt = stmt.where(StockMovement.product_id == product_id)
    if start_date:
        stmt = stmt.where(StockMovement.created_at >= dt.combine(start_date, dt.min.time(), tzinfo=timezone.utc))
    if end_date:
        stmt = stmt.where(StockMovement.created_at <= dt.combine(end_date, dt.max.time(), tzinfo=timezone.utc))
    rows = db.execute(stmt.limit(5000)).scalars().unique().all()
    columns: Columns = [
        ("tanggal", "Tanggal"),
        ("tipe", "Tipe"),
        ("sku", "SKU"),
        ("produk", "Produk"),
        ("jumlah", "Jumlah"),
        ("stok_sebelum", "Stok Sebelum"),
        ("stok_sesudah", "Stok Sesudah"),
        ("referensi", "Referensi"),
        ("catatan", "Catatan"),
        ("petugas", "Petugas"),
    ]
    data = [
        {
            "tanggal": mv.created_at,
            "tipe": mv.tipe.value,
            "sku": mv.product.sku if mv.product else "",
            "produk": mv.product.nama if mv.product else "",
            "jumlah": mv.jumlah,
            "stok_sebelum": mv.stok_sebelum,
            "stok_sesudah": mv.stok_sesudah,
            "referensi": f"{mv.referensi_tipe or '-'}" + (f" #{mv.referensi_id}" if mv.referensi_id else ""),
            "catatan": mv.catatan or "",
            "petugas": mv.user.nama if mv.user else "",
        }
        for mv in rows
    ]
    return _report("Laporan Mutasi Stok", columns, data)


def forecast_report(db: Session) -> Dict[str, Any]:
    columns: Columns = [
        ("sku", "SKU"),
        ("produk", "Produk"),
        ("kategori", "Kategori"),
        ("periode_hari", "Periode (hari)"),
        ("mulai", "Tanggal Mulai"),
        ("selesai", "Tanggal Selesai"),
        ("total_prediksi", "Total Prediksi (unit)"),
        ("rata_harian", "Rata-rata Harian (unit)"),
        ("stok", "Stok Saat Ini"),
        ("rekomendasi_qty", "Rekomendasi Restock (unit)"),
        ("urgensi", "Urgensi"),
        ("status", "Status Rekomendasi"),
        ("model_version", "Versi Model"),
    ]
    try:
        run, preds = get_prediction_batch(db)
    except HTTPException:
        return _report("Laporan Prediksi Permintaan & Rekomendasi Restock", columns, [])

    products = {p.id: p for p in db.execute(select(Product).options(joinedload(Product.category))).scalars().unique().all()}
    recs = (
        db.execute(
            select(RestockRecommendation).where(
                RestockRecommendation.model_run_id == run.id,
                RestockRecommendation.status.in_([RecommendationStatus.menunggu, RecommendationStatus.disetujui]),
            )
        )
        .scalars()
        .all()
    )
    rec_map = {r.product_id: r for r in recs}
    grouped: Dict[int, List[Prediction]] = {}
    for p in preds:
        grouped.setdefault(p.product_id, []).append(p)

    data = []
    for pid, items in grouped.items():
        product = products.get(pid)
        if product is None:
            continue
        total = sum(float(x.predicted_qty) for x in items)
        rec = rec_map.get(pid)
        data.append(
            {
                "sku": product.sku,
                "produk": product.nama,
                "kategori": product.category.nama if product.category else "",
                "periode_hari": len(items),
                "mulai": min(x.forecast_date for x in items),
                "selesai": max(x.forecast_date for x in items),
                "total_prediksi": round(total, 2),
                "rata_harian": round(total / len(items), 2),
                "stok": product.stok,
                "rekomendasi_qty": rec.rekomendasi_qty if rec else 0,
                "urgensi": rec.urgensi.value if rec else "-",
                "status": rec.status.value if rec else "tidak_perlu",
                "model_version": run.model_version,
            }
        )
    data.sort(key=lambda r: r["total_prediksi"], reverse=True)
    return _report("Laporan Prediksi Permintaan & Rekomendasi Restock", columns, data)


def model_performance_report(db: Session) -> Dict[str, Any]:
    columns: Columns = [
        ("model_version", "Versi Model"),
        ("model_name", "Model Terpilih"),
        ("is_active", "Aktif"),
        ("training_rows", "Baris Data"),
        ("rentang_data", "Rentang Data"),
        ("mae", "MAE (unit/hari)"),
        ("rmse", "RMSE (unit/hari)"),
        ("mape", "MAPE (%)"),
        ("r2", "R²"),
        ("baseline_name", "Baseline"),
        ("baseline_mae", "MAE Baseline"),
        ("baseline_mape", "MAPE Baseline (%)"),
        ("baseline_r2", "R² Baseline"),
        ("durasi_detik", "Durasi Latih (detik)"),
        ("dilatih_oleh", "Dilatih Oleh"),
        ("trained_at", "Waktu Latih"),
    ]
    runs = (
        db.execute(select(ModelRun).options(joinedload(ModelRun.trainer)).order_by(ModelRun.trained_at.desc(), ModelRun.id.desc()))
        .scalars()
        .unique()
        .all()
    )
    data = []
    for run in runs:
        metrics = run.metrics or {}
        models = metrics.get("models") or {}
        sel = metrics.get("selected_metrics") or {}
        baseline = models.get("seasonal_naive") or {}
        data.append(
            {
                "model_version": run.model_version,
                "model_name": run.model_name,
                "is_active": "Ya" if run.is_active else "Tidak",
                "training_rows": run.training_rows,
                "rentang_data": f"{run.date_range_start} s.d. {run.date_range_end}" if run.date_range_start else "-",
                "mae": sel.get("mae"),
                "rmse": sel.get("rmse"),
                "mape": sel.get("mape"),
                "r2": sel.get("r2"),
                "baseline_name": "Seasonal Naive (lag-7)",
                "baseline_mae": baseline.get("mae"),
                "baseline_mape": baseline.get("mape"),
                "baseline_r2": baseline.get("r2"),
                "durasi_detik": float(run.duration_seconds) if run.duration_seconds is not None else None,
                "dilatih_oleh": run.trainer.nama if run.trainer else "-",
                "trained_at": run.trained_at,
            }
        )
    return _report("Laporan Performa Model Machine Learning", columns, data)
