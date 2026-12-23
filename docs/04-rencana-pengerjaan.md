# 04 — Rencana Pengerjaan Bertahap

Prinsip: **inkremental, setiap tahap menghasilkan sesuatu yang bisa diuji, dan berhenti di checkpoint untuk konfirmasi sebelum lanjut.** Tidak ada tahap yang mengerjakan seluruh aplikasi sekaligus.

## Ringkasan Tahap

| Tahap | Fokus | Output Utama | Status |
|---|---|---|---|
| 0 | Analisis & perencanaan | 4 dokumen (kebutuhan, struktur, ERD, rencana) + skeleton folder | ✅ Selesai |
| 1 | Fondasi & lingkungan | Python venv, Node, PostgreSQL lokal, backend & frontend skeleton jalan, skema DB, seed data | ✅ Selesai |
| 2 | Autentikasi & RBAC | Login JWT, halaman login, proteksi route, manajemen pengguna | ✅ Selesai |
| 3 | Produk & stok | CRUD produk/kategori, mutasi stok + ledger, halaman produk & stok | ✅ Selesai |
| 4 | Penjualan & dashboard | Input penjualan (stok otomatis turun), riwayat, dashboard KPI + grafik | ✅ Selesai |
| 5 | Machine Learning | Feature engineering, training pipeline, evaluasi vs baseline, prediksi 7/14/30 hari, halaman prediksi | ✅ Selesai |
| 6 | Rekomendasi restock & laporan | Rumus restock, workflow approve/reject/receive, laporan + ekspor CSV | ✅ Selesai |
| 7 | Penyempurnaan UI & integrasi | Semua halaman final, konsistensi desain, error/loading/empty state, role-based UI | ✅ Selesai |
| 8 | Pengujian & dokumentasi akhir | pytest lulus, uji manual E2E, README final, data demo, bahan presentasi | ✅ Selesai |
| 9 | Deployment permanen | Frontend Vercel + backend FastAPI Vercel + Neon PostgreSQL cloud | ✅ Selesai |

> Status keseluruhan: aplikasi selesai, teruji, dan tayang permanen di <https://frontend-mauve-three-91.vercel.app>.

---

## Detail Setiap Tahap

### Tahap 0 — Analisis & Perencanaan ✅
- Analisis aktor, RBAC, kebutuhan fungsional/non-fungsional, aturan bisnis.
- Rancangan ML (fitur, kandidat model, evaluasi, anti-kebocoran data) dan rumus restock.
- ERD + kamus data, struktur proyek, rancangan API, rencana bertahap.
- Membuat skeleton direktori sesuai struktur.
- **Kriteria selesai:** dokumen `docs/01`–`04` tersedia dan disetujui pengguna.

### Tahap 1 — Fondasi & Lingkungan ⏳
**Catatan lingkungan saat ini:** hanya tersedia Python 3.9.6; Node.js, npm, PostgreSQL, Docker, dan Homebrew belum terpasang.

Rencana penanganan:
1. **Backend:** `python3 -m venv backend/.venv`, install dependensi di `requirements.txt` (pin versi yang kompatibel Python 3.9).
2. **Node.js LTS:** unduh arsip resmi macOS (`.tar.gz`) dan ekstrak ke `~/.local/node` (tanpa sudo); tambahkan ke PATH di skrip `scripts/`; verifikasi `node -v`, `npm -v`.
3. **PostgreSQL:** karena tidak ada Docker/Homebrew, pasang PostgreSQL lokal. Opsi berurutan:
   - a) paket Python `pgserver` (menyertakan binary PostgreSQL) di venv backend — paling ringan untuk demo;
   - b) unduh arsip resmi PostgreSQL (EnterpriseDB/Postgres.app) bila (a) gagal.
   Buat database `nikestock_ai` dan user `postgres`.
