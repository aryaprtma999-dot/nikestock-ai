# NikeStock AI

Aplikasi web pengelolaan stok produk Nike dan prediksi kebutuhan restock berbasis Machine Learning.
Dibangun untuk **UAS AI dalam Bisnis** dengan **React + FastAPI + PostgreSQL + Scikit-learn**.

![Dashboard NikeStock AI](docs/screenshots/02-dashboard.png)

## Daftar Isi

- [Fitur](#fitur)
- [Peran Pengguna](#peran-pengguna)
- [Tangkapan Layar](#tangkapan-layar)
- [Arsitektur & Teknologi](#arsitektur--teknologi)
- [Cara Menjalankan](#cara-menjalankan)
- [Akun Demo & Alur Penggunaan](#akun-demo--alur-penggunaan)
- [Machine Learning: Prediksi Permintaan](#machine-learning-prediksi-permintaan)
- [Rekomendasi Restock](#rekomendasi-restock)
- [Data Demo (Simulasi)](#data-demo-simulasi)
- [Pengujian](#pengujian)
- [Dokumentasi Perencanaan](#dokumentasi-perencanaan)

## Fitur

- **Autentikasi & RBAC** — login JWT, password ter-hash (bcrypt), dua role: Admin & Manager.
- **Dashboard** — KPI penjualan 30 hari & pertumbuhan omzet, nilai persediaan, produk stok rendah, rekomendasi menunggu, MAPE model aktif; grafik tren penjualan, top 5 produk, distribusi stok per kategori.
- **Produk & Kategori** — CRUD produk (SKU unik, harga jual/modal, stok minimum, lead time), soft delete, kelola kategori.
- **Stok** — mutasi masuk/keluar/penyesuaian dengan *ledger* audit (stok sebelum → sesudah), peringatan stok rendah.
- **Penjualan** — pencatatan transaksi dengan nomor invoice otomatis; stok berkurang dalam transaksi database yang sama.
- **Prediksi Permintaan (AI)** — model Scikit-learn dilatih dari data penjualan di database; horizon 7/14/30 hari; grafik historis vs prediksi per produk; riwayat pelatihan & perbandingan metrik.
- **Rekomendasi Restock** — safety stock, reorder point, kuantitas, urgensi, estimasi biaya, alasan perhitungan; alur **Manager menyetujui/menolak → Admin menerima barang** (stok bertambah otomatis).
- **Laporan** — penjualan (per produk/kategori/hari), mutasi stok, prediksi & restock, performa model; semua dapat diekspor CSV.
- **Manajemen Pengguna** — Admin dapat menambah, mengubah role, dan menonaktifkan akun.

## Peran Pengguna

| Modul | Admin | Manager |
|---|---|---|
| Dashboard, prediksi, laporan | ✅ | ✅ |
| Produk & kategori — ubah data | ✅ | ❌ (lihat saja) |
| Stok — catat mutasi | ✅ | ❌ (lihat saja) |
| Penjualan — catat transaksi | ✅ | ❌ (lihat saja) |
| Latih model & jalankan prediksi | ✅ | ❌ |
| Rekomendasi restock — setujui/tolak | ❌ | ✅ |
| Rekomendasi restock — terima barang | ✅ | ❌ |
| Manajemen pengguna | ✅ | ❌ |

Pemisahan tugas: **Manager memutuskan, Admin mengeksekusi.**

## Tangkapan Layar

| Prediksi Permintaan AI | Detail Prediksi & Grafik |
|---|---|
| ![Prediksi AI](docs/screenshots/03-prediksi-ai.png) | ![Detail prediksi](docs/screenshots/04-detail-prediksi.png) |

| Rekomendasi Restock (Manager) | Detail Perhitungan |
|---|---|
| ![Rekomendasi restock](docs/screenshots/07-rekomendasi-restock-manager.png) | ![Perhitungan restock](docs/screenshots/08-detail-perhitungan-restock.png) |

| Laporan Performa Model | Halaman Login |
|---|---|
| ![Performa model](docs/screenshots/06-laporan-performa-model.png) | ![Login](docs/screenshots/01-login.png) |

## Arsitektur & Teknologi

```text
React SPA (Vite, Tailwind, Recharts)  ──HTTP /api──▶  FastAPI (JWT, RBAC)
                                                         │
                                     ┌───────────────────┼────────────────────┐
                                     ▼                   ▼                    ▼
                            Service Layer        Pipeline ML           PostgreSQL
                       (stok, penjualan,     (pandas → fitur →      (users, products,
                        restock, laporan)     RF/HGB → evaluasi)     sales, predictions, …)
                                                     │
                                                     ▼
                                           artifacts/*.joblib + metadata
```

| Bagian | Teknologi |
|---|---|
| Frontend | React 18, Vite, React Router, Axios, Tailwind CSS, Recharts, lucide-react |
| Backend | Python 3.9, FastAPI, SQLAlchemy 2, Pydantic v2, PyJWT, bcrypt |
| Machine Learning | Scikit-learn (RandomForestRegressor, HistGradientBoostingRegressor), pandas, NumPy, joblib |
| Database | PostgreSQL (lokal via `pgserver`, tanpa Docker) |
| Pengujian | pytest + FastAPI TestClient; smoke test browser dengan Playwright (Chrome) |

Struktur folder lengkap: lihat [docs/02-struktur-proyek.md](docs/02-struktur-proyek.md).

```text
UAS NIKE/
├── backend/           FastAPI + ML pipeline + tes + seed
├── frontend/          React SPA
├── docs/              analisis kebutuhan, struktur, ERD, rencana, tangkapan layar
├── scripts/           setup.sh · dev.sh · pg.sh
└── README.md
```

## Cara Menjalankan

**Prasyarat:** Python 3.9+, Node.js LTS (v18+), koneksi internet untuk instalasi pertama. PostgreSQL lokal disediakan otomatis oleh paket pip `pgserver` (tidak perlu Docker/Homebrew).

### Cara cepat (setup sekali jalan)

```bash
bash scripts/setup.sh     # venv + dependensi + .env + PostgreSQL + seed demo
bash scripts/dev.sh       # jalankan backend (127.0.0.1:8000) & frontend (127.0.0.1:5173)
```

Buka **http://127.0.0.1:5173**.

> Jika Node.js tidak ada di PATH tetapi terpasang di `~/.local/node`, skrip `setup.sh` dan `dev.sh` otomatis memakainya.

### Cara manual

```bash
# 1) Backend
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements-dev.txt   # prod deps + pytest/httpx/pgserver (lokal)
cp .env.example .env            # sesuaikan DATABASE_URL & JWT_SECRET
bash ../scripts/pg.sh start     # PostgreSQL lokal (socket di ~/.local/share/nikestock-pgdata)
.venv/bin/python scripts/init_db.py --reset

# 2) Jalankan API
.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
# Swagger UI: http://127.0.0.1:8000/docs · health: http://127.0.0.1:8000/api/health

# 3) Frontend (terminal terpisah)
cd frontend
npm install
npm run dev                     # http://127.0.0.1:5173 (proxy /api → 127.0.0.1:8000)
```

### Variabel lingkungan

`backend/.env` (contoh ada di `backend/.env.example`):

| Variabel | Keterangan |
|---|---|
| `DATABASE_URL` | URL SQLAlchemy ke PostgreSQL. Default lokal memakai Unix socket `pgserver`. |
| `JWT_SECRET`, `JWT_ALGORITHM`, `ACCESS_TOKEN_EXPIRE_MINUTES` | Konfigurasi token JWT. |
| `CORS_ORIGINS` | Origin frontend yang diizinkan (dipisah koma). |
| `ML_ARTIFACT_DIR` | Folder penyimpanan artefak model `.joblib` + metadata `.json`. |
| `SEED_DEMO_DATA` | Menandai data demo. |

`frontend/.env`: `VITE_API_BASE_URL=/api` (default; di produksi dapat diisi URL absolut backend).

## Akun Demo & Alur Penggunaan

| Role | Email | Password |
|---|---|---|
| Admin | `admin@nikestock.id` | `Admin123!` |
| Manager | `manager@nikestock.id` | `Manager123!` |

Di halaman login tersedia kartu akun demo yang otomatis mengisi kredensial.

**Skenario demo yang disarankan**

1. Login **Admin** → lihat **Dashboard** (KPI, tren penjualan, stok rendah, top produk).
2. Buka **Prediksi AI** → klik **Latih Model** (atau *Latih Ulang Model*). Sistem melatih Random Forest & HistGradientBoosting, mengevaluasi terhadap baseline, dan mengaktifkan model terbaik.
3. Pilih horizon **7/14/30 hari** → klik **Jalankan Prediksi**. Prediksi harian tiap produk dan rekomendasi restock dibuat.
4. Klik **Lihat grafik** pada salah satu produk untuk melihat historis 90 hari vs prediksi beserta rinciannya.
5. Login **Manager** → buka **Rekomendasi Restock** → klik ikon kalkulator untuk melihat perhitungan, lalu **Setujui** atau **Tolak**.
6. Login **Admin** → **Rekomendasi Restock** → **Terima Barang** pada rekomendasi yang disetujui. Stok bertambah dan mutasi `masuk` tercatat di menu **Stok**.
7. Buka **Laporan** → pilih tab → **Unduh CSV**.

Data awal sudah berisi model aktif, hasil prediksi 14 hari, dan rekomendasi restock sehingga halaman langsung terisi. Database dapat dikembalikan ke kondisi awal kapan saja:

```bash
cd backend && .venv/bin/python scripts/init_db.py --reset
# lalu latih model & jalankan prediksi lagi dari menu Prediksi AI
```

## Machine Learning: Prediksi Permintaan

Semua angka prediksi berasal dari model yang dilatih dari tabel `sales` di database — **tidak ada hasil prediksi yang di-hardcode**.

### Masalah & target
- Regresi *time series* harian per produk dengan **satu model global** lintas produk (lebih stabil saat data per produk terbatas).
- Target: total unit terjual produk pada hari tertentu (hari tanpa penjualan = 0).
- Horizon: 7, 14, atau 30 hari ke depan, diprediksi **rekursif harian** (hasil hari ini menjadi input lag hari berikutnya), tidak negatif dan dibulatkan ke atas.

### Fitur (25+ fitur)
| Kelompok | Fitur |
|---|---|
| Lag | `lag_1`, `lag_2`, `lag_3`, `lag_7`, `lag_14`, `lag_28` |
| Rolling (di-*shift* 1 hari agar tidak bocor) | `rolling_mean_7/14/28`, `rolling_std_7/28` |
| Kalender | `day_of_week`, `is_weekend`, `day_of_month`, `month`, `week_of_year` |
| Promo & harga | `is_promo`, `harga_jual` |
| Produk | one-hot kategori (`cat_<id>`) |

Produk dianggap layak diprediksi bila rentang penjualan pertama–terakhirnya minimal **60 hari**; produk baru dengan histori pendek dilewati dan dilaporkan di UI.

### Pelatihan & evaluasi
1. Panel harian lengkap produk × tanggal (hari kosong = 0) → fitur.
2. **Split berbasis waktu**: 80% tanggal paling awal untuk latih, 20% terakhir untuk uji (bukan acak).
3. Kandidat: **RandomForestRegressor** dan **HistGradientBoostingRegressor**; pembanding **baseline seasonal naive** (prediksi = penjualan 7 hari sebelumnya pada baris uji yang sama).
4. Metrik uji: **MAE, RMSE, MAPE, R²**.
5. Model terpilih = MAE uji terkecil di antara semua kandidat (termasuk baseline). Jika baseline lebih baik, baseline yang dipakai dan dicatat jujur.
6. **Refit akhir**: setelah terpilih, model dilatih ulang pada **100% data** agar pola permintaan terbaru ikut dipelajari. Metrik yang dilaporkan tetap metrik uji holdout.
7. Artefak model disimpan di database (`model_runs.artifact`, bytea) sehingga tetap ada di hosting tanpa disk permanen; di lokal juga ditulis salinan `model_<versi>.joblib` + metadata `.json`. Setiap pelatihan tercatat di tabel `model_runs` (versi, rentang data, jumlah baris, fitur, hyperparameter, metrik, durasi, pelaku). Hanya satu model aktif.

### Hasil pada data demo (seed ±18 bulan, 16 produk, 7.859 transaksi)

| Kandidat | MAE (unit/hari) | RMSE | MAPE | R² |
|---|---|---|---|---|
| Random Forest | 1,86 | 2,54 | 57,7% | 0,549 |
| **HistGradientBoosting** (terpilih) | **1,84** | **2,54** | **54,1%** | **0,549** |
| Seasonal Naive (baseline) | 2,59 | 3,56 | 79,6% | 0,109 |

MAPE terlihat tinggi karena banyak produk berpenjualan kecil per hari (1–3 unit) dan ada hari bernilai nol; MAE/RMSE lebih informatif di sini. Angka aktual ditampilkan langsung di halaman **Prediksi AI** dan dapat berubah bila data penjualan berubah.

### Bukti tidak hardcode
- Tanpa model aktif, endpoint prediksi mengembalikan `404` — UI menampilkan ajakan melatih model, bukan angka palsu.
- Model baru hasil pelatihan ulang belum memiliki prediksi sampai `Jalankan Prediksi` dieksekusi.
- Tes otomatis `test_09_anti_hardcode_retrain_changes_prediction` menambah penjualan drastis untuk satu produk, melatih ulang, menjalankan prediksi, dan memastikan prediksi produk tersebut naik signifikan.
- Menerima restock menambah stok; prediksi berikutnya dan rekomendasi otomatis menyesuaikan stok terbaru.

## Rekomendasi Restock

Untuk setiap produk dengan prediksi harian $\hat d_1,\dots,\hat d_H$ ($H$ = horizon / periode):

| Komponen | Rumus |
|---|---|
| Prediksi permintaan periode | $D_H = \sum_{t=1}^{H} \hat d_t$ |
| Safety stock | $SS = z \cdot \sigma \cdot \sqrt{LT}$, $z = 1{,}65$ (service level 95%), $\sigma$ = standar deviasi penjualan harian 90 hari terakhir |
| Reorder point | $ROP = \sum_{t=1}^{LT}\hat d_t + SS$ |
| Stok tersedia | $A = \text{stok} + \text{on order}$ |
| Kuantitas restock | $Q = \max(0, \lceil D_H + SS - A \rceil)$ |
| Estimasi biaya | $Q \times \text{harga modal}$ |
| Urgensi | `kritis` bila $A \le SS$; `tinggi` bila $A < ROP$; `sedang` bila $Q > 0$ |

- Produk dengan $Q = 0$ tidak dibuatkan rekomendasi (ditandai "stok mencukupi" di halaman prediksi).
- `on order` = total kuantitas rekomendasi berstatus `disetujui` yang belum diterima.
- Siklus status: `menunggu` → `disetujui`/`ditolak` (Manager) → `diterima` (Admin, stok bertambah + mutasi `masuk`). Rekomendasi `menunggu` lama menjadi `kedaluwarsa` saat prediksi baru dibuat.

## Data Demo (Simulasi)

Proyek akademik ini **tidak menggunakan data penjualan internal Nike yang asli**. Seed membuat riwayat penjualan **simulasi** 540 hari (30 Jun 2025 – 21 Des 2026) untuk 16 produk fiktif realistis (kategori Running, Basketball, Lifestyle, Apparel, Accessories) dengan pola:
- tren pertumbuhan/penurunan per produk,
- musiman mingguan (akhir pekan lebih ramai) dan musiman tahunan,
- hari promo acak (±5% hari, lonjakan 1,7–2,4×) dan spike acak,
- noise acak; RNG deterministik (hasil seed selalu sama).

Seluruh stok dan mutasi (restock berkala simulasi, penjualan, penyesuaian stock opname) konsisten dengan ledger. Jika data penjualan asli diinput melalui menu Penjualan (atau impor ke tabel `sales`), pelatihan berikutnya otomatis memakai data tersebut.

## Deployment (Permanen — tanpa bergantung komputer lokal)

| Layanan | URL | Hosting |
|---|---|---|
| **Aplikasi web (production)** | <https://frontend-mauve-three-91.vercel.app> | Vercel — project `frontend` (React + Vite) |
| **API backend** | <https://nikestock-api.vercel.app> · Swagger: <https://nikestock-api.vercel.app/docs> | Vercel — project `nikestock-api` (FastAPI + Scikit-learn) |
| **Database PostgreSQL** | Neon (`nikestock-db`, region us-east-1, paket Free) | Vercel Marketplace (terhubung ke project `nikestock-api`) |
| GitHub (source code) | <https://github.com/aryaprtma999-dot/nikestock-ai> | GitHub |
| Preview lokal | <http://127.0.0.1:5173> | Komputer pengembang |

```text
Browser ──▶ https://frontend-mauve-three-91.vercel.app  (Vercel: frontend)
                │  HTTPS + Bearer JWT (CORS diizinkan backend)
                ▼
            https://nikestock-api.vercel.app/api/*       (Vercel Function: backend/index.py, Python 3.12)
                │  psycopg2 + SSL
                ▼
            Neon PostgreSQL (nikestock_ai)  ── data produk, penjualan, model_runs (+artefak model), predictions, rekomendasi
```

**Catatan arsitektur cloud**
- Backend berjalan sebagai satu Vercel Function (framework preset FastAPI, entrypoint `backend/index.py`, `maxDuration` 300 dtk). Latih model ±12 dtk dan prediksi ±5 dtk (setelah instance hangat); request pertama setelah idle bisa lebih lama karena *cold start* (±8 dtk).
- Karena filesystem serverless tidak permanen, artefak model (`joblib`) disimpan di kolom `model_runs.artifact` (bytea) di database; prediksi memuat artefak dari sana.
- Frontend memanggil backend melalui `VITE_API_BASE_URL=https://nikestock-api.vercel.app/api` (environment variable project Vercel `frontend`).
- Environment variable project `nikestock-api`: `DATABASE_URL` (Neon, otomatis dari integrasi), `JWT_SECRET`, `JWT_ALGORITHM`, `ACCESS_TOKEN_EXPIRE_MINUTES`, `CORS_ORIGINS=*`, `ML_ARTIFACT_DIR=/tmp/ml-artifacts`, `SEED_DEMO_DATA=false`.

**Deploy ulang setelah perubahan kode**

```bash
# Backend (dari folder backend/, Vercel CLI harus sudah login: vercel login)
cd backend && vercel deploy --prod --yes

# Frontend (dari folder frontend/)
cd frontend && vercel deploy --prod --yes

# Data demo cloud dikembalikan ke kondisi awal (opsional)
cd backend && DATABASE_URL="<DATABASE_URL_UNPOOLED Neon>" .venv/bin/python scripts/init_db.py --reset
# lalu latih model + jalankan prediksi lewat menu Prediksi AI atau API
```

**Deploy lokal dengan Docker / Render (opsional):** `backend/Dockerfile` dan `render.yaml` tersedia bila ingin memindahkan backend ke hosting container (mis. Render) dengan `DATABASE_URL` Neon yang sama.

> Alternatif tanpa akun cloud: backend dapat dijalankan di komputer lokal lalu diekspos memakai `cloudflared` (quick tunnel). Cara ini **tidak disarankan** karena URL tunnel kedaluwarsa setelah beberapa jam dan backend mati saat komputer tidur.

## Pengujian

```bash
# Tes integrasi backend (10 tes, memakai database terpisah nikestock_test)
cd backend && .venv/bin/python -m pytest -q

# Smoke test UI dengan browser sungguhan (Chrome + playwright-core)
# Catatan: skrip ini menyetujui & menerima satu rekomendasi sehingga mengubah data demo
cd frontend && npm run test:e2e
```

Cakupan tes backend: health check, login & RBAC (401/403), produk & ledger stok, penjualan mengurangi stok, penolakan stok tidak cukup, tidak ada angka AI sebelum model dilatih, pelatihan model & pemilihan berdasarkan MAE, prediksi + verifikasi rumus rekomendasi, alur approve/reject/receive, anti-hardcode (retrain mengubah prediksi), dashboard & laporan CSV.

## Dokumentasi Perencanaan

| Dokumen | Isi |
|---|---|
| [01 — Analisis Kebutuhan](docs/01-analisis-kebutuhan.md) | Aktor & RBAC, kebutuhan fungsional/non-fungsional, aturan bisnis, rancangan ML, rumus restock, KPI, risiko |
| [02 — Struktur Proyek](docs/02-struktur-proyek.md) | Arsitektur, struktur direktori, rancangan REST API, konvensi & environment |
| [03 — ERD](docs/03-erd.md) | ERD Mermaid, kamus data, enum, aturan integritas, alur data ML |
| [04 — Rencana Pengerjaan](docs/04-rencana-pengerjaan.md) | Tahap 0–8, kriteria selesai tiap tahap, checkpoint |

## Tim Pengembang

- _(isi nama & NIM anggota)_

---

NikeStock AI · Proyek UAS AI dalam Bisnis · Data demo bersifat simulasi
