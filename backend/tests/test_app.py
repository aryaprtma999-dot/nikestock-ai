"""Tes integrasi end-to-end NikeStock AI (berurutan sesuai alur bisnis).

Menggunakan database uji terpisah `nikestock_test` yang di-seed dengan data simulasi.
"""
import math
from datetime import date, timedelta

API = "/api"


def _login(client, email, password):
    res = client.post(f"{API}/auth/login", json={"email": email, "password": password})
    return res


def test_01_health(client):
    res = client.get(f"{API}/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok", "database": "connected"}


def test_02_auth_and_rbac(client, admin_headers, manager_headers):
    # login salah ditolak
    assert _login(client, "admin@nikestock.id", "salah").status_code == 401
    # tanpa token ditolak
    assert client.get(f"{API}/products").status_code == 401
    # profil sesuai token
    me = client.get(f"{API}/auth/me", headers=manager_headers)
    assert me.status_code == 200 and me.json()["role"] == "manager"

    # Manager tidak boleh aksi operasional (403)
    assert client.post(f"{API}/products", headers=manager_headers, json={"sku": "X-1", "nama": "X", "kategori_id": 1, "harga_jual": 1, "harga_modal": 1}).status_code == 403
    assert client.post(f"{API}/sales", headers=manager_headers, json={"product_id": 1, "tanggal": date.today().isoformat(), "jumlah": 1}).status_code == 403
    assert client.post(f"{API}/stock/movements", headers=manager_headers, json={"product_id": 1, "tipe": "masuk", "jumlah": 1}).status_code == 403
    assert client.post(f"{API}/ml/train", headers=manager_headers).status_code == 403
    assert client.get(f"{API}/users", headers=manager_headers).status_code == 403

    # Admin tidak boleh menyetujui rekomendasi (dicek di test alur rekomendasi)
    # Manajemen pengguna oleh Admin
    created = client.post(f"{API}/users", headers=admin_headers, json={"nama": "Staf Baru", "email": "staf@nikestock.id", "password": "Staf123!", "role": "admin"})
    assert created.status_code == 201, created.text
    new_id = created.json()["id"]
    disabled = client.patch(f"{API}/users/{new_id}", headers=admin_headers, json={"is_active": False})
    assert disabled.status_code == 200 and disabled.json()["is_active"] is False
    assert _login(client, "staf@nikestock.id", "Staf123!").status_code == 403


def test_03_products_and_stock(client, admin_headers, manager_headers):
    # kategori & produk baru dengan stok awal -> tercatat sebagai mutasi saldo awal
    cats = client.get(f"{API}/categories", headers=admin_headers).json()
    cat_id = cats[0]["id"]
    res = client.post(
        f"{API}/products",
        headers=admin_headers,
        json={"sku": "nk-tst-001", "nama": "Nike Test Runner", "kategori_id": cat_id, "ukuran": "42", "warna": "Red", "harga_jual": 1000000, "harga_modal": 700000, "stok": 10, "stok_minimum": 5, "lead_time_days": 5},
    )
    assert res.status_code == 201, res.text
    product = res.json()
    assert product["sku"] == "NK-TST-001" and product["stok"] == 10
    pid = product["id"]

    # SKU duplikat ditolak
    dup = client.post(
        f"{API}/products",
        headers=admin_headers,
        json={"sku": "NK-TST-001", "nama": "Duplikat", "kategori_id": cat_id, "harga_jual": 1, "harga_modal": 1},
    )
    assert dup.status_code == 409

    moves = client.get(f"{API}/stock/movements", headers=admin_headers, params={"product_id": pid}).json()
    assert moves["total"] == 1
    saldo_awal = moves["items"][0]
    assert saldo_awal["tipe"] == "masuk" and saldo_awal["stok_sebelum"] == 0 and saldo_awal["stok_sesudah"] == 10 and saldo_awal["referensi_tipe"] == "saldo_awal"

    # mutasi masuk
    mv = client.post(f"{API}/stock/movements", headers=admin_headers, json={"product_id": pid, "tipe": "masuk", "jumlah": 15, "catatan": "Pembelian"}).json()
    assert mv["stok_sebelum"] == 10 and mv["stok_sesudah"] == 25

    # mutasi keluar melebihi stok ditolak
    too_much = client.post(f"{API}/stock/movements", headers=admin_headers, json={"product_id": pid, "tipe": "keluar", "jumlah": 999})
    assert too_much.status_code == 409

    # penyesuaian negatif (-5) dan positif (+2)
    adj = client.post(f"{API}/stock/movements", headers=admin_headers, json={"product_id": pid, "tipe": "penyesuaian", "jumlah": -5}).json()
    assert adj["stok_sebelum"] == 25 and adj["stok_sesudah"] == 20 and adj["jumlah"] == 5
    adj2 = client.post(f"{API}/stock/movements", headers=admin_headers, json={"product_id": pid, "tipe": "penyesuaian", "jumlah": 2}).json()
    assert adj2["stok_sesudah"] == 22

    # tipe penjualan manual ditolak
    assert client.post(f"{API}/stock/movements", headers=admin_headers, json={"product_id": pid, "tipe": "penjualan", "jumlah": 1}).status_code == 400

    # Manager boleh melihat, tidak boleh mengubah produk
    assert client.get(f"{API}/products/{pid}", headers=manager_headers).status_code == 200
    assert client.patch(f"{API}/products/{pid}", headers=manager_headers, json={"nama": "Hack"}).status_code == 403

    # nonaktifkan produk (soft delete) lalu aktifkan lagi
    assert client.delete(f"{API}/products/{pid}", headers=admin_headers).status_code == 200
    assert client.get(f"{API}/products/{pid}", headers=admin_headers).json()["is_active"] is False
    assert client.patch(f"{API}/products/{pid}", headers=admin_headers, json={"is_active": True}).status_code == 200

    # stok pada ledger = stok produk
    detail = client.get(f"{API}/products/{pid}", headers=admin_headers).json()
    last_move = client.get(f"{API}/stock/movements", headers=admin_headers, params={"product_id": pid, "size": 1}).json()["items"][0]
    assert detail["stok"] == 22 == last_move["stok_sesudah"]


