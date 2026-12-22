"""Pipeline pelatihan model prediksi permintaan.

Kandidat model : RandomForestRegressor, HistGradientBoostingRegressor
Baseline       : seasonal naive (penjualan 7 hari sebelumnya)
Split          : berbasis waktu (80% awal latih, 20% akhir uji)
Pemilihan      : model dengan MAE uji terkecil; baseline ikut diperlakukan sebagai kandidat
"""
from __future__ import annotations

import time
from typing import Any, Dict, Optional, Tuple

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor, RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

from app.ml.dataset import MIN_HISTORY_DAYS, build_daily_panel, build_training_matrix, eligible_product_ids

TEST_FRACTION = 0.2
RANDOM_STATE = 42

RF_PARAMS = {"n_estimators": 200, "max_depth": 16, "min_samples_leaf": 2, "random_state": RANDOM_STATE, "n_jobs": -1}
HGB_PARAMS = {
    "max_iter": 300,
    "learning_rate": 0.05,
    "max_leaf_nodes": 31,
    "min_samples_leaf": 20,
    "l2_regularization": 1.0,
    "random_state": RANDOM_STATE,
}


def _metrics(y_true: np.ndarray, y_pred: np.ndarray) -> Dict[str, Optional[float]]:
    y_true = np.asarray(y_true, dtype=float)
    y_pred = np.asarray(y_pred, dtype=float)
    mae = float(mean_absolute_error(y_true, y_pred))
    rmse = float(np.sqrt(mean_squared_error(y_true, y_pred)))
    mask = y_true > 0
    mape: Optional[float] = float(np.mean(np.abs((y_true[mask] - y_pred[mask]) / y_true[mask])) * 100) if mask.any() else None
    r2: Optional[float] = float(r2_score(y_true, y_pred)) if len(y_true) > 1 and float(np.var(y_true)) > 0 else None
    return {
        "mae": round(mae, 4),
        "rmse": round(rmse, 4),
        "mape": round(mape, 2) if mape is not None else None,
        "r2": round(r2, 4) if r2 is not None else None,
    }


def train_models(sales_df: pd.DataFrame, products_df: pd.DataFrame) -> Tuple[Dict[str, Any], Dict[str, Any]]:
    """Latih kandidat model dan kembalikan (artifact, info). Raise ValueError bila data tidak cukup."""
    started = time.time()
    panel = build_daily_panel(sales_df, products_df)
    if panel.empty:
        raise ValueError("Data penjualan belum tersedia")

    eligible_ids = eligible_product_ids(sales_df, products_df)
    if not eligible_ids:
        raise ValueError("Data historis belum mencukupi: setiap produk membutuhkan minimal 60 hari data penjualan")
    feat_df, matrix, feat_cols, eligible = build_training_matrix(panel, eligible_ids)
    if not eligible:
        raise ValueError("Data historis belum mencukupi: setiap produk membutuhkan minimal 60 hari data penjualan")
    if len(matrix) < 300:
        raise ValueError("Data latih terlalu sedikit setelah pembentukan fitur (minimal 300 baris)")

    dates = sorted(matrix["date"].unique())
    if len(dates) < 20:
        raise ValueError("Rentang tanggal data terlalu pendek untuk split waktu")
    cut_idx = max(int(len(dates) * (1 - TEST_FRACTION)), 1)
    cutoff = dates[cut_idx - 1]
    train_df = matrix[matrix["date"] <= cutoff]
    test_df = matrix[matrix["date"] > cutoff]
    if len(train_df) < 100 or len(test_df) < 20:
        raise ValueError("Jumlah baris latih/uji tidak mencukupi setelah split waktu")

    X_train = train_df[feat_cols].astype(float).values
    y_train = train_df["qty"].astype(float).values
    X_test = test_df[feat_cols].astype(float).values
    y_test = test_df["qty"].astype(float).values

    results: Dict[str, Dict[str, Optional[float]]] = {}
    fitted: Dict[str, Any] = {}

    candidates = {
        "random_forest": RandomForestRegressor(**RF_PARAMS),
        "hist_gradient_boosting": HistGradientBoostingRegressor(**HGB_PARAMS),
    }
    for name, model in candidates.items():
        model.fit(X_train, y_train)
        pred = np.clip(model.predict(X_test), 0, None)
        results[name] = _metrics(y_test, pred)
        fitted[name] = model

    # Baseline seasonal naive: prediksi = penjualan 7 hari sebelumnya (fitur lag_7)
    baseline_pred = np.clip(test_df["lag_7"].astype(float).values, 0, None)
    results["seasonal_naive"] = _metrics(y_test, baseline_pred)

    # Pilih MAE terkecil (baseline ikut sebagai kandidat -> tidak memaksakan model yang lebih buruk)
    selected = min(results.keys(), key=lambda n: results[n]["mae"])

    # Setelah evaluasi selesai, latih ulang model terpilih pada SELURUH data (termasuk 20% terakhir)
    # agar pola permintaan terbaru ikut dipelajari. Metrik di atas tetap metrik uji yang jujur.
    final_model = None
    if selected in fitted:
        final_model = fitted[selected]
        final_model.fit(matrix[feat_cols].astype(float).values, matrix["qty"].astype(float).values)

    first_static = feat_df.drop_duplicates("product_id").set_index("product_id")
    product_static = {
        int(pid): {
            "kategori_id": int(row["kategori_id"]) if pd.notna(row["kategori_id"]) else None,
            "harga_jual": float(row["harga_jual"]),
        }
        for pid, row in first_static.iterrows()
    }

    artifact: Dict[str, Any] = {
        "model_name": selected,
        "model": final_model,  # None bila baseline yang terpilih
        "feature_cols": feat_cols,
        "product_ids": eligible,
        "product_static": product_static,
        "min_history_days": MIN_HISTORY_DAYS,
        "random_state": RANDOM_STATE,
    }

    metrics = {
        "selected": selected,
        "selection_rule": "MAE uji terkecil antara kandidat dan baseline seasonal naive",
        "train_rows": int(len(train_df)),
        "test_rows": int(len(test_df)),
        "cutoff_date": str(pd.Timestamp(cutoff).date()),
        "refit_on_all_data": final_model is not None,
        "final_fit_rows": int(len(matrix)),
        "models": results,
        "selected_metrics": results[selected],
    }
    info = {
        "training_rows": int(len(matrix)),
        "date_range_start": pd.Timestamp(feat_df["date"].min()).date(),
        "date_range_end": pd.Timestamp(feat_df["date"].max()).date(),
        "metrics": metrics,
        "features": feat_cols,
        "hyperparams": {
            "random_forest": RF_PARAMS,
            "hist_gradient_boosting": HGB_PARAMS,
            "seasonal_naive": {"description": "prediksi = penjualan 7 hari sebelumnya (lag_7)"},
            "test_fraction": TEST_FRACTION,
            "random_state": RANDOM_STATE,
        },
        "duration_seconds": round(time.time() - started, 2),
    }
    return artifact, info
