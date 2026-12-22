import { useCallback, useEffect, useState } from 'react'
import { ArrowRightLeft, BrainCircuit, Download, FileBarChart2, FileSpreadsheet, Receipt, Sparkles } from 'lucide-react'
import api, { downloadFile, errMsg } from '../api/client.js'
import { Button, Card, EmptyState, Field, LoadingBlock, useToast } from '../components/ui.jsx'
import { daysAgoISO, fmtDate, fmtNum, fmtRupiah, todayISO } from '../utils/format.js'

const TABS = [
  { id: 'sales', label: 'Laporan Penjualan', icon: Receipt, endpoint: '/reports/sales' },
  { id: 'movements', label: 'Mutasi Stok', icon: ArrowRightLeft, endpoint: '/reports/stock-movements' },
  { id: 'forecast', label: 'Prediksi & Restock', icon: Sparkles, endpoint: '/reports/forecast' },
  { id: 'performance', label: 'Performa Model', icon: BrainCircuit, endpoint: '/reports/model-performance' },
]

const MONEY_KEYS = new Set(['omzet', 'estimasi_biaya'])
const DATE_KEYS = new Set(['tanggal', 'mulai', 'selesai', 'trained_at'])
const DATETIME_KEYS = new Set(['trained_at'])

function renderCell(key, value) {
  if (value === null || value === undefined || value === '') return <span className="text-zinc-300">—</span>
  if (MONEY_KEYS.has(key)) return fmtRupiah(value)
  if (DATE_KEYS.has(key)) return fmtDate(value, DATETIME_KEYS.has(key))
  if (typeof value === 'number') return fmtNum(value, Number.isInteger(value) ? 0 : 2)
  return String(value)
}

