# 02 — Struktur Proyek & Arsitektur

## 1. Arsitektur Umum

```mermaid
flowchart LR
    subgraph Client["Browser"]
        UI["React SPA<br/>(Vite + Tailwind + Recharts)"]
    end
    subgraph Server["Backend Lokal"]
        API["FastAPI<br/>REST + JWT + RBAC"]
        SVC["Service Layer<br/>stok, penjualan, ML, restock"]
        ML["Pipeline Scikit-learn<br/>fitur → latih → evaluasi → simpan"]
        ART[("artifacts/<br/>model .joblib + metadata")]
    end
    DB[("PostgreSQL<br/>nikestock_ai")]
    UI -- "HTTP JSON /api/*" --> API
    API --> SVC
    SVC --> ML
    ML --> ART
    SVC --> DB
    ML -- "baca sales" --> DB
```

- **Frontend** hanya berbicara dengan REST API (`/api/*`), menyimpan JWT di `localStorage`, dan mengatur tampilan menu berdasarkan role.
- **Backend** memisahkan `api/routes` (HTTP), `services` (aturan bisnis), `models` (ORM), `ml` (pipeline AI).
- **Database** PostgreSQL sebagai satu-satunya sumber kebenaran data operasional & hasil ML.
- **Artefak model** disimpan di filesystem, metadatanya di tabel `model_runs`.

## 2. Struktur Direktori

```text
UAS NIKE/
├── README.md                         # Ringkasan, cara menjalankan, akun demo
├── docs/
│   ├── 01-analisis-kebutuhan.md
│   ├── 02-struktur-proyek.md
│   ├── 03-erd.md
│   └── 04-rencana-pengerjaan.md
├── backend/
│   ├── app/
│   │   ├── main.py                   # Factory FastAPI, CORS, router, startup
│   │   ├── core/
│   │   │   ├── config.py             # Pydantic Settings dari .env
│   │   │   ├── security.py           # hash password, buat/verifikasi JWT
│   │   │   └── deps.py               # get_db, get_current_user, require_role
│   │   ├── db/
│   │   │   ├── session.py            # engine + SessionLocal
│   │   │   ├── base.py               # Base, import semua model
│   │   │   └── seed.py               # seed users, kategori, produk, penjualan demo
│   │   ├── models/                   # SQLAlchemy ORM
│   │   │   ├── user.py
│   │   │   ├── product.py            # Category, Product
│   │   │   ├── stock.py              # StockMovement
│   │   │   ├── sale.py
│   │   │   ├── ml.py                 # ModelRun, Prediction
│   │   │   └── recommendation.py
│   │   ├── schemas/                  # Pydantic request/response
│   │   │   ├── auth.py, user.py, product.py, stock.py, sale.py,
│   │   │   ├── dashboard.py, ml.py, recommendation.py, report.py
│   │   ├── api/
│   │   │   ├── router.py             # gabungan semua route /api
│   │   │   └── routes/
│   │   │       ├── auth.py, users.py, categories.py, products.py,
│   │   │       ├── stock.py, sales.py, dashboard.py,
│   │   │       ├── ml.py, recommendations.py, reports.py
│   │   ├── services/
│   │   │   ├── stock_service.py      # apply_movement (row lock, ledger)
│   │   │   ├── sale_service.py       # catat penjualan + kurangi stok
│   │   │   ├── ml_service.py         # orkestrasi train & predict
│   │   │   ├── recommendation_service.py
│   │   │   ├── dashboard_service.py
│   │   │   └── report_service.py
│   │   └── ml/
│   │       ├── dataset.py            # panel harian, fitur lag/rolling/kalender
│   │       ├── train.py              # kandidat model, split waktu, evaluasi
│   │       ├── predict.py            # forecast rekursif H hari
│   │       └── artifacts/            # .joblib + .json (di-gitignore)
│   ├── tests/
│   │   ├── conftest.py               # DB uji terpisah: nikestock_test
│   │   └── test_app.py               # 10 tes integrasi berurutan (auth, stok, ML, restock, laporan)
│   ├── scripts/
│   │   └── init_db.py                # buat tabel + seed (--reset untuk ulang)
│   ├── index.py                      # entrypoint Vercel (meneruskan app FastAPI)
│   ├── vercel.json                   # konfigurasi Vercel Function (maxDuration, excludeFiles)
│   ├── .python-version               # Python 3.12 untuk runtime Vercel
│   ├── Dockerfile                    # alternatif hosting container
│   ├── requirements.txt              # dependensi runtime (cloud)
│   ├── requirements-dev.txt          # + pytest, httpx, pgserver (lokal)
│   └── .env.example
├── frontend/
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js                # proxy /api → http://127.0.0.1:8000
│   ├── tailwind.config.js
│   ├── postcss.config.js
│   ├── vercel.json                   # konfigurasi deploy Vercel (SPA rewrites)
│   ├── e2e-smoke.mjs                 # smoke test browser (Playwright + Chrome)
│   ├── .env.example
│   └── src/
│       ├── main.jsx
│       ├── App.jsx                   # definisi route + proteksi role
│       ├── index.css
│       ├── api/
│       │   ├── client.js             # axios instance + interceptor JWT/401
│       │   └── endpoints.js          # fungsi per resource
│       ├── context/
│       │   └── AuthContext.jsx
│       ├── layouts/
│       │   └── AppLayout.jsx         # sidebar + topbar, menu per role
│       ├── components/
│       │   ├── ui/                   # Card, Button, Modal, Table, Badge, Pagination, Toast
│       │   └── charts/               # SalesTrendChart, ForecastChart, StockByCategoryChart
│       ├── pages/
│       │   ├── LoginPage.jsx
│       │   ├── DashboardPage.jsx
│       │   ├── ProductsPage.jsx
│       │   ├── InventoryPage.jsx
│       │   ├── SalesPage.jsx
│       │   ├── ForecastPage.jsx
│       │   ├── RecommendationsPage.jsx
│       │   ├── ReportsPage.jsx
│       │   └── UsersPage.jsx
│       └── utils/
│           ├── format.js             # format rupiah, tanggal, angka
│           └── roles.js
└── scripts/
    ├── setup.sh                      # buat venv, install dependensi, npm install, .env, seed
    ├── dev.sh                        # jalankan backend + frontend sekaligus
    └── pg.sh                         # start/status PostgreSQL lokal (pgserver)
```

