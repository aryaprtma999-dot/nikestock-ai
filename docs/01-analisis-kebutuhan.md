# 01 — Analisis Kebutuhan Sistem: NikeStock AI

> Proyek: UAS AI dalam Bisnis
> Dokumen ini adalah output **Tahap 0 (Analisis & Perencanaan)** — belum ada kode aplikasi.

## 1. Latar Belakang & Tujuan

NikeStock AI adalah aplikasi web untuk membantu pengelolaan stok produk Nike (sepatu & apparel) dan memprediksi kebutuhan restock berdasarkan data penjualan historis.

**Masalah bisnis yang diselesaikan**
- Stok habis (*stockout*) saat permintaan tinggi → kehilangan penjualan.
- Stok menumpuk (*overstock*) pada produk yang permintaannya rendah → modal tertahan.
- Restock masih berdasarkan intuisi, bukan data penjualan.

**Tujuan sistem**
1. Mencatat master produk, mutasi stok, dan transaksi penjualan secara terpusat.
2. Memberi peringatan dini produk yang stoknya menipis.
3. Melatih model Machine Learning dari data penjualan aktual di database untuk memprediksi permintaan harian 7/14/30 hari ke depan per produk.
4. Mengubah hasil prediksi menjadi rekomendasi jumlah restock yang terukur (safety stock, reorder point, kuantitas, urgensi, estimasi biaya) dengan alur persetujuan Manager → eksekusi Admin.
5. Menyediakan dashboard dan laporan yang dapat diekspor.

**Prinsip penting:** fitur AI **tidak boleh hardcode**. Semua angka prediksi berasal dari model yang dilatih dari tabel `sales`, disimpan sebagai artefak model + riwayat di `model_runs`, dan ditampilkan bersama versi model serta metrik evaluasinya.

---

## 2. Aktor & Hak Akses

| Aktor | Deskripsi |
|---|---|
| **Admin** | Staf operasional/gudang. Mengelola master data, mencatat stok & penjualan, melatih/menjalankan model, mengeksekusi restock yang disetujui. |
| **Manager** | Pengambil keputusan. Melihat dashboard, prediksi, laporan; menyetujui/menolak rekomendasi restock. |

### Matriks Hak Akses (RBAC)

| Modul / Aksi | Admin | Manager |
|---|---|---|
| Login / logout / lihat profil | ✅ | ✅ |
| Dashboard (KPI & grafik) | ✅ | ✅ |
| Produk & kategori — lihat | ✅ | ✅ |
| Produk & kategori — tambah/ubah/nonaktifkan | ✅ | ❌ |
| Stok — lihat mutasi & stok rendah | ✅ | ✅ |
| Stok — catat masuk/keluar/penyesuaian | ✅ | ❌ |
| Penjualan — lihat | ✅ | ✅ |
| Penjualan — catat transaksi | ✅ | ❌ |
| Prediksi — lihat hasil & metrik model | ✅ | ✅ |
| Model ML — latih ulang & jalankan prediksi | ✅ | ❌ |
| Rekomendasi restock — lihat | ✅ | ✅ |
| Rekomendasi restock — setujui/tolak | ❌ | ✅ |
| Rekomendasi restock — terima barang (tambah stok) | ✅ | ❌ |
| Laporan — lihat & ekspor CSV | ✅ | ✅ |
| Manajemen pengguna | ✅ | ❌ |

> Pemisahan tugas (*segregation of duties*): Manager memutuskan, Admin mengeksekusi. Admin tidak bisa menyetujui rekomendasi dan Manager tidak bisa mengubah data operasional.

---

## 3. Kebutuhan Fungsional

### F-01 Autentikasi & Otorisasi
- Login dengan email + password, menghasilkan JWT access token (berlaku mis. 8 jam).
- Password disimpan sebagai hash (tidak pernah plaintext).
- Semua endpoint selain login wajib token; otorisasi berbasis role.
- Akun nonaktif (`is_active = false`) tidak bisa login.

### F-02 Dashboard
- Kartu KPI: total produk aktif, total unit stok, nilai persediaan (Σ stok × harga modal), jumlah produk stok rendah, penjualan 30 hari (unit & omzet) beserta pertumbuhan vs 30 hari sebelumnya, rekomendasi restock menunggu, dan MAPE model aktif.
- Grafik tren penjualan harian (30/90 hari), top 5 produk terlaris, distribusi stok per kategori, dan daftar produk stok rendah.

