import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Boxes,
  BrainCircuit,
  ClipboardCheck,
  Package,
  RefreshCw,
  ShoppingCart,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import api, { errMsg } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'
import { Badge, Button, Card, CardHeader, EmptyState, LoadingBlock, StatCard, useToast } from '../components/ui.jsx'
import { CategoryStockChart, SalesTrendChart } from '../components/charts.jsx'
import { fmtNum, fmtPct, fmtRupiah, MODEL_LABELS } from '../utils/format.js'

export default function DashboardPage() {
  const { isAdmin } = useAuth()
  const toast = useToast()
  const [days, setDays] = useState(30)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true)
      else setLoading(true)
      try {
        const res = await api.get('/dashboard/overview', { params: { days } })
        setData(res.data)
      } catch (err) {
        toast.error(errMsg(err))
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [days, toast],
  )

  useEffect(() => {
    load()
  }, [load])

  if (loading && !data) return <LoadingBlock label="Memuat dashboard..." />
  if (!data) {
    return (
      <Card>
        <EmptyState icon={AlertTriangle} title="Gagal memuat dashboard" description="Periksa koneksi ke backend lalu coba lagi." action={<Button onClick={() => load()}>Coba Lagi</Button>} />
      </Card>
    )
  }

  const s = data.summary
  const growth = s.revenue_growth_pct

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-zinc-900">Ringkasan Bisnis</h2>
          <p className="mt-1 text-sm text-zinc-500">Pantau kesehatan persediaan, penjualan, dan kesiapan restock dalam satu layar.</p>
        </div>
        <Button variant="secondary" size="sm" loading={refreshing} onClick={() => load(true)}>
          <RefreshCw className="h-3.5 w-3.5" /> Segarkan
        </Button>
      </div>

      {/* KPI */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard label="Penjualan 30 Hari" value={`${fmtNum(s.sales_30d_units)} unit`} sub={fmtRupiah(s.sales_30d_revenue, true)} icon={ShoppingCart} tone="orange" />
        <StatCard
          label="Pertumbuhan Omzet"
          value={growth === null || growth === undefined ? '—' : `${growth > 0 ? '+' : ''}${fmtPct(growth)}`}
          sub={growth === null ? 'Belum ada data pembanding' : `vs 30 hari sebelumnya (${fmtRupiah(s.sales_prev_30d_revenue, true)})`}
          icon={growth !== null && growth < 0 ? ArrowDownRight : ArrowUpRight}
          tone={growth !== null && growth < 0 ? 'red' : 'green'}
        />
        <StatCard label="Nilai Persediaan" value={fmtRupiah(s.inventory_value, true)} sub={`${fmtNum(s.total_stock_units)} unit · ${s.total_products} produk aktif`} icon={Wallet} tone="blue" />
        <StatCard label="Produk Stok Rendah" value={fmtNum(s.low_stock_count)} sub={s.low_stock_count > 0 ? 'Perlu perhatian restock' : 'Semua stok aman'} icon={AlertTriangle} tone={s.low_stock_count > 0 ? 'red' : 'green'} />
        <StatCard label="Rekomendasi Menunggu" value={fmtNum(s.pending_recommendations)} sub="Menunggu keputusan Manager" icon={ClipboardCheck} tone={s.pending_recommendations > 0 ? 'orange' : 'zinc'} />
        <StatCard
          label="MAPE Model Aktif"
          value={s.active_model_mape === null || s.active_model_mape === undefined ? '—' : fmtPct(s.active_model_mape)}
          sub={s.active_model_version ? `${MODEL_LABELS[s.active_model_name] || s.active_model_name} · ${s.active_model_version}` : 'Model belum dilatih'}
          icon={BrainCircuit}
          tone="purple"
        />
      </div>

      {/* Status AI */}
      <Card className="overflow-hidden">
        <div className="flex flex-col gap-4 bg-gradient-to-r from-zinc-950 via-zinc-900 to-zinc-900 p-5 text-white sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-orange-500/15 text-orange-400 ring-1 ring-orange-500/30">
              <BrainCircuit className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold">
                {s.active_model_version ? 'Model AI aktif siap digunakan' : 'Model AI belum dilatih'}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-zinc-400">
                {s.active_model_version
                  ? `Versi ${s.active_model_version} (${MODEL_LABELS[s.active_model_name] || s.active_model_name})${s.last_forecast_horizon ? ` · prediksi aktif ${s.last_forecast_horizon} hari ke depan` : ' · belum ada batch prediksi'}. Prediksi dihitung dari data penjualan historis, bukan angka tetap.`
                  : isAdmin
                    ? 'Latih model dari data penjualan historis, lalu jalankan prediksi untuk mendapatkan rekomendasi restock.'
                    : 'Tunggu Admin melatih model dan menjalankan prediksi permintaan.'}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 gap-2">
            <Link to="/forecast">
              <Button variant="primary" size="sm">
                {isAdmin && !s.active_model_version ? 'Latih Model' : 'Lihat Prediksi AI'}
              </Button>
            </Link>
            <Link to="/recommendations">
              <Button variant="dark" size="sm" className="border border-zinc-700">
                Rekomendasi Restock
              </Button>
            </Link>
          </div>
        </div>
      </Card>

      {/* Grafik tren + top produk */}
      <div className="grid gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader
            title="Tren Penjualan Harian"
            subtitle={`Total unit terjual per hari — ${days} hari terakhir`}
            actions={
              <div className="inline-flex rounded-lg bg-zinc-100 p-0.5">
                {[30, 90].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDays(d)}
                    className={`rounded-md px-3 py-1 text-xs font-semibold transition ${days === d ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-500 hover:text-zinc-800'}`}
                  >
                    {d} hari
                  </button>
                ))}
              </div>
            }
          />
          <div className="p-4">
            <SalesTrendChart data={data.sales_trend} />
          </div>
        </Card>

        <Card>
          <CardHeader title="Top 5 Produk Terlaris" subtitle="30 hari terakhir berdasarkan unit terjual" />
          {data.top_products.length === 0 ? (
            <EmptyState icon={TrendingUp} title="Belum ada penjualan" description="Data penjualan 30 hari terakhir belum tersedia." />
          ) : (
            <div className="divide-y divide-zinc-100">
              {data.top_products.map((p, idx) => (
                <div key={p.product_id} className="flex items-center gap-3 px-5 py-3">
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold ${idx === 0 ? 'bg-orange-500 text-white' : 'bg-zinc-100 text-zinc-600'}`}>
                    {idx + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-zinc-900">{p.nama}</p>
                    <p className="text-[11px] text-zinc-500">
                      {p.sku} · {fmtRupiah(p.revenue, true)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-zinc-900">{fmtNum(p.units_sold)}</p>
                    <p className="text-[10px] uppercase tracking-wide text-zinc-400">unit</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Distribusi stok + stok rendah */}
      <div className="grid gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Distribusi Stok per Kategori" subtitle="Total unit stok produk aktif" />
          <div className="p-4">
            <CategoryStockChart data={data.stock_by_category} />
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Produk Stok Rendah"
            subtitle="Stok saat ini ≤ stok minimum"
            actions={
              <Link to="/inventory" className="text-xs font-semibold text-orange-600 hover:text-orange-700">
                Lihat stok →
              </Link>
            }
          />
          {data.low_stock_products.length === 0 ? (
            <EmptyState icon={Boxes} title="Semua stok aman" description="Tidak ada produk yang berada di bawah atau sama dengan stok minimum." />
          ) : (
            <div className="divide-y divide-zinc-100">
              {data.low_stock_products.map((p) => (
                <div key={p.product_id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-zinc-900">{p.nama}</p>
                    <p className="text-[11px] text-zinc-500">
                      {p.sku} · lead time {p.lead_time_days} hari
                    </p>
                  </div>
                  <Badge color="red">
                    {p.stok} / min {p.stok_minimum}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}