export default function ReportsPage() {
  const toast = useToast()
  const [tab, setTab] = useState('sales')
  const [products, setProducts] = useState([])
  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(true)
  const [exporting, setExporting] = useState(false)
  const [salesGroup, setSalesGroup] = useState('product')
  const [salesRange, setSalesRange] = useState({ start_date: daysAgoISO(29), end_date: todayISO() })
  const [mvRange, setMvRange] = useState({ start_date: '', end_date: '', product_id: '' })

  useEffect(() => {
    api
      .get('/products', { params: { size: 100 } })
      .then((res) => setProducts(res.data.items))
      .catch(() => {})
  }, [])

  const buildParams = useCallback(() => {
    if (tab === 'sales') {
      const params = { group_by: salesGroup }
      if (salesRange.start_date) params.start_date = salesRange.start_date
      if (salesRange.end_date) params.end_date = salesRange.end_date
      return params
    }
    if (tab === 'movements') {
      const params = {}
      if (mvRange.start_date) params.start_date = mvRange.start_date
      if (mvRange.end_date) params.end_date = mvRange.end_date
      if (mvRange.product_id) params.product_id = mvRange.product_id
      return params
    }
    return {}
  }, [tab, salesGroup, salesRange, mvRange])

  const loadReport = useCallback(async () => {
    setLoading(true)
    try {
      const endpoint = TABS.find((t) => t.id === tab).endpoint
      const res = await api.get(endpoint, { params: buildParams() })
      setReport(res.data)
    } catch (err) {
      toast.error(errMsg(err))
      setReport(null)
    } finally {
      setLoading(false)
    }
  }, [tab, buildParams, toast])

  useEffect(() => {
    loadReport()
  }, [loadReport])

  const exportCsv = async () => {
    setExporting(true)
    try {
      const current = TABS.find((t) => t.id === tab)
      const params = new URLSearchParams({ ...buildParams(), format: 'csv' })
      await downloadFile(`${current.endpoint}?${params.toString()}`, `${tab}_nikestock_${todayISO()}.csv`)
      toast.success('File CSV berhasil diunduh')
    } catch (err) {
      toast.error(errMsg(err))
    } finally {
      setExporting(false)
    }
  }

  const rows = report?.rows || []
  const shownRows = rows.slice(0, 100)

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight text-zinc-900">Laporan</h2>
        <p className="mt-1 text-sm text-zinc-500">Analisis penjualan, mutasi stok, hasil prediksi & restock, serta performa model AI — dapat diekspor ke CSV.</p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold transition ${
              tab === t.id ? 'border-zinc-900 bg-zinc-900 text-white shadow-sm' : 'border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-900'
            }`}
          >
            <t.icon className="h-4 w-4" /> {t.label}
          </button>
        ))}
      </div>

      <Card>
        <div className="flex flex-wrap items-end gap-3 border-b border-zinc-100 p-4">
          {tab === 'sales' && (
            <>
              <Field label="Kelompokkan" className="w-auto">
                <select className="input min-w-[170px]" value={salesGroup} onChange={(e) => setSalesGroup(e.target.value)}>
                  <option value="product">Per Produk</option>
                  <option value="category">Per Kategori</option>
                  <option value="day">Per Hari</option>
                </select>
              </Field>
              <Field label="Dari Tanggal" className="w-auto">
                <input type="date" className="input" value={salesRange.start_date} onChange={(e) => setSalesRange((r) => ({ ...r, start_date: e.target.value }))} />
              </Field>
              <Field label="Sampai" className="w-auto">
                <input type="date" className="input" value={salesRange.end_date} onChange={(e) => setSalesRange((r) => ({ ...r, end_date: e.target.value }))} />
              </Field>
            </>
          )}
          {tab === 'movements' && (
            <>
              <Field label="Produk" className="min-w-[200px] flex-1">
                <select className="input" value={mvRange.product_id} onChange={(e) => setMvRange((r) => ({ ...r, product_id: e.target.value }))}>
                  <option value="">Semua Produk</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku} — {p.nama}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Dari Tanggal" className="w-auto">
                <input type="date" className="input" value={mvRange.start_date} onChange={(e) => setMvRange((r) => ({ ...r, start_date: e.target.value }))} />
              </Field>
              <Field label="Sampai" className="w-auto">
                <input type="date" className="input" value={mvRange.end_date} onChange={(e) => setMvRange((r) => ({ ...r, end_date: e.target.value }))} />
              </Field>
            </>
          )}
          {tab === 'forecast' && <p className="text-xs text-zinc-500">Menampilkan prediksi terbaru dari model aktif beserta rekomendasi restock yang sedang berjalan / sudah diputuskan pada siklus terakhir.</p>}
          {tab === 'performance' && <p className="text-xs text-zinc-500">Membandingkan metrik uji setiap model yang pernah dilatih terhadap baseline seasonal naive (lag-7) pada data uji yang sama.</p>}
          <div className="ml-auto">
            <Button variant="dark" size="sm" onClick={exportCsv} loading={exporting} disabled={loading || !report}>
              {!exporting && <Download className="h-4 w-4" />} Unduh CSV
            </Button>
          </div>
        </div>

        {loading ? (
          <LoadingBlock label="Menyusun laporan..." />
        ) : !report || rows.length === 0 ? (
          <EmptyState icon={FileSpreadsheet} title="Belum ada data untuk laporan ini" description={tab === 'forecast' ? 'Latih model dan jalankan prediksi terlebih dahulu, lalu buka kembali laporan ini.' : 'Ubah filter tanggal atau pastikan data transaksi sudah tercatat.'} />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4">
              <div>
                <h3 className="text-sm font-bold text-zinc-900">{report.title}</h3>
                <p className="text-[11px] text-zinc-500">
                  {rows.length} baris data · dibuat {fmtDate(report.generated_at, true)}
                  {rows.length > 100 ? ' · menampilkan 100 baris pertama di layar, unduh CSV untuk data lengkap' : ''}
                </p>
              </div>
            </div>
            <div className="table-wrap mt-3">
              <table className="w-full">
                <thead className="border-y border-zinc-100 bg-zinc-50/60">
                  <tr>
                    {report.columns.map((c) => (
                      <th key={c.key} className="th whitespace-nowrap">
                        {c.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {shownRows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-zinc-50/60">
                      {report.columns.map((c) => (
                        <td key={c.key} className="td whitespace-nowrap">
                          {renderCell(c.key, row[c.key])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>

      <div className="flex items-center gap-2 text-[11px] text-zinc-400">
        <FileBarChart2 className="h-3.5 w-3.5" /> Semua laporan dihitung langsung dari database PostgreSQL — tidak ada angka statis.
      </div>
    </div>
  )
}