### F-03 Pengelolaan Produk & Kategori
- CRUD kategori dan produk (SKU unik). Produk punya atribut: SKU, nama, kategori, ukuran, warna, harga jual, harga modal, stok, stok minimum, lead time (hari), status aktif.
- Produk tidak dihapus permanen bila sudah punya transaksi → dinonaktifkan (*soft delete*).
- Pencarian, filter (kategori, status stok), dan paginasi.

### F-04 Pengelolaan Stok
- Mutasi stok: **masuk** (pembelian/restock diterima), **keluar** (barang keluar non-penjualan, mis. rusak/sample), **penyesuaian** (koreksi hasil stock opname, bisa menambah/mengurangi).
- Setiap mutasi tercatat di ledger `stock_movements` (stok sebelum, jumlah, stok sesudah, alasan, petugas).
- Stok tidak boleh negatif; penyesuaian negatif ditolak jika melebihi stok.
- Daftar produk stok rendah: `stok <= stok_minimum`.

### F-05 Penjualan
- Admin mencatat transaksi penjualan (satu baris = satu produk, nomor invoice unik, tanggal transaksi bisa mundur untuk input data historis, jumlah, harga satuan default harga jual, flag promo).
- Penjualan valid otomatis mengurangi stok dan menulis mutasi bertipe `penjualan` dalam satu transaksi database (atomik). Jika stok kurang → ditolak.
- Riwayat penjualan bisa difilter tanggal/produk dan dipaginasi.

### F-06 Prediksi Permintaan (Machine Learning)
- Admin melatih model dari data penjualan di database (lihat Bagian 6).
- Sistem menyimpan setiap pelatihan di `model_runs` (versi, baris data, fitur, hyperparameter, metrik model & baseline, path artefak, durasi). Model terbaik ditandai aktif.
- Admin menjalankan prediksi untuk horizon 7/14/30 hari ke depan; hasil disimpan di `predictions` per produk per tanggal.
- Halaman prediksi menampilkan per produk: total prediksi horizon, rata-rata harian, grafik prediksi, tren penjualan historis, versi model, tanggal pelatihan, dan MAPE.
- Jika belum ada model aktif → arahkan Admin untuk melatih model terlebih dahulu (bukan menampilkan angka palsu).

### F-07 Rekomendasi Restock
- Dibuat otomatis dari prediksi model aktif untuk seluruh produk aktif (lihat rumus di Bagian 7). Produk yang stok tersedia + on-order-nya sudah mencukupi (Q = 0) tidak dibuatkan rekomendasi dan ditandai "tidak perlu restock" di halaman prediksi.
- Tiap rekomendasi memuat: prediksi permintaan periode, safety stock, reorder point, stok saat ini, stok *on order*, jumlah rekomendasi, estimasi biaya, urgensi, status, dan alasan ringkas.
- Alur status: `menunggu` → `disetujui` / `ditolak` (Manager); `disetujui` → `diterima` (Admin, otomatis menambah stok via mutasi `masuk`). Rekomendasi lama yang belum diputuskan saat prediksi baru dibuat menjadi `kedaluwarsa`.
- Hanya satu rekomendasi `menunggu` per produk. Produk yang masih memiliki rekomendasi `disetujui` yang belum diterima tidak dibuatkan usulan baru; kuantitasnya dihitung sebagai `on_order`.

### F-08 Laporan
- Laporan penjualan (filter rentang tanggal, grup per produk/kategori/hari).
- Laporan mutasi stok (filter produk & tanggal).
- Laporan prediksi & rekomendasi restock.
- Laporan performa model (metrik model aktif vs baseline, riwayat pelatihan).
- Ekspor CSV untuk setiap laporan.

### F-09 Manajemen Pengguna (Admin)
- Lihat, tambah, ubah nama/role, aktif/nonaktifkan pengguna. Tidak boleh menonaktifkan akun sendiri.

---

## 4. Kebutuhan Non-Fungsional

| Aspek | Ketentuan |
|---|---|
| Keamanan | Password ter-hash; JWT bertanda tangan; RBAC di backend (bukan hanya sembunyi di UI); validasi input Pydantic; query terparameter via ORM; CORS dibatasi origin frontend. |
| Integritas data | Operasi stok/penjualan/penerimaan restock memakai transaksi DB + row lock; stok tidak pernah negatif; invoice & SKU unik. |
| Performa | Daftar memakai paginasi; index pada kolom pencarian/filter; prediksi 16 produk × 30 hari selesai dalam hitungan detik. |
| Reproduksibilitas ML | `random_state` tetap, versi model & metrik tersimpan, data range pelatihan tercatat. |
| Usability | UI responsif (desktop-first), bahasa Indonesia, status loading/error/kosong jelas, navigasi sesuai role. |
| Maintainability | Pemisahan route → service → model; konfigurasi lewat `.env`; seed data idempoten. |
| Dokumentasi | README cara menjalankan, dokumen analisis/ERD/rencana, dokumentasi API (`/docs` Swagger otomatis). |

