import io
import json
import os
import secrets
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List

import joblib
import pandas as pd
from fastapi import HTTPException
from sqlalchemy import delete, func, select, text, update
from sqlalchemy.orm import Session, joinedload

from app.core.config import BASE_DIR, get_settings
from app.ml.predict import forecast_with_artifact
from app.ml.train import train_models
from app.models.ml import ModelRun, Prediction
from app.models.product import Product
from app.models.recommendation import RecommendationStatus, RestockRecommendation
from app.models.sale import Sale
from app.models.user import User
from app.schemas.ml import DailyPoint, ForecastDetail, PredictionProductSummary
from app.services.recommendation_service import generate_from_forecast, recommendation_to_out

settings = get_settings()

MODEL_CODES = {"random_forest": "rf", "hist_gradient_boosting": "hgb", "seasonal_naive": "naive"}
MODEL_LABELS = {
    "random_forest": "Random Forest",
    "hist_gradient_boosting": "HistGradientBoosting",
    "seasonal_naive": "Seasonal Naive (baseline)",
}


def _load_frames(db: Session):
    bind = db.get_bind()
    sales = pd.read_sql(text("SELECT product_id, tanggal, jumlah, is_promo FROM sales"), bind)
    products = pd.read_sql(text("SELECT id, kategori_id, harga_jual FROM products"), bind)
    return sales, products


def run_to_out(run: ModelRun) -> dict:
    return {
        "id": run.id,
        "model_name": run.model_name,
        "model_version": run.model_version,
        "training_rows": run.training_rows,
        "date_range_start": run.date_range_start,
        "date_range_end": run.date_range_end,
        "features": run.features,
        "hyperparams": run.hyperparams,
        "metrics": run.metrics,
        "duration_seconds": float(run.duration_seconds) if run.duration_seconds is not None else None,
        "is_active": run.is_active,
        "trained_by_name": run.trainer.nama if run.trainer else None,
        "trained_at": run.trained_at,
    }


def list_model_runs(db: Session) -> List[ModelRun]:
    stmt = select(ModelRun).options(joinedload(ModelRun.trainer)).order_by(ModelRun.trained_at.desc(), ModelRun.id.desc())
    return db.execute(stmt).scalars().unique().all()


def get_active_run(db: Session) -> ModelRun:
    run = db.execute(select(ModelRun).options(joinedload(ModelRun.trainer)).where(ModelRun.is_active.is_(True))).scalars().unique().one_or_none()
    if run is None:
        raise HTTPException(status_code=404, detail="Belum ada model aktif. Admin perlu melatih model terlebih dahulu.")
    return run


def train_and_register(db: Session, user: User) -> ModelRun:
    sales, products = _load_frames(db)
    if sales.empty:
        raise HTTPException(status_code=400, detail="Belum ada data penjualan untuk melatih model")
    try:
        artifact, info = train_models(sales, products)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    code = MODEL_CODES[artifact["model_name"]]
    base_version = f"{code}-{datetime.now():%Y%m%d-%H%M%S}"
    version = base_version
    while db.execute(select(ModelRun.id).where(ModelRun.model_version == version)).first():
        version = f"{base_version}-{secrets.token_hex(1)}"

    artifact["model_version"] = version
    buffer = io.BytesIO()
    joblib.dump(artifact, buffer)
    artifact_bytes = buffer.getvalue()

    # Artefak selalu disimpan di database (bytea) agar tidak hilang di hosting tanpa disk permanen.
    # Salinan file .joblib + metadata .json ditulis bila filesystem dapat ditulis (pengembangan lokal).
    rel_path = None
    try:
        os.makedirs(settings.artifact_dir, exist_ok=True)
        artifact_path = os.path.join(settings.artifact_dir, f"{version}.joblib")
        with open(artifact_path, "wb") as fh:
            fh.write(artifact_bytes)
        rel_path = os.path.relpath(artifact_path, BASE_DIR)
        with open(os.path.join(settings.artifact_dir, f"{version}.json"), "w", encoding="utf-8") as fh:
            json.dump(
                {
                    "model_version": version,
                    "model_name": artifact["model_name"],
                    "features": info["features"],
                    "hyperparams": info["hyperparams"],
                    "metrics": info["metrics"],
                    "training_rows": info["training_rows"],
                    "date_range_start": str(info["date_range_start"]),
                    "date_range_end": str(info["date_range_end"]),
                },
                fh,
                indent=2,
                default=str,
            )
    except OSError:
        rel_path = None  # filesystem read-only (hosting serverless) -> artefak cukup di database

    db.execute(update(ModelRun).where(ModelRun.is_active.is_(True)).values(is_active=False))
    db.flush()
    run = ModelRun(
        model_name=artifact["model_name"],
        model_version=version,
        model_path=rel_path,
        artifact=artifact_bytes,
        training_rows=info["training_rows"],
        date_range_start=info["date_range_start"],
        date_range_end=info["date_range_end"],
        features={"columns": info["features"], "count": len(info["features"])},
        hyperparams=info["hyperparams"],
        metrics=info["metrics"],
        duration_seconds=info["duration_seconds"],
        is_active=True,
        trained_by=user.id,
    )
    db.add(run)
    db.commit()
    db.refresh(run)
    return get_active_run(db)


