# 03 — Entity Relationship Diagram (ERD)

## 1. Diagram ERD

```mermaid
erDiagram
    USERS ||--o{ STOCK_MOVEMENTS : "created_by"
    USERS ||--o{ SALES : "user_id"
    USERS ||--o{ MODEL_RUNS : "trained_by"
    USERS ||--o{ RESTOCK_RECOMMENDATIONS : "decided_by"
    CATEGORIES ||--o{ PRODUCTS : "kategori_id"
    PRODUCTS ||--o{ STOCK_MOVEMENTS : "product_id"
    PRODUCTS ||--o{ SALES : "product_id"
    PRODUCTS ||--o{ PREDICTIONS : "product_id"
    PRODUCTS ||--o{ RESTOCK_RECOMMENDATIONS : "product_id"
    MODEL_RUNS ||--o{ PREDICTIONS : "model_run_id"
    MODEL_RUNS ||--o{ RESTOCK_RECOMMENDATIONS : "model_run_id"

    USERS {
        bigint id PK
        varchar nama
        varchar email UK
        varchar password_hash
        enum role "admin | manager"
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }

    CATEGORIES {
        int id PK
        varchar nama UK
        text deskripsi
        timestamptz created_at
    }

    PRODUCTS {
        int id PK
        varchar sku UK
        varchar nama
        int kategori_id FK
        varchar ukuran
        varchar warna
        numeric harga_jual
        numeric harga_modal
        int stok
        int stok_minimum
        int lead_time_days
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }

    STOCK_MOVEMENTS {
        bigint id PK
        int product_id FK
        enum tipe "masuk | keluar | penjualan | penyesuaian"
        int jumlah
        int stok_sebelum
        int stok_sesudah
        varchar referensi_tipe
        bigint referensi_id
        varchar catatan
        bigint created_by FK
        timestamptz created_at
    }

    SALES {
        bigint id PK
        varchar invoice_no UK
        int product_id FK
        bigint user_id FK
        date tanggal
        int jumlah
        numeric harga_satuan
        numeric total_harga
        boolean is_promo
        varchar keterangan
        timestamptz created_at
    }

    MODEL_RUNS {
        int id PK
        varchar model_name
        varchar model_version UK
        varchar model_path
        bytea artifact
        int training_rows
        date date_range_start
        date date_range_end
        jsonb features
        jsonb hyperparams
        jsonb metrics
        numeric duration_seconds
        boolean is_active
        bigint trained_by FK
        timestamptz trained_at
    }

    PREDICTIONS {
        bigint id PK
        int model_run_id FK
        int product_id FK
        date forecast_date
        numeric predicted_qty
        timestamptz created_at
    }

    RESTOCK_RECOMMENDATIONS {
        bigint id PK
        int product_id FK
        int model_run_id FK
        int periode_hari
        numeric prediksi_permintaan
        numeric prediksi_lead_time
        numeric safety_stock
        numeric reorder_point
        int stok_saat_ini
        int stok_on_order
        int rekomendasi_qty
        numeric estimasi_biaya
        enum urgensi "kritis | tinggi | sedang | rendah"
        enum status "menunggu | disetujui | ditolak | diterima | kedaluwarsa"
        varchar catatan
        bigint diputuskan_oleh FK
        timestamptz diputuskan_pada
        timestamptz dibuat_pada
    }
```

## 2. Penjelasan Tabel

### 2.1 `users`
Akun pengguna dengan role `admin` atau `manager`. `email` unik. `password_hash` menyimpan hash (bcrypt/pbkdf2), bukan password asli. `is_active=false` memblokir login.

### 2.2 `categories`
Kategori produk, mis. *Running*, *Basketball*, *Lifestyle*, *Apparel*, *Accessories*. `nama` unik. Kategori tidak boleh dihapus bila masih dipakai produk.

### 2.3 `products`
Satu baris = satu SKU (kombinasi model + ukuran + warna). Kolom penting:
- `stok` — saldo terkini, hanya diubah lewat service stok dalam transaksi DB dengan `SELECT ... FOR UPDATE`; constraint `CHECK (stok >= 0)`.
- `stok_minimum` — ambang peringatan stok rendah untuk dashboard.
- `lead_time_days` — estimasi hari dari pemesanan sampai barang tiba; dipakai rumus safety stock & reorder point.
- `harga_jual`, `harga_modal` — harga jual default dan harga beli untuk valuasi persediaan & estimasi biaya restock.
- `is_active` — `false` berarti produk diarsipkan (tidak muncul di pilihan transaksi baru, tidak diprediksi).

