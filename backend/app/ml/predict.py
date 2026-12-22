"""Forecast rekursif harian memakai artefak model yang tersimpan."""
from __future__ import annotations

import math
from typing import Any, Dict

import numpy as np
import pandas as pd

from app.ml.dataset import add_features, build_daily_panel


def forecast_with_artifact(artifact: Dict[str, Any], sales_df: pd.DataFrame, products_df: pd.DataFrame, horizon_days: int) -> pd.DataFrame:
    """Prediksi permintaan harian H hari ke depan untuk setiap produk dalam artefak.

    Hasil: DataFrame [product_id, forecast_date, predicted_qty] (predicted_qty dibulatkan ke atas, >= 0).
    """
    columns = ["product_id", "forecast_date", "predicted_qty"]
    product_ids = artifact.get("product_ids", [])
    if not product_ids or sales_df.empty:
        return pd.DataFrame(columns=columns)

    prods = products_df[products_df["id"].isin(product_ids)] if "id" in products_df.columns else products_df
    panel = build_daily_panel(sales_df, prods)
    panel = panel[panel["product_id"].isin(product_ids)]
    if panel.empty:
        return pd.DataFrame(columns=columns)

    feature_cols = artifact["feature_cols"]
    model = artifact.get("model")
    min_history_days = artifact.get("min_history_days", 60)
    rows = []

    for pid in product_ids:
        hist = panel[panel["product_id"] == pid].sort_values("date").reset_index(drop=True)
        if hist.empty:
            continue
        span_days = (hist["date"].max() - hist["date"].min()).days + 1
        if span_days < min_history_days:
            continue
        static = artifact.get("product_static", {}).get(int(pid), {})
        kategori_id = static.get("kategori_id", hist["kategori_id"].iloc[-1])
        harga_jual = static.get("harga_jual", hist["harga_jual"].iloc[-1])

        for _ in range(horizon_days):
            next_date = hist["date"].max() + pd.Timedelta(days=1)
            new_row = {
                "product_id": pid,
                "date": next_date,
                "qty": np.nan,  # target masa depan belum diketahui
                "is_promo": False,
                "kategori_id": kategori_id,
                "harga_jual": harga_jual,
            }
            extended = pd.concat([hist, pd.DataFrame([new_row])], ignore_index=True)
            feats = add_features(extended)
            # produk tunggal hanya punya satu kategori -> kolom kategori lain diisi 0
            for col in feature_cols:
                if col not in feats.columns:
                    feats[col] = 0
            last = feats.iloc[-1]
            if model is None:
                # baseline seasonal naive: nilai lag_7
                pred = last["lag_7"]
            else:
                X = last[feature_cols].astype(float).to_frame().T.values
                pred = model.predict(X)[0]
            pred = 0.0 if pd.isna(pred) else max(0.0, float(pred))
            new_row["qty"] = pred
            hist = pd.concat([hist, pd.DataFrame([new_row])], ignore_index=True)
            rows.append(
                {
                    "product_id": int(pid),
                    "forecast_date": next_date.date(),
                    "predicted_qty": float(math.ceil(round(pred, 6))),
                }
            )

    return pd.DataFrame(rows, columns=columns)