> Catatan: folder `backend/app/ml/artifacts/` dan `node_modules/`, `.venv/`, `.env`, `*.joblib` tidak di-commit.

## 3. Rancangan REST API

Base URL: `http://127.0.0.1:8000/api` (Swagger di `/docs`).

Format respons sukses: data langsung (objek/array) atau `{ items, total, page, size }` untuk daftar.
Format error: `{ "detail": "pesan" }` dengan status HTTP yang sesuai (401, 403, 404, 409, 422).

### Auth & Pengguna
| Method | Endpoint | Role | Keterangan |
|---|---|---|---|
| POST | `/auth/login` | publik | Body `{email, password}` → `{access_token, token_type, user}` |
| GET | `/auth/me` | semua | Profil pengguna login |
| GET | `/users` | admin | Daftar pengguna |
| POST | `/users` | admin | Tambah pengguna |
| PATCH | `/users/{id}` | admin | Ubah nama/role/status aktif |

### Kategori & Produk
| Method | Endpoint | Role | Keterangan |
|---|---|---|---|
| GET | `/categories` | semua | Daftar kategori + jumlah produk |
| POST | `/categories` | admin | Tambah kategori |
| PATCH | `/categories/{id}` | admin | Ubah kategori |
| GET | `/products` | semua | Filter `search, category_id, low_stock, is_active, page, size` |
| GET | `/products/{id}` | semua | Detail produk |
| POST | `/products` | admin | Tambah produk |
| PATCH | `/products/{id}` | admin | Ubah produk (bukan stok langsung) |
| DELETE | `/products/{id}` | admin | Nonaktifkan (soft delete) |

### Stok
| Method | Endpoint | Role | Keterangan |
|---|---|---|---|
| GET | `/stock/movements` | semua | Filter `product_id, type, start_date, end_date, page, size` |
| POST | `/stock/movements` | admin | Body `{product_id, type: masuk\|keluar\|penyesuaian, quantity, note}` |
| GET | `/stock/low` | semua | Produk dengan `stok <= stok_minimum` |

### Penjualan
| Method | Endpoint | Role | Keterangan |
|---|---|---|---|
| GET | `/sales` | semua | Filter `start_date, end_date, product_id, search, page, size` |
| POST | `/sales` | admin | Body `{product_id, date, quantity, unit_price?, is_promo, note?}` → invoice otomatis, stok berkurang |

