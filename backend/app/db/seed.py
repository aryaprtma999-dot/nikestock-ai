"""Seed data demo NikeStock AI.

Membuat: 2 pengguna (admin, manager), 5 kategori, 16 produk, dan riwayat penjualan
simulasi +/- 18 bulan (540 hari) yang konsisten dengan ledger stok.

Catatan: data penjualan bersifat SIMULASI (bukan data penjualan Nike asli) dan dibuat
dengan seed acak tetap sehingga hasilnya deterministik.
"""
from __future__ import annotations

import math
from collections import defaultdict
from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal
from typing import Dict, List

import numpy as np
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.product import Category, Product
from app.models.sale import Sale
from app.models.stock import MovementType, StockMovement
from app.models.user import User, UserRole

DAYS_OF_HISTORY = 540
SIM_SEED = 2024

USERS = [
    {"nama": "Admin NikeStock", "email": "admin@nikestock.id", "password": "Admin123!", "role": UserRole.admin},
    {"nama": "Manager NikeStock", "email": "manager@nikestock.id", "password": "Manager123!", "role": UserRole.manager},
]

CATEGORIES = [
    ("Running", "Sepatu lari performa harian dan kompetisi"),
    ("Basketball", "Sepatu basket signature dan taktis"),
    ("Lifestyle", "Sepatu kasual dan ikonik sehari-hari"),
    ("Apparel", "Pakaian olahraga dan santai"),
    ("Accessories", "Tas, kaus kaki, dan perlengkapan pendukung"),
]

# (sku, nama, kategori, ukuran, warna, harga_jual, harga_modal, stok_minimum, lead_time_days, base_demand, trend)
PRODUCTS = [
    ("NK-RUN-001", "Nike Air Zoom Pegasus 41", "Running", "42", "Black", 1549000, 1120000, 12, 7, 3.2, 0.35),
    ("NK-RUN-002", "Nike Air Zoom Pegasus 41", "Running", "43", "White", 1549000, 1120000, 12, 7, 2.8, 0.30),
    ("NK-RUN-003", "Nike Vomero 17", "Running", "42", "Blue", 1899000, 1380000, 10, 10, 2.1, 0.15),
    ("NK-RUN-004", "Nike Infinity Run 4", "Running", "41", "Pink", 1699000, 1240000, 10, 9, 1.8, -0.10),
    ("NK-BSK-001", "Nike LeBron 21", "Basketball", "43", "Purple", 2499000, 1850000, 8, 14, 1.4, 0.20),
    ("NK-BSK-002", "Nike KD 17", "Basketball", "44", "Green", 2299000, 1700000, 8, 12, 1.2, -0.15),
    ("NK-BSK-003", "Nike Giannis Immortality 4", "Basketball", "42", "Black", 1299000, 950000, 10, 10, 1.9, 0.25),
    ("NK-LFS-001", "Nike Air Force 1 '07", "Lifestyle", "42", "White", 1549000, 1150000, 15, 7, 4.2, 0.20),
    ("NK-LFS-002", "Nike Air Force 1 '07", "Lifestyle", "43", "White", 1549000, 1150000, 15, 7, 3.8, 0.18),
    ("NK-LFS-003", "Nike Dunk Low Retro", "Lifestyle", "42", "Panda", 1699000, 1260000, 12, 8, 3.0, 0.10),
    ("NK-LFS-004", "Nike Air Max 90", "Lifestyle", "43", "Grey", 1899000, 1400000, 10, 9, 1.7, -0.10),
    ("NK-APP-001", "Nike Dri-FIT T-Shirt", "Apparel", "M", "Black", 449000, 300000, 25, 5, 7.5, 0.25),
    ("NK-APP-002", "Nike Tech Fleece Hoodie", "Apparel", "L", "Grey", 1799000, 1300000, 12, 10, 1.6, 0.40),
    ("NK-APP-003", "Nike Dri-FIT ADV Run Singlet", "Apparel", "M", "Blue", 749000, 520000, 18, 6, 3.4, 0.12),
    ("NK-ACC-001", "Nike Heritage Backpack", "Accessories", "All", "Black", 549000, 380000, 20, 5, 4.5, 0.20),
    ("NK-ACC-002", "Nike Everyday Cushioned Crew Socks (3-pack)", "Accessories", "L", "White", 249000, 160000, 30, 4, 9.0, 0.30),
]

