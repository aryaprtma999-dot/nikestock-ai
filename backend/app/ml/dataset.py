"""Pembentukan dataset & fitur untuk prediksi permintaan harian per produk."""
from __future__ import annotations

from typing import List, Tuple

import pandas as pd

LAGS = [1, 2, 3, 7, 14, 28]
ROLL_WINDOWS = [7, 14, 28]
ROLL_STD_WINDOWS = [7, 28]
MIN_HISTORY_DAYS = 60

BASE_FEATURES = (
    [f"lag_{k}" for k in LAGS]
    + [f"rolling_mean_{w}" for w in ROLL_WINDOWS]
    + [f"rolling_std_{w}" for w in ROLL_STD_WINDOWS]
    + ["day_of_week", "is_weekend", "day_of_month", "month", "week_of_year", "is_promo", "harga_jual"]
)


def build_daily_panel(sales_df: pd.DataFrame, products_df: pd.DataFrame, start=None, end=None) -> pd.DataFrame:
    """Panel harian lengkap: setiap produk x setiap tanggal dalam rentang, hari tanpa penjualan = 0.

    sales_df    : kolom product_id, tanggal, jumlah, is_promo
    products_df : kolom id, kategori_id, harga_jual
    """
    empty_cols = ["product_id", "date", "qty", "is_promo", "kategori_id", "harga_jual"]
    if sales_df.empty or products_df.empty:
        return pd.DataFrame(columns=empty_cols)

    sales = sales_df.copy()
    sales["tanggal"] = pd.to_datetime(sales["tanggal"])
    sales["is_promo"] = sales["is_promo"].astype(bool)
    start_ts = pd.Timestamp(start) if start is not None else sales["tanggal"].min()
    end_ts = pd.Timestamp(end) if end is not None else sales["tanggal"].max()
    dates = pd.date_range(start_ts, end_ts, freq="D")

    prods = products_df.rename(columns={"id": "product_id"}).copy()
    agg = (
        sales.groupby(["product_id", "tanggal"], as_index=False)
        .agg(qty=("jumlah", "sum"), is_promo=("is_promo", "max"))
    )
    index = pd.MultiIndex.from_product([prods["product_id"].tolist(), dates], names=["product_id", "tanggal"])
    panel = pd.DataFrame(index=index).reset_index()
    panel = panel.merge(agg, on=["product_id", "tanggal"], how="left")
    panel["qty"] = panel["qty"].fillna(0).astype(float)
    panel["is_promo"] = panel["is_promo"].eq(True)
    panel = panel.merge(prods[["product_id", "kategori_id", "harga_jual"]], on="product_id", how="left")

    # Produk yang baru mulai terjual tidak diberi baris nol sebelum tanggal penjualan pertamanya
    first_sale = sales.groupby("product_id")["tanggal"].min().rename("first_sale")
    panel = panel.merge(first_sale, on="product_id", how="left")
    panel = panel[panel["first_sale"].isna() | (panel["tanggal"] >= panel["first_sale"])].drop(columns=["first_sale"])
    panel = panel.rename(columns={"tanggal": "date"}).sort_values(["product_id", "date"]).reset_index(drop=True)
    return panel


def add_features(panel: pd.DataFrame) -> pd.DataFrame:
    """Tambahkan fitur lag, rolling (di-shift 1 hari agar tidak bocor), kalender, promo, kategori one-hot."""
    df = panel.sort_values(["product_id", "date"]).reset_index(drop=True).copy()
    g = df.groupby("product_id", sort=False)["qty"]
    for k in LAGS:
        df[f"lag_{k}"] = g.shift(k)
    for w in ROLL_WINDOWS:
        df[f"rolling_mean_{w}"] = g.transform(lambda s, w=w: s.shift(1).rolling(w, min_periods=w).mean())
    for w in ROLL_STD_WINDOWS:
        df[f"rolling_std_{w}"] = g.transform(lambda s, w=w: s.shift(1).rolling(w, min_periods=w).std())

    df["day_of_week"] = df["date"].dt.dayofweek.astype(int)
    df["is_weekend"] = (df["day_of_week"] >= 5).astype(int)
    df["day_of_month"] = df["date"].dt.day.astype(int)
    df["month"] = df["date"].dt.month.astype(int)
    df["week_of_year"] = df["date"].dt.isocalendar().week.astype(int)
    df["is_promo"] = df["is_promo"].astype(int)
    df["harga_jual"] = df["harga_jual"].astype(float)

    categories = sorted(int(c) for c in df["kategori_id"].dropna().unique().tolist())
    for c in categories:
        df[f"cat_{c}"] = (df["kategori_id"] == c).astype(int)
    return df


def feature_columns(df: pd.DataFrame) -> List[str]:
    cat_cols = sorted([c for c in df.columns if c.startswith("cat_")], key=lambda x: int(x.split("_")[1]))
    return BASE_FEATURES + cat_cols


def eligible_product_ids(sales_df: pd.DataFrame, products_df: pd.DataFrame = None) -> List[int]:
    """Produk dengan riwayat penjualan minimal MIN_HISTORY_DAYS hari (dari penjualan pertama s.d. terakhir)."""
    if sales_df.empty:
        return []
    sales = sales_df.copy()
    sales["tanggal"] = pd.to_datetime(sales["tanggal"])
    grouped = sales.groupby("product_id")["tanggal"].agg(["min", "max"])
    span = (grouped["max"] - grouped["min"]).dt.days + 1
    ids = sorted(int(pid) for pid in span[span >= MIN_HISTORY_DAYS].index.tolist())
    if products_df is not None and "id" in products_df.columns:
        valid = set(int(x) for x in products_df["id"].tolist())
        ids = [pid for pid in ids if pid in valid]
    return ids


def build_training_matrix(panel: pd.DataFrame, eligible_ids: List[int]) -> Tuple[pd.DataFrame, pd.DataFrame, List[str], List[int]]:
    """Kembalikan (data_berfitur, matriks_siap_latih, kolom_fitur, product_id_eligible)."""
    feat_df = add_features(panel)
    feat_cols = feature_columns(feat_df)

    feat_df = feat_df[feat_df["product_id"].isin(eligible_ids)].reset_index(drop=True)
    eligible = sorted(int(pid) for pid in feat_df["product_id"].unique().tolist())
    matrix = feat_df.dropna(subset=feat_cols + ["qty"]).reset_index(drop=True)
    return feat_df, matrix, feat_cols, eligible