---

## 5. Aturan Bisnis

1. Stok produk hanya berubah melalui mutasi: penjualan (`keluar`), mutasi manual, atau penerimaan restock (`masuk`).
2. `products.stok` adalah saldo cache dari ledger `stock_movements`; keduanya diperbarui dalam satu transaksi dan tidak boleh berbeda.
3. Penjualan bertanggal mundur diperbolehkan untuk input data historis, tetapi stok tetap mengurangi stok saat ini.
4. Produk dengan data historis < 60 hari tidak diprediksi (status: *data belum cukup*), sesuai kebutuhan minimum fitur lag/rolling.
5. Rekomendasi restock hanya dibuat untuk produk aktif yang memiliki prediksi valid.
6. `on_order` = total `rekomendasi_qty` dari rekomendasi berstatus `disetujui` yang belum diterima.
7. Manager tidak dapat menyetujui rekomendasi miliknya sendiri — tidak relevan karena Manager tidak membuat rekomendasi; pemisahan role sudah cukup.
8. Semua nominal dalam Rupiah (IDR), disimpan sebagai `numeric`.

---

## 6. Kebutuhan Machine Learning

### 6.1 Rumusan Masalah
- **Tipe:** regresi *time series* univariat per produk, digabung menjadi satu **model global** lintas produk (lebih tahan data sedikit dibanding satu model per produk).
- **Target (y):** total unit terjual produk *p* pada hari *d* (hari tanpa penjualan = 0).
- **Horizon:** 7, 14, atau 30 hari ke depan, diprediksi secara rekursif harian.
- **Unit analisis:** harian per produk.

### 6.2 Fitur (dibentuk dari tabel `sales` saja)
| Kelompok | Fitur |
|---|---|
| Lag | `lag_1`, `lag_2`, `lag_3`, `lag_7`, `lag_14`, `lag_28` |
| Rolling (di-*shift* 1 hari agar tidak bocor) | `rolling_mean_7`, `rolling_mean_14`, `rolling_mean_28`, `rolling_std_7`, `rolling_std_28` |
| Kalender | `day_of_week`, `is_weekend`, `day_of_month`, `month`, `week_of_year` |
| Promo | `is_promo` (hari itu ada transaksi promo) |
| Produk | one-hot `kategori`, `harga_jual` |

### 6.3 Model & Pemilihan
- Kandidat: **RandomForestRegressor** dan **HistGradientBoostingRegressor** (Scikit-learn).
- Baseline pembanding: **seasonal naive** (prediksi hari ini = penjualan 7 hari sebelumnya).
- Split **berbasis waktu** (bukan acak): 80% data paling awal untuk latih, 20% terakhir untuk uji, per produk.
- Metrik uji: MAE, RMSE, MAPE (dengan pengaman pembagian nol), R².
- Model aktif = kandidat dengan MAE uji terendah **dan harus lebih baik dari baseline**; jika tidak ada yang mengalahkan baseline, baseline yang dipakai dan dicatat jujur di metrik.
- Untuk perbandingan yang adil, baseline dievaluasi pada baris uji yang sama.
- **Refit akhir:** setelah pemenang dipilih, model kandidat dilatih ulang pada 100% data (termasuk 20% terakhir) sebelum disimpan sebagai model aktif, agar pola permintaan terbaru ikut dipelajari. Metrik yang dilaporkan tetap metrik uji holdout yang jujur (sebelum refit).
- Produk dianggap layak diprediksi bila rentang penjualan pertama–terakhirnya minimal 60 hari; produk baru dengan histori pendek dilewati dan ditampilkan sebagai "tidak diprediksi".

### 6.4 Pelatihan & Penyimpanan
- Endpoint `POST /api/ml/train` (Admin) menjalankan pipeline: ambil penjualan → bangun panel harian (reindex tanggal, isi 0) → fitur → split → latih kandidat → evaluasi → pilih → simpan artefak `joblib` + metadata JSON di `backend/app/ml/artifacts/` → catat `model_runs`, aktifkan model terpilih.
- Prediksi harian dibulatkan ke atas dan tidak negatif.
- **Data demo:** karena proyek akademik tidak memiliki data penjualan Nike asli, seed membuat riwayat penjualan sintetis ±18 bulan untuk 16 produk dengan pola realistis (tren, musiman mingguan, lonjakan promo, noise). Data ini diberi keterangan "data simulasi" di README dan UI. Model tetap dilatih murni dari data tersebut, dan bila data asli diimpor, pelatihan berikutnya otomatis memakai data asli.

