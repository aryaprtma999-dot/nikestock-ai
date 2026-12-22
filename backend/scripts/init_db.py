"""Inisialisasi database: buat tabel lalu seed data demo.

Pemakaian (dari folder backend/):
    .venv/bin/python scripts/init_db.py          # buat tabel + seed bila kosong
    .venv/bin/python scripts/init_db.py --reset  # hapus semua tabel lalu buat ulang + seed
    .venv/bin/python scripts/init_db.py --no-sales
"""
import argparse
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import app.models  # noqa: F401  (memastikan semua model terdaftar di metadata)
from app.db.base import Base
from app.db.seed import seed_all
from app.db.session import SessionLocal, engine


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--reset", action="store_true", help="Drop semua tabel lalu buat ulang")
    parser.add_argument("--no-sales", action="store_true", help="Seed katalog saja tanpa riwayat penjualan")
    args = parser.parse_args()

    if args.reset:
        print("Menghapus semua tabel...")
        Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    print("Tabel siap.")

    db = SessionLocal()
    try:
        result = seed_all(db, with_demo_sales=not args.no_sales)
        if result.get("skipped"):
            print("Data pengguna sudah ada, seed dilewati (gunakan --reset untuk mengulang).")
        else:
            print(f"Seed selesai: {result['users']} pengguna, {result['products']} produk, {result['sales']} transaksi penjualan simulasi.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
