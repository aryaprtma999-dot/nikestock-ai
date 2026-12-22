import { useCallback, useEffect, useMemo, useState } from 'react'
import { Plus, Receipt, Search, ShoppingCart } from 'lucide-react'
import api, { errMsg } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'
import { Badge, Button, Card, EmptyState, Field, LoadingBlock, Modal, Pagination, useToast } from '../components/ui.jsx'
import { daysAgoISO, fmtDate, fmtNum, fmtRupiah, todayISO } from '../utils/format.js'

const emptyForm = () => ({ product_id: '', tanggal: todayISO(), jumlah: 1, harga_satuan: '', is_promo: false, keterangan: '' })

export default function SalesPage() {
  const { isAdmin } = useAuth()
  const toast = useToast()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [products, setProducts] = useState([])
  const [filters, setFilters] = useState({ start_date: daysAgoISO(29), end_date: todayISO(), product_id: '', search: '' })
  const [searchInput, setSearchInput] = useState('')
  const [page, setPage] = useState(1)
  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState(emptyForm())
  const [saving, setSaving] = useState(false)

  const loadProducts = useCallback(async () => {
    try {
      const res = await api.get('/products', { params: { size: 100 } })
      setProducts(res.data.items)
    } catch (err) {
      toast.error(errMsg(err))
    }
  }, [toast])

  const loadSales = useCallback(async () => {
    setLoading(true)
    try {
      const params = { page, size: 10 }
      Object.entries(filters).forEach(([k, v]) => {
        if (v) params[k] = v
      })
      const res = await api.get('/sales', { params })
      setData(res.data)
    } catch (err) {
      toast.error(errMsg(err))
    } finally {
      setLoading(false)
    }
  }, [page, filters, toast])

  useEffect(() => {
    loadProducts()
  }, [loadProducts])

  useEffect(() => {
    loadSales()
  }, [loadSales])

  const setFilter = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }))
    setPage(1)
  }

  const activeProducts = useMemo(() => products.filter((p) => p.is_active), [products])
  const selectedProduct = products.find((p) => p.id === Number(form.product_id))

  const openModal = () => {
    setForm(emptyForm())
    setModalOpen(true)
  }

  const chooseProduct = (productId) => {
    const p = products.find((x) => x.id === Number(productId))
    setForm((f) => ({ ...f, product_id: productId, harga_satuan: p ? p.harga_jual : '' }))
  }

  const total = (Number(form.jumlah) || 0) * (Number(form.harga_satuan) || 0)

  const submit = async (e) => {
    e.preventDefault()
    if (!form.product_id) {
      toast.error('Pilih produk terlebih dahulu')
      return
    }
    setSaving(true)
    try {
      await api.post('/sales', {
        product_id: Number(form.product_id),
        tanggal: form.tanggal,
        jumlah: Number(form.jumlah),
        harga_satuan: form.harga_satuan === '' ? null : Number(form.harga_satuan),
        is_promo: Boolean(form.is_promo),
        keterangan: form.keterangan.trim() || null,
      })
      toast.success('Transaksi penjualan dicatat & stok otomatis berkurang')
      setModalOpen(false)
      await Promise.all([loadSales(), loadProducts()])
    } catch (err) {
      toast.error(errMsg(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-zinc-900">Penjualan</h2>
          <p className="mt-1 text-sm text-zinc-500">Catat transaksi penjualan — stok berkurang otomatis dan tercatat di ledger. Data ini menjadi sumber pelatihan model AI.</p>
        </div>
        {isAdmin && (
          <Button size="sm" onClick={openModal}>
            <Plus className="h-4 w-4" /> Catat Penjualan
          </Button>
        )}
      </div>

      <Card>
        <div className="flex flex-wrap items-end gap-3 border-b border-zinc-100 p-4">
          <form
            className="flex min-w-[220px] flex-1 gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              setFilter('search', searchInput.trim())
            }}
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input className="input pl-9" placeholder="Cari invoice, produk, atau SKU..." value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
            </div>
            <Button type="submit" variant="dark">
              Cari
            </Button>
          </form>
          <Field label="Dari Tanggal" className="w-auto">
            <input type="date" className="input" value={filters.start_date} onChange={(e) => setFilter('start_date', e.target.value)} />
          </Field>
          <Field label="Sampai" className="w-auto">
            <input type="date" className="input" value={filters.end_date} onChange={(e) => setFilter('end_date', e.target.value)} />
          </Field>
          <Field label="Produk" className="w-auto">
            <select className="input min-w-[170px] max-w-[240px]" value={filters.product_id} onChange={(e) => setFilter('product_id', e.target.value)}>
              <option value="">Semua Produk</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.sku} — {p.nama}
                </option>
              ))}
            </select>
          </Field>
        </div>

        {loading ? (
          <LoadingBlock />
        ) : !data || data.items.length === 0 ? (
          <EmptyState icon={ShoppingCart} title="Tidak ada transaksi penjualan" description="Ubah rentang tanggal/filter, atau catat transaksi penjualan baru." />
        ) : (
          <>
            <div className="table-wrap">
              <table className="w-full min-w-[960px]">
                <thead className="border-b border-zinc-100 bg-zinc-50/60">
                  <tr>
                    <th className="th">Invoice</th>
                    <th className="th">Tanggal</th>
                    <th className="th">Produk</th>
                    <th className="th text-right">Jumlah</th>
                    <th className="th text-right">Harga Satuan</th>
                    <th className="th text-right">Total</th>
                    <th className="th">Promo</th>
                    <th className="th">Dicatat Oleh</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {data.items.map((s) => (
                    <tr key={s.id} className="hover:bg-zinc-50/60">
                      <td className="td whitespace-nowrap font-mono text-xs font-semibold text-zinc-800">{s.invoice_no}</td>
                      <td className="td whitespace-nowrap">{fmtDate(s.tanggal)}</td>
                      <td className="td">
                        <p className="font-semibold text-zinc-900">{s.product_name}</p>
                        <p className="text-[11px] text-zinc-500">
                          {s.product_sku}
                          {s.keterangan ? ` · ${s.keterangan}` : ''}
                        </p>
                      </td>
                      <td className="td text-right font-semibold">{fmtNum(s.jumlah)}</td>
                      <td className="td text-right">{fmtRupiah(s.harga_satuan)}</td>
                      <td className="td text-right font-bold text-zinc-900">{fmtRupiah(s.total_harga)}</td>
                      <td className="td">{s.is_promo ? <Badge color="orange">Promo</Badge> : <span className="text-xs text-zinc-400">—</span>}</td>
                      <td className="td whitespace-nowrap text-xs">{s.user_name}</td>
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
        title="Catat Penjualan"
        subtitle="Invoice dibuat otomatis · stok berkurang dalam transaksi yang sama"
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="sale-form" loading={saving}>
              <Receipt className="h-4 w-4" /> Simpan Penjualan
            </Button>
          </>
        }
      >
        <form id="sale-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <Field label="Produk" className="sm:col-span-2">
            <select className="input" required value={form.product_id} onChange={(e) => chooseProduct(e.target.value)}>
              <option value="">Pilih produk</option>
              {activeProducts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.sku} — {p.nama} · stok {p.stok}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Tanggal Transaksi" hint="Boleh tanggal lampau untuk input data historis">
            <input type="date" className="input" required max={todayISO()} value={form.tanggal} onChange={(e) => setForm((f) => ({ ...f, tanggal: e.target.value }))} />
          </Field>
          <Field label="Jumlah (unit)">
            <input type="number" className="input" required min="1" step="1" value={form.jumlah} onChange={(e) => setForm((f) => ({ ...f, jumlah: e.target.value }))} />
          </Field>
          <Field label="Harga Satuan (Rp)" hint="Default harga jual produk, dapat disesuaikan">
            <input type="number" className="input" min="0" step="1000" required value={form.harga_satuan} onChange={(e) => setForm((f) => ({ ...f, harga_satuan: e.target.value }))} />
          </Field>
          <Field label="Keterangan (opsional)">
            <input className="input" maxLength={255} value={form.keterangan} onChange={(e) => setForm((f) => ({ ...f, keterangan: e.target.value }))} placeholder="mis. Pembelian online / toko" />
          </Field>
          <div className="sm:col-span-2">
            <label className="flex items-center gap-2 text-sm text-zinc-700">
              <input type="checkbox" className="h-4 w-4 rounded border-zinc-300 text-orange-500 focus:ring-orange-500" checked={form.is_promo} onChange={(e) => setForm((f) => ({ ...f, is_promo: e.target.checked }))} />
              Transaksi promo / diskon (menjadi fitur tambahan untuk model AI)
            </label>
          </div>
          <div className="rounded-xl bg-zinc-50 p-4 sm:col-span-2">
            <div className="flex items-center justify-between text-sm">
              <span className="text-zinc-500">Total penjualan</span>
              <span className="text-lg font-extrabold text-zinc-900">{fmtRupiah(total)}</span>
            </div>
            {selectedProduct && (
              <p className="mt-2 text-xs text-zinc-500">
                Stok tersedia <b className="text-zinc-800">{selectedProduct.stok}</b> unit. Setelah transaksi ini:{' '}
                <b className={selectedProduct.stok - Number(form.jumlah || 0) < 0 ? 'text-red-600' : 'text-zinc-800'}>
                  {selectedProduct.stok - (Number(form.jumlah) || 0)} unit
                </b>
                {selectedProduct.stok - Number(form.jumlah || 0) < 0 && ' — stok tidak mencukupi, transaksi akan ditolak.'}
              </p>
            )}
          </div>
        </form>
      </Modal>
    </div>
  )
}