def _load_artifact(run: ModelRun) -> Dict[str, Any]:
    if run.artifact:
        return joblib.load(io.BytesIO(run.artifact))
    if run.model_path:
        artifact_file = os.path.join(BASE_DIR, run.model_path)
        if os.path.exists(artifact_file):
            return joblib.load(artifact_file)
    raise HTTPException(status_code=400, detail="Artefak model tidak ditemukan. Latih ulang model terlebih dahulu.")


def run_prediction(db: Session, horizon_days: int, user: User) -> Dict[str, Any]:
    run = get_active_run(db)
    artifact = _load_artifact(run)
    sales, products = _load_frames(db)
    forecast_df = forecast_with_artifact(artifact, sales, products, horizon_days)
    if forecast_df.empty:
        raise HTTPException(status_code=400, detail="Tidak ada produk dengan data historis yang cukup untuk diprediksi")

    now = datetime.now(timezone.utc)
    # Satu batch prediksi aktif per model run: hapus prediksi lama milik run ini
    db.execute(delete(Prediction).where(Prediction.model_run_id == run.id))
    db.flush()
    db.add_all(
        [
            Prediction(
                model_run_id=run.id,
                product_id=int(row.product_id),
                forecast_date=row.forecast_date,
                predicted_qty=float(row.predicted_qty),
                created_at=now,
            )
            for row in forecast_df.itertuples(index=False)
        ]
    )
    db.flush()

    rec_result = generate_from_forecast(db, run, forecast_df, expire_pending=True)
    db.commit()

    predicted_ids = set(int(x) for x in forecast_df["product_id"].unique().tolist())
    active_products = db.execute(select(Product).where(Product.is_active.is_(True))).scalars().all()
    skipped = [p.nama for p in active_products if p.id not in predicted_ids]

    return {
        "model_version": run.model_version,
        "model_name": run.model_name,
        "horizon_days": horizon_days,
        "generated_at": now,
        "products_count": len(predicted_ids),
        "recommendations_created": rec_result["created"],
        "total_predicted_units": float(forecast_df["predicted_qty"].sum()),
        "skipped_products": skipped,
    }


def get_prediction_batch(db: Session):
    run = get_active_run(db)
    rows = (
        db.execute(select(Prediction).where(Prediction.model_run_id == run.id).order_by(Prediction.product_id, Prediction.forecast_date))
        .scalars()
        .all()
    )
    if not rows:
        raise HTTPException(status_code=404, detail="Belum ada hasil prediksi untuk model aktif. Jalankan prediksi terlebih dahulu.")
    return run, rows