4. **Backend skeleton:** `config.py`, `session.py`, `Base`, `main.py` dengan `GET /api/health`, CORS, penanganan error.
5. **Skema DB:** seluruh model SQLAlchemy sesuai ERD + `init_db.py` (create tables).
6. **Seed data:** 2 user (Admin, Manager), 5 kategori, 16 produk, penjualan sintetis ±18 bulan (±8.000–10.000 baris) dengan pola tren + musiman mingguan + promo + noise, stok awal konsisten dengan ledger.
7. **Frontend skeleton:** Vite + React + Tailwind + router + layout kosong; pastikan `npm run dev` dan proxy `/api` bekerja.
8. **Skrip:** `scripts/setup.sh`, `scripts/dev.sh`, `.env.example`, `.gitignore`.

**Kriteria selesai / cara menguji:**
- `GET /api/health` → `{status: "ok", database: "connected"}`.
- Tabel terbentuk di PostgreSQL dan seed berjalan idempoten.
- Halaman awal frontend tampil dan berhasil memanggil `/api/health`.

### Tahap 2 — Autentikasi & RBAC ⬜
- Backend: hashing password, JWT, dependency `get_current_user` & `require_role`, endpoint `/auth/login`, `/auth/me`, CRUD pengguna (admin).
- Frontend: halaman Login, `AuthContext`, axios interceptor (Bearer token, redirect 401), protected route, layout sidebar/topbar dengan menu berbeda per role, halaman Manajemen Pengguna.
- Tes: login benar/salah, akun nonaktif ditolak, Manager mendapat 403 pada endpoint admin.
- **Kriteria selesai:** kedua akun demo bisa login dan melihat menu berbeda; refresh halaman tetap login; logout menghapus token.

### Tahap 3 — Produk & Stok ⬜
- Backend: CRUD kategori & produk (validasi SKU unik, soft delete), `stock_service.apply_movement` dengan row lock dan ledger, daftar stok rendah.
- Frontend: halaman Produk (tabel, pencarian, filter, modal tambah/ubah, badge stok rendah), halaman Stok (mutasi stok + form masuk/keluar/penyesuaian), pembatasan tombol untuk Manager.
- Tes: mutasi masuk menambah stok, keluar melebihi stok ditolak, penyesuaian negatif, ledger mencatat stok sebelum/sesudah dengan benar.
- **Kriteria selesai:** stok hanya berubah lewat mutasi dan `products.stok` selalu sama dengan saldo ledger.

### Tahap 4 — Penjualan & Dashboard ⬜
- Backend: `sale_service` (generate invoice, hitung total, kurangi stok + mutasi `penjualan` dalam satu transaksi), endpoint daftar penjualan dengan filter; endpoint dashboard (summary, tren, top produk, stok per kategori).
- Frontend: halaman Penjualan (form transaksi dengan pilihan produk & stok tersedia, riwayat + filter tanggal), halaman Dashboard (kartu KPI, grafik tren, top produk, stok per kategori, daftar stok rendah).
- Tes: penjualan mengurangi stok, stok tidak cukup ditolak, KPI sesuai hitungan manual.
- **Kriteria selesai:** transaksi penjualan end-to-end dari UI dan dashboard menampilkan angka yang konsisten dengan data.

### Tahap 5 — Machine Learning ⬜
- Backend (`app/ml/`):
  - `dataset.py`: bangun panel harian lengkap (produk × tanggal, isi 0), buat fitur lag/rolling/kalender/promo/kategori tanpa kebocoran data.
  - `train.py`: split waktu 80/20, latih RandomForest & HistGradientBoosting, evaluasi MAE/RMSE/MAPE/R² vs seasonal naive, pilih pemenang, simpan `.joblib` + metadata, tulis `model_runs`.
  - `predict.py`: forecast rekursif H hari memakai model aktif, hasil ≥ 0 dibulatkan ke atas, simpan `predictions`.
  - Service & route: `/ml/train`, `/ml/models`, `/ml/models/active`, `/ml/predict`, `/ml/predictions`, `/ml/forecast/{product_id}`.
- Frontend: halaman Prediksi — panel info model aktif (versi, tanggal latih, MAE/MAPE, perbandingan baseline & kandidat), tombol "Latih Model" dan "Jalankan Prediksi" (admin), pemilih horizon 7/14/30 hari, tabel prediksi per produk, grafik historis vs prediksi per produk.
- Tes: training menghasilkan `model_runs` dengan metrik; mengubah data penjualan lalu melatih ulang mengubah prediksi; tidak ada endpoint yang mengembalikan angka prediksi tanpa model aktif; uji kualitas model lebih baik atau jujur dilaporkan terhadap baseline.
- **Kriteria selesai:** prediksi dan metrik nyata tampil di UI; bukti tidak hardcode terdokumentasi.