WEEKDAY_FACTORS = [0.92, 0.90, 0.95, 1.00, 1.10, 1.35, 1.28]  # Senin .. Minggu

# Stok akhir beberapa produk sengaja dibuat rendah (di bawah stok minimum) lewat
# penyesuaian stock opname simulasi, agar fitur peringatan stok rendah dapat didemokan.
LOW_STOCK_TARGETS = {"NK-RUN-001": 5, "NK-BSK-001": 3, "NK-APP-002": 4}


def _ensure_users(db: Session) -> Dict[str, User]:
    users: Dict[str, User] = {}
    for item in USERS:
        user = db.execute(select(User).where(func.lower(User.email) == item["email"])).scalar_one_or_none()
        if user is None:
            user = User(nama=item["nama"], email=item["email"], password_hash=hash_password(item["password"]), role=item["role"], is_active=True)
            db.add(user)
            db.flush()
        users[item["role"].value] = user
    return users


def _ensure_catalog(db: Session) -> List[Product]:
    existing = db.execute(select(func.count()).select_from(Product)).scalar_one()
    if existing > 0:
        return []

    cat_map: Dict[str, Category] = {}
    for nama, deskripsi in CATEGORIES:
        cat = db.execute(select(Category).where(Category.nama == nama)).scalar_one_or_none()
        if cat is None:
            cat = Category(nama=nama, deskripsi=deskripsi)
            db.add(cat)
            db.flush()
        cat_map[nama] = cat

    products: List[Product] = []
    for sku, nama, kategori, ukuran, warna, harga_jual, harga_modal, stok_min, lead_time, _, _ in PRODUCTS:
        product = Product(
            sku=sku,
            nama=nama,
            kategori_id=cat_map[kategori].id,
            ukuran=ukuran,
            warna=warna,
            harga_jual=Decimal(harga_jual),
            harga_modal=Decimal(harga_modal),
            stok=0,
            stok_minimum=stok_min,
            lead_time_days=lead_time,
            is_active=True,
        )
        db.add(product)
        products.append(product)
    db.flush()
    return products


