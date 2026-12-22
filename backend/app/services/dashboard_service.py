from datetime import date, timedelta
from typing import Any, Dict, List

from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.models.ml import ModelRun, Prediction
from app.models.product import Category, Product
from app.models.recommendation import RecommendationStatus, RestockRecommendation
from app.models.sale import Sale


def get_summary(db: Session) -> Dict[str, Any]:
    today = date.today()

    total_products = db.execute(select(func.count()).select_from(Product).where(Product.is_active.is_(True))).scalar_one()
    total_stock, inventory_value = db.execute(
        select(func.coalesce(func.sum(Product.stok), 0), func.coalesce(func.sum(Product.stok * Product.harga_modal), 0)).where(
            Product.is_active.is_(True)
        )
    ).one()
    low_stock_count = db.execute(
        select(func.count()).select_from(Product).where(Product.is_active.is_(True), Product.stok <= Product.stok_minimum)
    ).scalar_one()

    current_start = today - timedelta(days=29)
    previous_start = current_start - timedelta(days=30)
    sales_units, sales_revenue = db.execute(
        select(func.coalesce(func.sum(Sale.jumlah), 0), func.coalesce(func.sum(Sale.total_harga), 0)).where(
            Sale.tanggal >= current_start, Sale.tanggal <= today
        )
    ).one()
    previous_revenue = db.execute(
        select(func.coalesce(func.sum(Sale.total_harga), 0)).where(Sale.tanggal >= previous_start, Sale.tanggal < current_start)
    ).scalar_one()
    previous_revenue = float(previous_revenue)
    growth = round((float(sales_revenue) - previous_revenue) / previous_revenue * 100, 2) if previous_revenue > 0 else None

    pending_recommendations = db.execute(
        select(func.count()).select_from(RestockRecommendation).where(RestockRecommendation.status == RecommendationStatus.menunggu)
    ).scalar_one()

    run = db.execute(select(ModelRun).where(ModelRun.is_active.is_(True))).scalar_one_or_none()
    mape = None
    horizon = None
    if run is not None:
        metrics = run.metrics or {}
        selected = metrics.get("selected_metrics") or {}
        mape = selected.get("mape")
        span = db.execute(
            select(func.max(Prediction.forecast_date), func.min(Prediction.forecast_date)).where(Prediction.model_run_id == run.id)
        ).one()
        if span[0] is not None and span[1] is not None:
            horizon = (span[0] - span[1]).days + 1

    return {
        "total_products": int(total_products),
        "total_stock_units": int(total_stock),
        "inventory_value": float(inventory_value),
        "low_stock_count": int(low_stock_count),
        "sales_30d_units": int(sales_units),
        "sales_30d_revenue": float(sales_revenue),
        "sales_prev_30d_revenue": previous_revenue,
        "revenue_growth_pct": growth,
        "pending_recommendations": int(pending_recommendations),
        "active_model_mape": mape,
        "active_model_version": run.model_version if run else None,
        "active_model_name": run.model_name if run else None,
        "last_forecast_horizon": horizon,
    }


def get_sales_trend(db: Session, days: int) -> List[Dict[str, Any]]:
    today = date.today()
    start = today - timedelta(days=days - 1)
    rows = db.execute(
        select(Sale.tanggal, func.coalesce(func.sum(Sale.jumlah), 0), func.coalesce(func.sum(Sale.total_harga), 0))
        .where(Sale.tanggal >= start, Sale.tanggal <= today)
        .group_by(Sale.tanggal)
    ).all()
    mapped = {d: (int(u), float(r)) for d, u, r in rows}
    result = []
    day = start
    while day <= today:
        units, revenue = mapped.get(day, (0, 0.0))
        result.append({"date": day.isoformat(), "units": units, "revenue": revenue})
        day += timedelta(days=1)
    return result


def get_top_products(db: Session, limit: int = 5) -> List[Dict[str, Any]]:
    today = date.today()
    start = today - timedelta(days=29)
    rows = db.execute(
        select(
            Product.id,
            Product.sku,
            Product.nama,
            func.coalesce(func.sum(Sale.jumlah), 0).label("units"),
            func.coalesce(func.sum(Sale.total_harga), 0).label("revenue"),
        )
        .join(Sale, Sale.product_id == Product.id)
        .where(Sale.tanggal >= start, Sale.tanggal <= today)
        .group_by(Product.id, Product.sku, Product.nama)
        .order_by(func.sum(Sale.jumlah).desc())
        .limit(limit)
    ).all()
    return [
        {"product_id": pid, "sku": sku, "nama": nama, "units_sold": int(units), "revenue": float(revenue)}
        for pid, sku, nama, units, revenue in rows
    ]


def get_stock_by_category(db: Session) -> List[Dict[str, Any]]:
    rows = db.execute(
        select(
            Category.id,
            Category.nama,
            func.coalesce(func.sum(Product.stok), 0),
            func.count(Product.id),
            func.coalesce(func.sum(Product.stok * Product.harga_modal), 0),
        )
        .join(Product, Product.kategori_id == Category.id)
        .where(Product.is_active.is_(True))
        .group_by(Category.id, Category.nama)
        .order_by(Category.nama)
    ).all()
    return [
        {
            "category_id": cid,
            "category_name": nama,
            "total_stock": int(total),
            "product_count": int(count),
            "inventory_value": float(value),
        }
        for cid, nama, total, count, value in rows
    ]


def get_low_stock_products(db: Session, limit: int = 10) -> List[Dict[str, Any]]:
    products = (
        db.execute(
            select(Product)
            .where(Product.is_active.is_(True), Product.stok <= Product.stok_minimum)
            .order_by((Product.stok - Product.stok_minimum).asc(), Product.nama.asc())
            .limit(limit)
        )
        .scalars()
        .all()
    )
    return [
        {
            "product_id": p.id,
            "sku": p.sku,
            "nama": p.nama,
            "stok": p.stok,
            "stok_minimum": p.stok_minimum,
            "lead_time_days": p.lead_time_days,
        }
        for p in products
    ]


def get_overview(db: Session, days: int = 30) -> Dict[str, Any]:
    return {
        "summary": get_summary(db),
        "sales_trend": get_sales_trend(db, days),
        "top_products": get_top_products(db, 5),
        "stock_by_category": get_stock_by_category(db),
        "low_stock_products": get_low_stock_products(db, 10),
    }