def get_predictions_payload(db: Session) -> Dict[str, Any]:
    run, rows = get_prediction_batch(db)
    products = {
        p.id: p
        for p in db.execute(select(Product).options(joinedload(Product.category)).order_by(Product.nama)).scalars().unique().all()
    }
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

    by_product: Dict[int, List[Prediction]] = defaultdict(list)
    for row in rows:
        by_product[row.product_id].append(row)

    items: List[PredictionProductSummary] = []
    for pid, preds in by_product.items():
        product = products.get(pid)
        if product is None:
            continue
        total = sum(float(x.predicted_qty) for x in preds)
        rec = rec_map.get(pid)
        items.append(
            PredictionProductSummary(
                product_id=pid,
                sku=product.sku,
                nama=product.nama,
                kategori=product.category.nama if product.category else "",
                stok=product.stok,
                total_predicted=round(total, 2),
                avg_daily=round(total / len(preds), 2),
                daily=[DailyPoint(date=x.forecast_date, qty=float(x.predicted_qty)) for x in preds],
                recommendation_qty=rec.rekomendasi_qty if rec else None,
                recommendation_status=rec.status.value if rec else None,
                model_version=run.model_version,
            )
        )
    items.sort(key=lambda i: i.total_predicted, reverse=True)

    predicted_ids = set(by_product.keys())
    not_predicted = [
        {"product_id": p.id, "sku": p.sku, "nama": p.nama}
        for p in products.values()
        if p.is_active and p.id not in predicted_ids
    ]
    horizon = max(len(v) for v in by_product.values())
    return {
        "model_version": run.model_version,
        "model_name": run.model_name,
        "model_label": MODEL_LABELS.get(run.model_name, run.model_name),
        "horizon_days": horizon,
        "generated_at": max(x.created_at for x in rows),
        "items": items,
        "not_predicted": not_predicted,
    }


def get_forecast_detail(db: Session, product_id: int) -> ForecastDetail:
    product = db.execute(select(Product).options(joinedload(Product.category)).where(Product.id == product_id)).scalars().unique().one_or_none()
    if product is None:
        raise HTTPException(status_code=404, detail="Produk tidak ditemukan")
    run, rows = get_prediction_batch(db)
    preds = [r for r in rows if r.product_id == product_id]
    if not preds:
        raise HTTPException(status_code=404, detail="Produk ini belum memiliki hasil prediksi (data historis mungkin belum mencukupi)")

    first_fc = min(p.forecast_date for p in preds)
    hist_end = first_fc - timedelta(days=1)
    hist_start = hist_end - timedelta(days=89)  # 90 hari histori terakhir
    hist_rows = db.execute(
        select(Sale.tanggal, func.sum(Sale.jumlah))
        .where(Sale.product_id == product_id, Sale.tanggal >= hist_start, Sale.tanggal <= hist_end)
        .group_by(Sale.tanggal)
    ).all()
    hist_map = {d: float(q) for d, q in hist_rows}
    history = []
    day = hist_start
    while day <= hist_end:
        history.append(DailyPoint(date=day, qty=hist_map.get(day, 0.0)))
        day += timedelta(days=1)

    rec = db.execute(
        select(RestockRecommendation)
        .options(
            joinedload(RestockRecommendation.product).joinedload(Product.category),
            joinedload(RestockRecommendation.model_run),
            joinedload(RestockRecommendation.decision_user),
        )
        .where(
            RestockRecommendation.product_id == product_id,
            RestockRecommendation.status.in_([RecommendationStatus.menunggu, RecommendationStatus.disetujui]),
        )
        .order_by(RestockRecommendation.dibuat_pada.desc())
        .limit(1)
    ).scalars().unique().one_or_none()

    return ForecastDetail(
        product_id=product.id,
        sku=product.sku,
        nama=product.nama,
        kategori=product.category.nama if product.category else "",
        stok=product.stok,
        stok_minimum=product.stok_minimum,
        lead_time_days=product.lead_time_days,
        model_version=run.model_version,
        model_name=run.model_name,
        horizon_days=len(preds),
        history=history,
        forecast=[DailyPoint(date=p.forecast_date, qty=float(p.predicted_qty)) for p in sorted(preds, key=lambda x: x.forecast_date)],
        recommendation=recommendation_to_out(rec) if rec else None,
    )