def test_04_sales_flow(client, admin_headers, manager_headers):
    pid = 1
    before = client.get(f"{API}/products/{pid}", headers=admin_headers).json()["stok"]
    today = date.today()

    # penjualan mengurangi stok + membuat mutasi penjualan
    res = client.post(f"{API}/sales", headers=admin_headers, json={"product_id": pid, "tanggal": today.isoformat(), "jumlah": 2, "is_promo": True, "keterangan": "uji"})
    assert res.status_code == 201, res.text
    sale = res.json()
    assert sale["invoice_no"].startswith("INV-") and sale["jumlah"] == 2 and sale["total_harga"] == sale["harga_satuan"] * 2
    after = client.get(f"{API}/products/{pid}", headers=admin_headers).json()["stok"]
    assert after == before - 2

    last_move = client.get(f"{API}/stock/movements", headers=admin_headers, params={"product_id": pid, "size": 1}).json()["items"][0]
    assert last_move["tipe"] == "penjualan" and last_move["referensi_tipe"] == "sale" and last_move["referensi_id"] == sale["id"] and last_move["stok_sesudah"] == after

    # stok tidak mencukupi ditolak, stok tidak berubah
    rejected = client.post(f"{API}/sales", headers=admin_headers, json={"product_id": pid, "tanggal": today.isoformat(), "jumlah": 50000})
    assert rejected.status_code == 409
    assert client.get(f"{API}/products/{pid}", headers=admin_headers).json()["stok"] == after

    # tanggal masa depan ditolak
    future = client.post(f"{API}/sales", headers=admin_headers, json={"product_id": pid, "tanggal": (today + timedelta(days=1)).isoformat(), "jumlah": 1})
    assert future.status_code == 400

    # daftar penjualan bisa difilter
    listed = client.get(f"{API}/sales", headers=manager_headers, params={"search": sale["invoice_no"]}).json()
    assert listed["total"] == 1 and listed["items"][0]["invoice_no"] == sale["invoice_no"]


def test_05_no_model_or_prediction_before_training(client, admin_headers):
    # tidak ada angka AI sebelum model dilatih
    assert client.get(f"{API}/ml/models/active", headers=admin_headers).status_code == 404
    assert client.post(f"{API}/ml/predict", headers=admin_headers, json={"horizon_days": 7}).status_code == 404
    assert client.get(f"{API}/ml/predictions", headers=admin_headers).status_code == 404