def _generate_demo_history(db: Session, products: List[Product], admin: User) -> int:
    end_day = date.today() - timedelta(days=1)
    start_day = end_day - timedelta(days=DAYS_OF_HISTORY - 1)
    days = [start_day + timedelta(days=i) for i in range(DAYS_OF_HISTORY)]
    invoice_counter: Dict[date, int] = defaultdict(int)
    total_sales = 0

    for idx, product in enumerate(products):
        _, _, _, _, _, harga_jual, _, _, _, base, trend = PRODUCTS[idx]
        rng = np.random.default_rng(SIM_SEED + idx * 17)
        phase = rng.uniform(0, 2 * math.pi)
        weekend_boost = rng.uniform(1.0, 1.12) if idx % 3 == 0 else 1.0

        stock = 0
        reorder_level = max(int(round(base * 10)), 20)
        restock_size = max(int(round(base * 30)), 40)
        restock_events = []  # (day, qty, before, after)
        sale_events = []  # (day, units, promo, before, after)

        for i, day in enumerate(days):
            if stock < reorder_level:
                qty_in = restock_size
                before = stock
                stock += qty_in
                restock_events.append((day, qty_in, before, stock))

            n = DAYS_OF_HISTORY - 1
            trend_factor = 1 + trend * ((i / n) - 0.5)
            monthly = 1 + 0.08 * math.sin(2 * math.pi * day.timetuple().tm_yday / 365 + phase)
            dow_factor = WEEKDAY_FACTORS[day.weekday()]
            if day.weekday() >= 5:
                dow_factor *= weekend_boost
            promo = bool(rng.random() < 0.05)
            promo_factor = rng.uniform(1.7, 2.4) if promo else 1.0
            spike = rng.uniform(1.4, 1.8) if (not promo and rng.random() < 0.025) else 1.0
            noise = float(rng.lognormal(mean=0.0, sigma=0.22))
            lam = max(base * trend_factor * monthly * dow_factor * promo_factor * spike * noise, 0.01)
            units = int(rng.poisson(lam))
            units = min(units, max(int(base * 4) + 6, 10))

            while units > stock:
                qty_in = restock_size
                before = stock
                stock += qty_in
                restock_events.append((day, qty_in, before, stock))

            if units > 0:
                before = stock
                stock -= units
                sale_events.append((day, units, promo, before, stock))

        # --- tulis ke database ---
        for day, qty_in, before, after in restock_events:
            db.add(
                StockMovement(
                    product_id=product.id,
                    tipe=MovementType.masuk,
                    jumlah=qty_in,
                    stok_sebelum=before,
                    stok_sesudah=after,
                    referensi_tipe="simulasi",
                    catatan="Restock berkala (simulasi data historis)",
                    created_by=admin.id,
                    created_at=datetime.combine(day, time(8, 0), tzinfo=timezone.utc),
                )
            )

        sales: List[Sale] = []
        for day, units, promo, before, after in sale_events:
            invoice_counter[day] += 1
            invoice_no = f"INV-{day:%Y%m%d}-{invoice_counter[day]:04d}"
            sales.append(
                Sale(
                    invoice_no=invoice_no,
                    product_id=product.id,
                    user_id=admin.id,
                    tanggal=day,
                    jumlah=units,
                    harga_satuan=Decimal(harga_jual),
                    total_harga=Decimal(harga_jual) * units,
                    is_promo=promo,
                    keterangan="Data historis simulasi",
                    created_at=datetime.combine(day, time(10, 0), tzinfo=timezone.utc),
                )
            )
        db.add_all(sales)
        db.flush()
        total_sales += len(sales)

        for sale, (day, units, promo, before, after) in zip(sales, sale_events):
            db.add(
                StockMovement(
                    product_id=product.id,
                    tipe=MovementType.penjualan,
                    jumlah=units,
                    stok_sebelum=before,
                    stok_sesudah=after,
                    referensi_tipe="sale",
                    referensi_id=sale.id,
                    catatan=f"Penjualan {sale.invoice_no}",
                    created_by=admin.id,
                    created_at=datetime.combine(day, time(10, 0), tzinfo=timezone.utc),
                )
            )
        sku = PRODUCTS[idx][0]
        target = LOW_STOCK_TARGETS.get(sku)
        if target is not None and stock > target:
            delta = stock - target
            db.add(
                StockMovement(
                    product_id=product.id,
                    tipe=MovementType.keluar,
                    jumlah=delta,
                    stok_sebelum=stock,
                    stok_sesudah=target,
                    referensi_tipe="opname",
                    catatan="Penyesuaian stock opname (simulasi)",
                    created_by=admin.id,
                    created_at=datetime.combine(end_day, time(17, 0), tzinfo=timezone.utc),
                )
            )
            stock = target
        product.stok = stock

    return total_sales


def seed_all(db: Session, with_demo_sales: bool = True) -> Dict[str, int]:
    if db.execute(select(func.count()).select_from(User)).scalar_one() > 0:
        return {"skipped": 1}

    users = _ensure_users(db)
    products = _ensure_catalog(db)
    sales_count = _generate_demo_history(db, products, users["admin"]) if with_demo_sales and products else 0
    db.commit()
    return {"users": len(users), "products": len(products), "sales": sales_count, "skipped": 0}


def main():
    from app.db.session import SessionLocal

    db = SessionLocal()
    try:
        result = seed_all(db)
        print("Seed selesai:", result)
    finally:
        db.close()


if __name__ == "__main__":
    main()
