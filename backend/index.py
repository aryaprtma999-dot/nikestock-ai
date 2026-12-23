"""Entrypoint Vercel (framework preset FastAPI).

Vercel mencari variabel `app` pada index.py / app.py / server.py / main.py.
File ini hanya meneruskan aplikasi FastAPI dari paket `app` (app/main.py) agar
dapat dijalankan sebagai Vercel Function, sementara pengembangan lokal tetap
memakai `uvicorn app.main:app`.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from app.main import app  # noqa: E402,F401
