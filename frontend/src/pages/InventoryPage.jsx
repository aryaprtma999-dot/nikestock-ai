import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, ArrowRightLeft, Boxes, Plus } from 'lucide-react'
import api, { errMsg } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'
import { Badge, Button, Card, CardHeader, EmptyState, Field, LoadingBlock, Modal, Pagination, useToast } from '../components/ui.jsx'
import { fmtDate, fmtNum, MOVEMENT_LABELS } from '../utils/format.js'

const TYPE_BADGE = { masuk: 'green', keluar: 'red', penjualan: 'orange', penyesuaian: 'blue' }

function movementSign(mv) {
  const delta = mv.stok_sesudah - mv.stok_sebelum
  return delta > 0 ? `+${fmtNum(delta)}` : `−${fmtNum(Math.abs(delta))}`
}

export default function InventoryPage() {
  const { isAdmin } = useAuth()
  const toast = useToast()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [lowStock, setLowStock] = useState([])
  const [products, setProducts] = useState([])
  const [filters, setFilters] = useState({ product_id: '', tipe: '', start_date: '', end_date: '' })
  const [page, setPage] = useState(1)
  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState({ product_id: '', tipe: 'masuk', jumlah: '', catatan: '' })
  const [saving, setSaving] = useState(false)

  const loadAux = useCallback(async () => {
    try {
      const [lowRes, prodRes] = await Promise.all([api.get('/stock/low'), api.get('/products', { params: { size: 100 } })])
      setLowStock(lowRes.data)
      setProducts(prodRes.data.items)
    } catch (err) {
      toast.error(errMsg(err))
    }
  }, [toast])

  const loadMovements = useCallback(async () => {
    setLoading(true)
    try {
      const params = { page, size: 10 }
      Object.entries(filters).forEach(([k, v]) => {
        if (v) params[k] = v
      })
      const res = await api.get('/stock/movements', { params })
      setData(res.data)
    } catch (err) {
      toast.error(errMsg(err))
    } finally {
      setLoading(false)
    }
  }, [page, filters, toast])

  useEffect(() => {
    loadAux()
  }, [loadAux])

  useEffect(() => {
    loadMovements()
  }, [loadMovements])

  const setFilter = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }))
    setPage(1)
  }

  const openModal = () => {
    setForm({ product_id: lowStock[0]?.id || products.find((p) => p.is_active)?.id || '', tipe: 'masuk', jumlah: '', catatan: '' })
    setModalOpen(true)
  }

  const submit = async (e) => {
    e.preventDefault()
    if (!form.product_id) {
      toast.error('Pilih produk terlebih dahulu')
      return
    }
    setSaving(true)
    try {
      const qty = Number(form.jumlah)
      await api.post('/stock/movements', {
        product_id: Number(form.product_id),
        tipe: form.tipe,
        jumlah: form.tipe === 'penyesuaian' ? qty : Math.abs(qty),
        catatan: form.catatan.trim() || null,
      })
      toast.success('Mutasi stok berhasil dicatat')
      setModalOpen(false)
      await Promise.all([loadMovements(), loadAux()])
    } catch (err) {
      toast.error(errMsg(err))
    } finally {
      setSaving(false)
    }
  }

  const selectedProduct = products.find((p) => p.id === Number(form.product_id))

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-zinc-900">Stok & Mutasi</h2>
          <p className="mt-1 text-sm text-zinc-500">Setiap perubahan stok tercatat di ledger: stok sebelum, jumlah, dan stok sesudah.</p>
        </div>
        {isAdmin && (
          <Button size="sm" onClick={openModal}>
            <Plus className="h-4 w-4" /> Catat Mutasi Stok
          </Button>
        )}
      </div>

      {/* Peringatan stok rendah */}
      {lowStock.length > 0 ? (
        <Card className="border-red-200 bg-red-50/50">
          <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-600">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-red-800">{lowStock.length} produk berada pada atau di bawah stok minimum</p>
                <p className="text-xs text-red-600">Segera lakukan restock atau periksa rekomendasi restock dari model AI.</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {lowStock.slice(0, 4).map((p) => (
                <Badge key={p.id} color="red">
                  {p.sku} · {p.stok}/{p.stok_minimum}
                </Badge>
              ))}
              {lowStock.length > 4 && <Badge color="red">+{lowStock.length - 4} lainnya</Badge>}
            </div>
          </div>
        </Card>
      ) : (
        <Card className="border-emerald-200 bg-emerald-50/50">
          <div className="flex items-center gap-3 p-4">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600">
              <Boxes className="h-5 w-5" />
            </div>
            <p className="text-sm font-semibold text-emerald-800">Semua produk aktif berada di atas stok minimum.</p>
          </div>
        </Card>
      )}

      {/* Filter + tabel mutasi */}
      <Card>
        <CardHeader title="Riwayat Mutasi Stok" subtitle="Urut dari yang terbaru" />
        <div className="flex flex-wrap items-end gap-3 border-b border-zinc-100 p-4">
          <Field label="Produk" className="min-w-[200px] flex-1">
            <select className="input" value={filters.product_id} onChange={(e) => setFilter('product_id', e.target.value)}>
              <option value="">Semua Produk</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.sku} — {p.nama}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Tipe" className="w-auto">
            <select className="input min-w-[140px]" value={filters.tipe} onChange={(e) => setFilter('tipe', e.target.value)}>
              <option value="">Semua Tipe</option>
              {Object.entries(MOVEMENT_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Dari Tanggal" className="w-auto">
            <input type="date" className="input" value={filters.start_date} onChange={(e) => setFilter('start_date', e.target.value)} />
          </Field>
          <Field label="Sampai" className="w-auto">
            <input type="date" className="input" value={filters.end_date} onChange={(e) => setFilter('end_date', e.target.value)} />
          </Field>
        </div>

        {loading ? (
          <LoadingBlock />
        ) : !data || data.items.length === 0 ? (
          <EmptyState icon={ArrowRightLeft} title="Belum ada mutasi stok" description="Ubah filter atau catat mutasi stok baru." />
        ) : (
          <>
            <div className="table-wrap">
              <table className="w-full min-w-[960px] [&_td]:px-3 [&_th]:px-3">
                <thead className="border-b border-zinc-100 bg-zinc-50/60">
                  <tr>
                    <th className="th">Waktu</th>
                    <th className="th">Produk</th>
                    <th className="th">Tipe</th>
                    <th className="th text-right">Perubahan</th>
                    <th className="th text-right">Stok (sebelum → sesudah)</th>
                    <th className="th">Catatan</th>
                    <th className="th">Referensi / Petugas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {data.items.map((mv) => (
                    <tr key={mv.id} className="hover:bg-zinc-50/60">
                      <td className="td whitespace-nowrap text-xs text-zinc-500">{fmtDate(mv.created_at, true)}</td>
                      <td className="td min-w-[190px]">
                        <p className="font-semibold leading-snug text-zinc-900">{mv.product_name}</p>
                        <p className="text-[11px] text-zinc-500">{mv.product_sku}</p>
                      </td>
                      <td className="td">
                        <Badge color={TYPE_BADGE[mv.tipe]}>{MOVEMENT_LABELS[mv.tipe] || mv.tipe}</Badge>
                      </td>
                      <td className={`td whitespace-nowrap text-right font-bold ${mv.stok_sesudah >= mv.stok_sebelum ? 'text-emerald-600' : 'text-red-600'}`}>{movementSign(mv)}</td>
                      <td className="td whitespace-nowrap text-right">
                        <span className="text-zinc-500">{fmtNum(mv.stok_sebelum)}</span>
                        <span className="mx-1 text-zinc-300">→</span>
                        <span className="font-semibold text-zinc-900">{fmtNum(mv.stok_sesudah)}</span>
                      </td>
                      <td className="td whitespace-nowrap text-xs text-zinc-500">
                        {mv.referensi_tipe || '—'}
                        {mv.referensi_id ? ` #${mv.referensi_id}` : ''}
                      </td>
                      <td className="td max-w-[190px] truncate text-xs text-zinc-500" title={mv.catatan || ''}>
                        {mv.catatan || '—'}
                      </td>
                      <td className="td whitespace-nowrap text-xs">
                        <p className="text-zinc-600">
                          {mv.referensi_tipe || '—'}
                          {mv.referensi_id ? ` #${mv.referensi_id}` : ''}
                        </p>
                        <p className="text-[11px] text-zinc-400">{mv.created_by_name}</p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={data.page} pages={data.pages} total={data.total} size={data.size} onChange={setPage} />
          </>
        )}
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Catat Mutasi Stok"
        subtitle="Stok produk akan diperbarui otomatis dan tercatat di ledger"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="movement-form" loading={saving}>
              Simpan Mutasi
            </Button>
          </>
        }
      >
        <form id="movement-form" onSubmit={submit} className="space-y-4">
          <Field label="Produk">
            <select className="input" required value={form.product_id} onChange={(e) => setForm((f) => ({ ...f, product_id: e.target.value }))}>
              <option value="">Pilih produk</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.sku} — {p.nama} (stok {p.stok})
                </option>
              ))}
            </select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tipe Mutasi">
              <select className="input" value={form.tipe} onChange={(e) => setForm((f) => ({ ...f, tipe: e.target.value }))}>
                <option value="masuk">Masuk — barang datang / pembelian</option>
                <option value="keluar">Keluar — rusak, sample, retur</option>
                <option value="penyesuaian">Penyesuaian — koreksi stock opname</option>
              </select>
            </Field>
            <Field
              label={form.tipe === 'penyesuaian' ? 'Jumlah (bertanda)' : 'Jumlah'}
              hint={form.tipe === 'penyesuaian' ? 'Positif menambah stok, negatif mengurangi stok' : form.tipe === 'masuk' ? 'Menambah stok' : 'Mengurangi stok'}
            >
              <input
                className="input"
                type="number"
                required
                min={form.tipe === 'penyesuaian' ? undefined : 1}
                step="1"
                value={form.jumlah}
                onChange={(e) => setForm((f) => ({ ...f, jumlah: e.target.value }))}
                placeholder={form.tipe === 'penyesuaian' ? 'mis. -2 atau 5' : 'mis. 24'}
              />
            </Field>
          </div>
          {selectedProduct && form.jumlah && (
            <div className="rounded-xl bg-zinc-50 px-4 py-3 text-xs text-zinc-600">
              Stok saat ini <b className="text-zinc-900">{selectedProduct.stok}</b> unit.
              {form.tipe === 'penyesuaian' ? (
                <>
                  {' '}
                  Perkiraan stok setelah mutasi: <b className="text-zinc-900">{selectedProduct.stok + Number(form.jumlah || 0)}</b> unit.
                </>
              ) : (
                <>
                  {' '}
                  Perkiraan stok setelah mutasi: <b className="text-zinc-900">{selectedProduct.stok + (form.tipe === 'masuk' ? 1 : -1) * Math.abs(Number(form.jumlah || 0))}</b> unit.
                </>
              )}
            </div>
          )}
          <Field label="Catatan (opsional)">
            <input className="input" maxLength={255} value={form.catatan} onChange={(e) => setForm((f) => ({ ...f, catatan: e.target.value }))} placeholder="mis. Pengiriman dari distributor / barang rusak" />
          </Field>
        </form>
      </Modal>
    </div>
  )
}