---

## 7. Rumus Rekomendasi Restock

Untuk setiap produk dengan prediksi harian $\hat{d}_1,\dots,\hat{d}_H$:

| Simbol | Arti |
|---|---|
| $LT$ | `lead_time_days` produk (hari) |
| $R$ | periode peninjauan, default 7 hari |
| $H$ | $LT + R$ (periode yang di-cover rekomendasi) |
| $D_H$ | $\sum_{t=1}^{H} \hat{d}_t$ — prediksi permintaan selama periode |
| $\sigma$ | standar deviasi penjualan harian historis (maks. 90 hari terakhir) |
| $z$ | 1,65 (tingkat layanan 95%) |
| $SS$ | $z \cdot \sigma \cdot \sqrt{LT}$ — safety stock |
| $ROP$ | $\sum_{t=1}^{LT} \hat{d}_t + SS$ — reorder point |
| $A$ | `stok + on_order` — stok tersedia efektif |
| $Q$ | $\max(0,\ \lceil D_H + SS - A \rceil)$ — jumlah rekomendasi restock |
| Biaya | $Q \times$ `harga_modal` |

**Urgensi**
- `kritis` → $A \le SS$ (berisiko habis sebelum barang datang)
- `tinggi` → $SS < A < ROP$
- `sedang` → $A \ge ROP$ dan $Q > 0$
- `rendah` → $Q = 0$ (tidak perlu restock)

Contoh interpretasi: jika prediksi 14 hari ke depan 140 unit, SS 20, stok 30, on order 0 → target 160, rekomendasi 130 unit, urgensi `tinggi`/`kritis` sesuai ROP.

---

## 8. Asumsi, Batasan, dan Risiko

| Risiko / Batasan | Mitigasi |
|---|---|
| Lingkungan saat ini belum memiliki Node.js, PostgreSQL, maupun Docker | Tahap 1 memasang Node LTS & PostgreSQL lokal (lihat dokumen 04). Jika tidak memungkinkan, dibahas opsi alternatif sebelum coding. |
| Data penjualan asli tidak tersedia | Data demo sintetis transparan + dukungan impor; model tidak hardcode. |
| Data per produk terbatas → akurasi rendah | Model global lintas produk, fitur lag/rolling, evaluasi jujur vs baseline, tampilkan MAPE di UI. |
| MAPE membengkak saat penjualan 0 | Gunakan MAPE dengan pengaman (hanya hari aktual > 0) dan tampilkan MAE/RMSE juga. |
| Perubahan skema saat pengembangan | Skema dikelola lewat SQLAlchemy models + skrip reset/migrasi; didokumentasikan di ERD. |
| Prediksi terlalu optimis/pesimis | Rekomendasi memakai safety stock dan dibatasi oleh keputusan Manager. |

**Di luar cakupan (out of scope):** multi-gudang, multi-cabang, pembayaran online, integrasi marketplace, multi-mata uang, mobile app native, deep learning.

---

## 9. Definisi KPI Dashboard

| KPI | Rumus |
|---|---|
| Total produk aktif | `COUNT(products WHERE is_active)` |
| Total unit stok | `SUM(stok)` produk aktif |
| Nilai persediaan | `SUM(stok × harga_modal)` produk aktif |
| Produk stok rendah | `COUNT(products WHERE stok <= stok_minimum)` |
| Penjualan 30 hari | `SUM(jumlah)` & `SUM(total_harga)` untuk `tanggal` 30 hari terakhir |
| Pertumbuhan | `(omzet 30 hari ini − omzet 30 hari sebelumnya) / omzet sebelumnya × 100%` |
| MAPE model aktif | dari `model_runs.metrics` model aktif (null jika belum ada) |

---

## 10. Kriteria Keberhasilan (Definisi Selesai Proyek)

1. Kedua role dapat login dan hanya melihat/menjalankan aksi sesuai matriks RBAC.
2. Penjualan mengurangi stok secara konsisten dan tercatat di ledger.
3. `POST /api/ml/train` menghasilkan model tersimpan dengan metrik nyata; mengubah data penjualan lalu melatih ulang menghasilkan prediksi yang berbeda (bukti tidak hardcode).
4. Prediksi 7/14/30 hari tampil per produk lengkap dengan versi model & metrik.
5. Rekomendasi restock mengikuti rumus Bagian 7 dan alur persetujuan berjalan end-to-end sampai stok bertambah.
6. Dashboard & laporan menampilkan data benar dan dapat diekspor CSV.
7. Semua tes backend lulus dan alur utama frontend teruji manual.