def test_06_train_model_uses_real_data(client, admin_headers, manager_headers):
    res = client.post(f"{API}/ml/train", headers=admin_headers)
    assert res.status_code == 200, res.text
    run = res.json()
    metrics = run["metrics"]
    assert run["is_active"] is True
    assert set(metrics["models"].keys()) == {"random_forest", "hist_gradient_boosting", "seasonal_naive"}
    assert metrics["selected"] in metrics["models"]
    # model terpilih adalah yang MAE-nya terkecil di antara semua kandidat (termasuk baseline)
    best = min(metrics["models"].values(), key=lambda m: m["mae"])
    assert metrics["selected_metrics"]["mae"] == best["mae"]
    assert metrics["selected_metrics"]["mae"] <= metrics["models"]["seasonal_naive"]["mae"]
    for key in ("mae", "rmse", "mape", "r2"):
        assert metrics["selected_metrics"][key] is not None
    assert run["training_rows"] > 1000 and "lag_7" in run["features"]["columns"] and "rolling_mean_7" in run["features"]["columns"]
    assert run["model_version"] in (_["model_version"] for _ in client.get(f"{API}/ml/models", headers=manager_headers).json())


def test_07_predict_and_formula(client, admin_headers, manager_headers):
    res = client.post(f"{API}/ml/predict", headers=admin_headers, json={"horizon_days": 14})
    assert res.status_code == 200, res.text
    payload = res.json()
    assert payload["products_count"] == 16 and payload["horizon_days"] == 14
    assert payload["total_predicted_units"] > 0

    active = client.get(f"{API}/ml/models/active", headers=manager_headers).json()
    preds = client.get(f"{API}/ml/predictions", headers=manager_headers).json()
    assert preds["horizon_days"] == 14 and preds["model_version"] == active["model_version"]
    assert len(preds["items"]) == 16 and len(preds["items"][0]["daily"]) == 14
    for item in preds["items"]:
        assert abs(sum(d["qty"] for d in item["daily"]) - item["total_predicted"]) < 0.01

    recs = client.get(f"{API}/recommendations", headers=manager_headers).json()
    assert len(recs) > 0
    for rec in recs:
        assert rec["status"] == "menunggu" and rec["periode_hari"] == 14 and rec["rekomendasi_qty"] > 0
        available = rec["stok_saat_ini"] + rec["stok_on_order"]
        # Q = max(0, ceil(D_H + SS - (stok + on_order)))
        expected_qty = math.ceil(round(rec["prediksi_permintaan"] + rec["safety_stock"] - available, 6))
        assert rec["rekomendasi_qty"] == expected_qty
        # urgensi sesuai definisi
        if available <= rec["safety_stock"]:
            assert rec["urgensi"] == "kritis"
        elif available < rec["reorder_point"]:
            assert rec["urgensi"] == "tinggi"
        else:
            assert rec["urgensi"] == "sedang"
        # alasan perhitungan tersedia
        assert "safety stock" in rec["alasan"] and "ROP" in rec["alasan"]

    # detail forecast untuk grafik
    first = preds["items"][0]
    detail = client.get(f"{API}/ml/forecast/{first['product_id']}", headers=manager_headers)
    assert detail.status_code == 200
    body = detail.json()
    assert len(body["history"]) == 90 and len(body["forecast"]) == 14 and body["model_version"] == active["model_version"]


def test_08_recommendation_workflow(client, admin_headers, manager_headers):
    recs = client.get(f"{API}/recommendations", headers=admin_headers).json()
    rec = recs[0]
    rid = rec["id"]

    # Admin tidak boleh approve
    assert client.post(f"{API}/recommendations/{rid}/approve", headers=admin_headers).status_code == 403
    # belum disetujui -> belum bisa diterima
    assert client.post(f"{API}/recommendations/{rid}/receive", headers=manager_headers).status_code == 403
    assert client.post(f"{API}/recommendations/{rid}/receive", headers=admin_headers).status_code == 409

    approved = client.post(f"{API}/recommendations/{rid}/approve", headers=manager_headers)
    assert approved.status_code == 200 and approved.json()["status"] == "disetujui" and approved.json()["diputuskan_oleh_name"]
    # tidak bisa approve dua kali
    assert client.post(f"{API}/recommendations/{rid}/approve", headers=manager_headers).status_code == 409

    stock_before = client.get(f"{API}/products/{rec['product_id']}", headers=admin_headers).json()["stok"]
    received = client.post(f"{API}/recommendations/{rid}/receive", headers=admin_headers)
    assert received.status_code == 200 and received.json()["status"] == "diterima"
    stock_after = client.get(f"{API}/products/{rec['product_id']}", headers=admin_headers).json()["stok"]
    assert stock_after == stock_before + rec["rekomendasi_qty"]

    last_move = client.get(f"{API}/stock/movements", headers=admin_headers, params={"product_id": rec["product_id"], "size": 1}).json()["items"][0]
    assert last_move["tipe"] == "masuk" and last_move["referensi_tipe"] == "restock" and last_move["referensi_id"] == rid
    assert last_move["stok_sesudah"] == stock_after

    # rekomendasi lain ditolak Manager dengan catatan
    other = next(r for r in recs if r["id"] != rid and r["urgensi"] == "sedang")
    rejected = client.post(f"{API}/recommendations/{other['id']}/reject", headers=manager_headers, json={"catatan": "Sudah ada PO terpisah"})
    assert rejected.status_code == 200 and rejected.json()["status"] == "ditolak" and rejected.json()["catatan"] == "Sudah ada PO terpisah"

    # riwayat tetap tersimpan
    history = client.get(f"{API}/recommendations", headers=admin_headers, params={"active_only": False}).json()
    statuses = {r["status"] for r in history}
    assert {"diterima", "ditolak", "menunggu"}.issubset(statuses)