### Tahap 6 — Rekomendasi Restock & Laporan ⬜
- Backend: `recommendation_service` (rumus D, SS, ROP, Q, urgensi, on-order, kedaluwarsa otomatis), endpoint approve/reject/receive/generate; receive memanggil `stock_service` (mutasi `masuk`, `referensi_tipe='restock'`); endpoint laporan (JSON + CSV).
- Frontend: halaman Rekomendasi Restock (tabel dengan badge urgensi/status, filter, modal detail + alasan perhitungan, tombol Setujui/Tolak untuk Manager, tombol Terima Barang untuk Admin), halaman Laporan (tab penjualan/mutasi/prediksi/performa model, filter tanggal, tombol unduh CSV).
- Tes: perhitungan Q/SS/ROP sesuai rumus untuk kasus yang dibuat manual; alur menunggu → disetujui → diterima menambah stok dan menulis ledger; role yang salah mendapat 403; CSV terunduh.
- **Kriteria selesai:** alur keputusan restock berjalan penuh dan laporan dapat diekspor.

### Tahap 7 — Penyempurnaan UI & Integrasi ⬜
- Audit semua halaman: konsistensi warna/typografi, tabel responsif, modal, toast notifikasi, loading skeleton/spinner, empty state, konfirmasi aksi penting.
- Navigasi role-based final, halaman 403/404, penanganan error API yang ramah.
- Review UX alur utama: login → dashboard → produk → penjualan → latih model → prediksi → rekomendasi → terima stok → laporan.
- **Kriteria selesai:** tidak ada halaman rusak/blank; semua aksi mengikuti matriks RBAC di UI maupun backend.

### Tahap 8 — Pengujian & Dokumentasi Akhir ⬜
- Backend: pytest untuk auth/RBAC, stok/penjualan, ML (metrik, anti-hardcode), rekomendasi, laporan; jalankan seluruh suite.
- Uji manual E2E dengan kedua akun; catat skenario & hasil.
- README final: deskripsi, fitur, arsitektur, cara instalasi & menjalankan, akun demo, cara pakai, penjelasan ML & rumus, keterangan data simulasi, tangkapan layar.
- Bahan presentasi/laporan UAS: latar belakang, metode AI, hasil evaluasi model, demo alur.
- **Kriteria selesai:** seluruh poin kriteria keberhasilan di dokumen 01 terpenuhi.

---

## Checkpoint

| Setelah Tahap | Yang Dikonfirmasi ke Pengguna |
|---|---|
| 0 | Dokumen analisis, ERD, struktur, dan rencana disetujui |
| 1 | Aplikasi skeleton jalan (backend health check, DB ter-seed, frontend tampil) |
| 2–3 | Login & RBAC berfungsi; produk & stok berfungsi |
| 4 | Penjualan & dashboard berfungsi |
| 5 | Model ML terlatih dengan metrik nyata & prediksi tampil |
| 6 | Restock end-to-end & laporan CSV |
| 7–8 | UI final, tes lulus, dokumentasi akhir |

## Estimasi Urutan Pengerjaan

1. **Sesi A:** Tahap 1 (lingkungan + fondasi + seed).
2. **Sesi B:** Tahap 2 + 3 (auth, produk, stok).
3. **Sesi C:** Tahap 4 (penjualan, dashboard).
4. **Sesi D:** Tahap 5 (ML & prediksi) — bagian inti AI, dikerjakan dan diuji paling teliti.
5. **Sesi E:** Tahap 6 (restock & laporan).
6. **Sesi F:** Tahap 7 + 8 (polish, tes, dokumentasi).

Setiap sesi diakhiri dengan menjalankan aplikasi dan memverifikasi kriteria selesai tahap tersebut sebelum lanjut ke tahap berikutnya.