### Dashboard
| Method | Endpoint | Role | Keterangan |
|---|---|---|---|
| GET | `/dashboard/summary` | semua | Semua KPI kartu |
| GET | `/dashboard/sales-trend?days=30` | semua | Tren penjualan harian |
| GET | `/dashboard/top-products?limit=5` | semua | Produk terlaris 30 hari |
| GET | `/dashboard/stock-by-category` | semua | Distribusi stok per kategori |

### Machine Learning
| Method | Endpoint | Role | Keterangan |
|---|---|---|---|
| POST | `/ml/train` | admin | Latih ulang model dari data `sales`; simpan `model_runs`; aktifkan terbaik |
| GET | `/ml/models` | semua | Riwayat pelatihan + metrik |
| GET | `/ml/models/active` | semua | Model aktif + metrik (404 bila belum ada) |
| POST | `/ml/predict` | admin | Body `{horizon_days: 7\|14\|30}` → buat `predictions` + rekomendasi |
| GET | `/ml/predictions?horizon=7&product_id=` | semua | Ringkasan per produk: total, rata-rata harian, deret harian, status |
| GET | `/ml/forecast/{product_id}` | semua | Detail deret prediksi + histori aktual untuk grafik |

### Rekomendasi Restock
| Method | Endpoint | Role | Keterangan |
|---|---|---|---|
| GET | `/recommendations` | semua | Filter `status, urgency, product_id`; default rekomendasi aktif terbaru |
| POST | `/recommendations/generate` | admin | Buat ulang dari prediksi model aktif |
| POST | `/recommendations/{id}/approve` | manager | `menunggu → disetujui` |
| POST | `/recommendations/{id}/reject` | manager | `menunggu → ditolak` + catatan |
| POST | `/recommendations/{id}/receive` | admin | `disetujui → diterima`; menambah stok via mutasi `masuk` |

### Laporan
| Method | Endpoint | Role | Keterangan |
|---|---|---|---|
| GET | `/reports/sales?start_date=&end_date=&group_by=product\|category\|day&format=json\|csv` | semua | Laporan penjualan |
| GET | `/reports/stock-movements?start_date=&end_date=&product_id=&format=json\|csv` | semua | Kartu stok / mutasi |
| GET | `/reports/forecast?format=json\|csv` | semua | Prediksi & rekomendasi aktif |
| GET | `/reports/model-performance?format=json\|csv` | semua | Performa model & baseline |

## 4. Konvensi Teknis

- **Bahasa kode:** identifier Inggris (konsisten), teks UI & pesan error berbahasa Indonesia. Nama tabel/kolom Inggris agar rapi di kode dan ERD.
- **Backend:** Python 3.9, FastAPI, SQLAlchemy 2.x, Pydantic v2, PyJWT, `passlib`/`bcrypt` (atau hashing setara), `joblib`, `pandas`, `numpy`, `scikit-learn`, `pytest`, `httpx`. Versi di-*pin* di `requirements.txt`.
- **Frontend:** React 18, Vite, React Router 6, Axios, Tailwind CSS 3, Recharts, `lucide-react`.
- **Auth:** `Authorization: Bearer <token>`; frontend melakukan redirect ke `/login` saat 401.
- **Tanggal:** format ISO `YYYY-MM-DD` untuk tanggal; timestamp UTC.
- **Nominal:** dikirim sebagai number/string desimal dan diformat Rupiah di frontend.

### Variabel Lingkungan (`.env`)

```dotenv
# backend/.env
DATABASE_URL=postgresql+psycopg2://postgres:postgres@127.0.0.1:5432/nikestock_ai
JWT_SECRET=ganti-dengan-string-acak-panjang
JWT_ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=480
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
ML_ARTIFACT_DIR=app/ml/artifacts
SEED_DEMO_DATA=true
```

```dotenv
# frontend/.env
VITE_API_BASE_URL=/api
```

## 5. Akun Demo (dibuat oleh seed)

| Role | Email | Password |
|---|---|---|
| Admin | `admin@nikestock.id` | `Admin123!` |
| Manager | `manager@nikestock.id` | `Manager123!` |

> Kredensial demo hanya untuk lingkungan lokal/UAS dan tercantum di README.