def test_09_anti_hardcode_retrain_changes_prediction(client, admin_headers):
    before = client.get(f"{API}/ml/predictions", headers=admin_headers).json()["items"]
    target = before[0]
    pid, before_total = target["product_id"], target["total_predicted"]

    # bukti 1: menyetujui/menerima restock lalu regenerasi -> rekomendasi ikut berubah (bukan angka tetap)
    # bukti 2: tambah data penjualan drastis untuk produk tsb, latih ulang, prediksi harus meningkat
    client.post(f"{API}/stock/movements", headers=admin_headers, json={"product_id": pid, "tipe": "masuk", "jumlah": 5000, "catatan": "Stok uji anti-hardcode"})
    today = date.today()
    for offset in range(14):
        res = client.post(f"{API}/sales", headers=admin_headers, json={"product_id": pid, "tanggal": (today - timedelta(days=offset)).isoformat(), "jumlah": 80})
        assert res.status_code == 201, res.text

    trained = client.post(f"{API}/ml/train", headers=admin_headers)
    assert trained.status_code == 200, trained.text
    new_run = trained.json()
    assert new_run["training_rows"] > 0

    # model baru belum punya prediksi sampai dijalankan
    assert client.get(f"{API}/ml/predictions", headers=admin_headers).status_code == 404

    predicted = client.post(f"{API}/ml/predict", headers=admin_headers, json={"horizon_days": 14})
    assert predicted.status_code == 200, predicted.text
    after = client.get(f"{API}/ml/predictions", headers=admin_headers).json()["items"]
    after_total = next(i["total_predicted"] for i in after if i["product_id"] == pid)
    # permintaan naik dari ~10/hari menjadi 80/hari -> prediksi harus naik signifikan
    assert after_total > before_total * 1.5, f"prediksi tidak berubah sesuai data: {before_total} -> {after_total}"

    # riwayat pelatihan bertambah dan hanya satu model aktif
    runs = client.get(f"{API}/ml/models", headers=admin_headers).json()
    assert len(runs) == 2 and sum(1 for r in runs if r["is_active"]) == 1 and runs[0]["is_active"] is True


def test_10_dashboard_and_reports(client, admin_headers, manager_headers):
    overview = client.get(f"{API}/dashboard/overview", headers=manager_headers).json()
    s = overview["summary"]
    assert s["total_products"] >= 16 and s["total_stock_units"] > 0 and s["inventory_value"] > 0
    assert s["active_model_version"] is not None and s["active_model_mape"] is not None
    assert s["last_forecast_horizon"] == 14 and len(overview["sales_trend"]) == 30
    assert len(overview["stock_by_category"]) == 5

    for name in ("sales", "stock-movements", "forecast", "model-performance"):
        csv_res = client.get(f"{API}/reports/{name}", headers=admin_headers, params={"format": "csv"})
        assert csv_res.status_code == 200
        assert "text/csv" in csv_res.headers["content-type"]
        assert len(csv_res.text.splitlines()) > 1
        json_res = client.get(f"{API}/reports/{name}", headers=manager_headers)
        assert json_res.status_code == 200 and len(json_res.json()["columns"]) > 0

    sales_report = client.get(f"{API}/reports/sales", headers=admin_headers, params={"group_by": "category"}).json()
    assert [c["key"] for c in sales_report["columns"]][:2] == ["kategori", "unit_terjual"]
    perf = client.get(f"{API}/reports/model-performance", headers=admin_headers).json()
    assert len(perf["rows"]) == 2 and perf["rows"][0]["is_active"] == "Ya"