### 2.4 `stock_movements` (ledger stok)
Catatan setiap perubahan stok. `jumlah` selalu positif (besar perubahan); arah ditentukan `tipe`:
- `masuk` — pembelian/restock diterima (`stok_sesudah = stok_sebelum + jumlah`).
- `keluar` — barang keluar non-penjualan (`stok_sesudah = stok_sebelum - jumlah`).
- `penjualan` — dibuat otomatis oleh transaksi penjualan (`referensi_tipe='sale'`, `referensi_id=sales.id`).
- `penyesuaian` — koreksi stock opname; arah ditentukan tanda `jumlah`? **Tidak** — `jumlah` tetap positif, arah disimpan dengan mencatat `stok_sesudah`; service menentukan arah dari `stok_sesudah - stok_sebelum`. Untuk kesederhanaan, penyesuaian di API memakai `quantity` bertanda (positif menambah, negatif mengurangi) lalu disimpan sebagai `jumlah = |quantity|` dengan `stok_sesudah` yang sesuai.

`referensi_tipe` ∈ {`sale`, `manual`, `restock`, `opname`}. Index: `(product_id, created_at)`, `(tipe, created_at)`.

### 2.5 `sales`
Satu baris = satu item penjualan (satu produk per transaksi) agar agregasi harian per produk untuk ML sederhana.
- `invoice_no` unik, dibuat sistem: `INV-YYYYMMDD-XXXX`.
- `tanggal` adalah tanggal transaksi (boleh mundur untuk input historis); `created_at` waktu input.
- `jumlah > 0`; `harga_satuan` disimpan saat transaksi (snapshot, tidak berubah walau harga produk berubah); `total_harga = jumlah × harga_satuan`.
- `is_promo` menjadi fitur ML.
- Index: `(product_id, tanggal)`, `(tanggal)`.

### 2.6 `model_runs`
Riwayat setiap pelatihan model:
- `model_name` ∈ {`random_forest`, `hist_gradient_boosting`, `seasonal_naive`}.
- `model_version` unik, mis. `rf-20261222-101530`.
- `artifact` menyimpan artefak model (joblib) sebagai `bytea` di database — sumber utama saat prediksi, sehingga model tetap tersedia di hosting tanpa penyimpanan permanen.
- `model_path` (opsional) adalah salinan file relatif terhadap `backend/`, mis. `app/ml/artifacts/rf-20261222-101530.joblib`, ditulis hanya bila filesystem dapat ditulis (pengembangan lokal).
- `training_rows` jumlah baris latih; `date_range_start/end` rentang tanggal data penjualan yang dipakai.
- `features` (JSON) daftar nama fitur; `hyperparams` (JSON) parameter model.
- `metrics` (JSON) berisi metrik uji model terpilih dan semua kandidat, contoh:
  ```json
  {
    "selected": "random_forest",
    "test_rows": 2144,
    "models": {
      "random_forest": {"mae": 4.12, "rmse": 5.71, "mape": 18.3, "r2": 0.62},
      "hist_gradient_boosting": {"mae": 4.35, "rmse": 5.98, "mape": 19.7, "r2": 0.59},
      "seasonal_naive": {"mae": 5.02, "rmse": 6.90, "mape": 24.1, "r2": 0.41}
    },
    "selected_metrics": {"mae": 4.12, "rmse": 5.71, "mape": 18.3, "r2": 0.62}
  }
  ```
- `is_active` — hanya satu baris `true` (partial unique index); saat model baru aktif, yang lama dinonaktifkan.

### 2.7 `predictions`
Hasil prediksi harian per produk dari model run tertentu. `predicted_qty` ≥ 0 (dibulatkan ke atas). Unik `(model_run_id, product_id, forecast_date)`.

> Catatan implementasi: satu model run menyimpan satu *batch* prediksi aktif. Saat `POST /api/ml/predict` dijalankan untuk model yang sama, prediksi lama milik run tersebut diganti dengan batch baru (horizon terbaru) dalam satu transaksi. Jika model dilatih ulang, dibuat `model_run` baru sehingga prediksi harus dijalankan lagi — tidak ada angka prediksi yang diwarisi dari model lama.

