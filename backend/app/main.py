from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.api.router import api_router
from app.core.config import get_settings
from app.db.session import engine

settings = get_settings()

app = FastAPI(
    title="NikeStock AI API",
    description="API pengelolaan stok, penjualan, prediksi permintaan (Machine Learning), dan rekomendasi restock produk Nike.",
    version="1.0.0",
)

_cors_origins = settings.cors_origin_list
_allow_all_origins = "*" in _cors_origins
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"] if _allow_all_origins else _cors_origins,
    # Autentikasi memakai Bearer token (bukan cookie), sehingga wildcard tidak butuh credentials
    allow_credentials=not _allow_all_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router)


@app.get("/api/health", tags=["health"])
def health():
    db_status = "connected"
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except Exception:
        db_status = "disconnected"
    return {"status": "ok", "database": db_status}


@app.get("/", include_in_schema=False)
def root():
    return {"name": "NikeStock AI API", "docs": "/docs", "health": "/api/health"}