### 2.8 `restock_recommendations`
Rekomendasi restock yang dihitung dari prediksi model aktif (rumus di dokumen 01 Bagian 7). Kolom `prediksi_lead_time` menyimpan total prediksi selama `lead_time_days` (dasar perhitungan ROP). Kolom `on_order` dihitung saat pembuatan dari rekomendasi `disetujui` yang belum diterima. Produk dengan kebutuhan restock Q = 0 tidak dibuatkan baris rekomendasi. Status workflow:

```mermaid
stateDiagram-v2
    [*] --> menunggu: dibuat dari prediksi model aktif
    menunggu --> disetujui: Manager approve
    menunggu --> ditolak: Manager reject
    menunggu --> kedaluwarsa: prediksi baru dibuat
    disetujui --> diterima: Admin receive (stok +qty, mutasi masuk)
```

Index unik parsial: satu rekomendasi berstatus `menunggu` per produk. Produk yang masih memiliki rekomendasi `disetujui` (belum diterima) dilewati saat pembuatan rekomendasi baru.

## 3. Kamus Enum

| Enum | Nilai |
|---|---|
| `user_role` | `admin`, `manager` |
| `movement_type` | `masuk`, `keluar`, `penjualan`, `penyesuaian` |
| `urgency_level` | `kritis`, `tinggi`, `sedang`, `rendah` |
| `recommendation_status` | `menunggu`, `disetujui`, `ditolak`, `diterima`, `kedaluwarsa` |

## 4. Alur Data dari Data ke Keputusan

```mermaid
flowchart TD
    A["sales (data penjualan historis)"] --> B["Dataset builder:<br/>panel harian per produk, isi 0"]
    B --> C["Feature engineering:<br/>lag, rolling, kalender, promo, kategori"]
    C --> D["Split waktu 80/20<br/>Train RF & HGB, evaluasi vs seasonal naive"]
    D --> E["model_runs + artefak .joblib<br/>(metrik, fitur, versi)"]
    E --> F["POST /ml/predict horizon H<br/>forecast rekursif harian"]
    F --> G["predictions"]
    G --> H["Rumus restock:<br/>D, SS, ROP, Q, urgensi"]
    I["products: stok, lead_time, harga_modal"] --> H
    H --> J["restock_recommendations<br/>menunggu"]
    J -->|"Manager approve"| K["disetujui"]
    K -->|"Admin receive"| L["stok bertambah +<br/>stock_movements (masuk)"]
```

## 5. Aturan Integritas & Index Utama

| Tabel | Constraint / Index |
|---|---|
| products | `UNIQUE(sku)`, `CHECK(stok >= 0)`, `CHECK(stok_minimum >= 0)`, `CHECK(lead_time_days > 0)`, index `kategori_id`, `nama` |
| sales | `UNIQUE(invoice_no)`, `CHECK(jumlah > 0)`, `CHECK(harga_satuan >= 0)`, index `(product_id, tanggal)`, `(tanggal)` |
| stock_movements | `CHECK(jumlah > 0)`, index `(product_id, created_at)`, `(tipe, created_at)` |
| model_runs | `UNIQUE(model_version)`, partial unique index `is_active = true` |
| predictions | `UNIQUE(model_run_id, product_id, forecast_date)` |
| restock_recommendations | partial unique index `(product_id)` untuk `status = 'menunggu'` |

## 6. Catatan Desain

1. **Ledger + saldo cache:** `stock_movements` adalah jejak audit; `products.stok` mempercepat query dashboard. Keduanya diubah bersamaan di service dengan row lock.
2. **Penjualan satu baris per produk:** menyederhanakan fitur ML dan tetap memenuhi kebutuhan UAS; pengembangan header-detail (`sales` + `sale_items`) bisa dilakukan tanpa mengubah pipeline ML.
3. **Model global lintas produk:** satu model untuk semua produk lebih stabil ketika data per produk terbatas.
4. **Tidak ada angka AI hardcode:** tabel `predictions` dan `restock_recommendations` hanya terisi melalui pipeline model atau perhitungan dari hasil prediksi.
5. **Soft delete produk:** menjaga referensi historis penjualan dan prediksi tetap utuh.
