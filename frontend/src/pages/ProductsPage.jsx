import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, FolderEdit, Pencil, Plus, Power, Search, Tags, Trash2 } from 'lucide-react'
import api, { errMsg } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'
import { Badge, Button, Card, EmptyState, Field, LoadingBlock, Modal, Pagination, useToast } from '../components/ui.jsx'
import { fmtNum, fmtRupiah } from '../utils/format.js'

const EMPTY_PRODUCT = {
  sku: '',
  nama: '',
  kategori_id: '',
  ukuran: '',
  warna: '',
  harga_jual: '',
  harga_modal: '',
  stok: 0,
  stok_minimum: 5,
  lead_time_days: 7,
  is_active: true,
}

function CategoryManager({ open, onClose, categories, reload }) {
  const toast = useToast()
  const [nama, setNama] = useState('')
  const [deskripsi, setDeskripsi] = useState('')
  const [saving, setSaving] = useState(false)
  const [editId, setEditId] = useState(null)
  const [editNama, setEditNama] = useState('')

  const add = async (e) => {
    e.preventDefault()
    if (!nama.trim()) return
    setSaving(true)
    try {
      await api.post('/categories', { nama: nama.trim(), deskripsi: deskripsi.trim() || null })
      toast.success('Kategori ditambahkan')
      setNama('')
      setDeskripsi('')
      await reload()
    } catch (err) {
      toast.error(errMsg(err))
    } finally {
      setSaving(false)
    }
  }

  const rename = async (id) => {
    if (!editNama.trim()) return
    try {
      await api.patch(`/categories/${id}`, { nama: editNama.trim() })
      toast.success('Kategori diperbarui')
      setEditId(null)
      await reload()
    } catch (err) {
      toast.error(errMsg(err))
    }
  }

  const remove = async (cat) => {
    if (!window.confirm(`Hapus kategori "${cat.nama}"?`)) return
    try {
      await api.delete(`/categories/${cat.id}`)
      toast.success('Kategori dihapus')
      await reload()
    } catch (err) {
      toast.error(errMsg(err))
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Kelola Kategori" subtitle="Kategori yang masih dipakai produk tidak dapat dihapus" size="md" footer={<Button variant="secondary" onClick={onClose}>Tutup</Button>}>
      <form onSubmit={add} className="grid gap-3 rounded-xl bg-zinc-50 p-3 sm:grid-cols-[1fr_1fr_auto]">
        <Field label="Nama kategori">
          <input className="input" value={nama} onChange={(e) => setNama(e.target.value)} placeholder="mis. Tennis" required />
        </Field>
        <Field label="Deskripsi (opsional)">
          <input className="input" value={deskripsi} onChange={(e) => setDeskripsi(e.target.value)} placeholder="Keterangan singkat" />
        </Field>
        <div className="flex items-end">
          <Button type="submit" loading={saving} className="w-full sm:w-auto">
            <Plus className="h-4 w-4" /> Tambah
          </Button>
        </div>
      </form>
      <div className="mt-4 max-h-72 divide-y divide-zinc-100 overflow-y-auto rounded-xl border border-zinc-200">
        {categories.length === 0 && <p className="px-3 py-6 text-center text-sm text-zinc-500">Belum ada kategori.</p>}
        {categories.map((cat) => (
          <div key={cat.id} className="flex items-center gap-2 px-3 py-2.5">
            {editId === cat.id ? (
              <>
                <input className="input py-1.5" value={editNama} onChange={(e) => setEditNama(e.target.value)} autoFocus />
                <Button size="sm" onClick={() => rename(cat.id)}>
                  Simpan
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setEditId(null)}>
                  Batal
                </Button>
              </>
            ) : (
              <>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-zinc-800">{cat.nama}</p>
                  <p className="truncate text-[11px] text-zinc-500">{cat.product_count} produk · {cat.deskripsi || 'Tanpa deskripsi'}</p>
                </div>
                <button type="button" className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700" title="Ubah nama" onClick={() => { setEditId(cat.id); setEditNama(cat.nama) }}>
                  <Pencil className="h-4 w-4" />
                </button>
                <button type="button" className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600" title="Hapus" onClick={() => remove(cat)}>
                  <Trash2 className="h-4 w-4" />
                </button>
              </>
            )}
          </div>
        ))}
      </div>
    </Modal>
  )
}

export default function ProductsPage() {
  const { isAdmin } = useAuth()
  const toast = useToast()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [categories, setCategories] = useState([])
  const [search, setSearch] = useState('')
  const [appliedSearch, setAppliedSearch] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY_PRODUCT)
  const [saving, setSaving] = useState(false)
  const [catOpen, setCatOpen] = useState(false)

  const loadCategories = useCallback(async () => {
    try {
      const res = await api.get('/categories')
      setCategories(res.data)
    } catch (err) {
      toast.error(errMsg(err))
    }
  }, [toast])

  const loadProducts = useCallback(async () => {
    setLoading(true)
    try {
      const params = { page, size: 10 }
      if (appliedSearch) params.search = appliedSearch
      if (categoryId) params.category_id = categoryId
      if (statusFilter !== 'all') params.is_active = statusFilter === 'active'
      const res = await api.get('/products', { params })
      setData(res.data)
    } catch (err) {
      toast.error(errMsg(err))
    } finally {
      setLoading(false)
    }
  }, [page, appliedSearch, categoryId, statusFilter, toast])

  useEffect(() => {
    loadCategories()
  }, [loadCategories])

  useEffect(() => {
    loadProducts()
  }, [loadProducts])

  const categoryName = useMemo(() => Object.fromEntries(categories.map((c) => [c.id, c.nama])), [categories])

  const openCreate = () => {
    setEditing(null)
    setForm({ ...EMPTY_PRODUCT, kategori_id: categories[0]?.id || '' })
    setFormOpen(true)
  }

  const openEdit = (p) => {
    setEditing(p)
    setForm({
      sku: p.sku,
      nama: p.nama,
      kategori_id: p.kategori_id,
      ukuran: p.ukuran || '',
      warna: p.warna || '',
      harga_jual: p.harga_jual,
      harga_modal: p.harga_modal,
      stok: p.stok,
      stok_minimum: p.stok_minimum,
      lead_time_days: p.lead_time_days,
      is_active: p.is_active,
    })
    setFormOpen(true)
  }

  const setField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }))

  const submit = async (e) => {
    e.preventDefault()
    if (!form.kategori_id) {
      toast.error('Pilih kategori terlebih dahulu')
      return
    }
    setSaving(true)
    try {
      const payload = {
        sku: form.sku.trim(),
        nama: form.nama.trim(),
        kategori_id: Number(form.kategori_id),
        ukuran: form.ukuran.trim() || null,
        warna: form.warna.trim() || null,
        harga_jual: Number(form.harga_jual),
        harga_modal: Number(form.harga_modal),
        stok_minimum: Number(form.stok_minimum),
        lead_time_days: Number(form.lead_time_days),
        is_active: Boolean(form.is_active),
      }
      if (editing) {
        await api.patch(`/products/${editing.id}`, payload)
        toast.success('Produk diperbarui')
      } else {
        payload.stok = Number(form.stok) || 0
        await api.post('/products', payload)
        toast.success('Produk ditambahkan')
      }
      setFormOpen(false)
      await loadProducts()
      await loadCategories()
    } catch (err) {
      toast.error(errMsg(err))
    } finally {
      setSaving(false)
    }
  }

  const toggleActive = async (p) => {
    const action = p.is_active ? 'menonaktifkan' : 'mengaktifkan'
    if (!window.confirm(`Yakin ingin ${action} produk ${p.nama} (${p.sku})?`)) return
    try {
      if (p.is_active) await api.delete(`/products/${p.id}`)
      else await api.patch(`/products/${p.id}`, { is_active: true })
      toast.success(p.is_active ? 'Produk dinonaktifkan' : 'Produk diaktifkan kembali')
      await loadProducts()
    } catch (err) {
      toast.error(errMsg(err))
    }
  }

  const submitSearch = (e) => {
    e.preventDefault()
    setPage(1)
    setAppliedSearch(search.trim())
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-zinc-900">Produk & Kategori</h2>
          <p className="mt-1 text-sm text-zinc-500">Master data SKU Nike beserta harga, stok minimum, dan lead time restock.</p>
        </div>
        {isAdmin && (
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={() => setCatOpen(true)}>
              <Tags className="h-4 w-4" /> Kelola Kategori
            </Button>
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" /> Tambah Produk
            </Button>
          </div>
        )}
      </div>

      <Card>
        <div className="flex flex-wrap items-end gap-3 border-b border-zinc-100 p-4">
          <form onSubmit={submitSearch} className="flex min-w-[220px] flex-1 gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input className="input pl-9" placeholder="Cari nama atau SKU..." value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <Button type="submit" variant="dark" size="md">
              Cari
            </Button>
          </form>
          <select
            className="input w-auto min-w-[150px]"
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value)
              setPage(1)
            }}
          >
            <option value="">Semua Kategori</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nama}
              </option>
            ))}
          </select>
          <select
            className="input w-auto min-w-[140px]"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value)
              setPage(1)
            }}
          >
            <option value="all">Semua Status</option>
            <option value="active">Aktif</option>
            <option value="inactive">Nonaktif</option>
          </select>
        </div>

        {loading ? (
          <LoadingBlock />
        ) : !data || data.items.length === 0 ? (
          <EmptyState icon={FolderEdit} title="Produk tidak ditemukan" description="Ubah filter pencarian atau tambahkan produk baru." action={isAdmin ? <Button onClick={openCreate}><Plus className="h-4 w-4" /> Tambah Produk</Button> : null} />
        ) : (
          <>
            <div className="table-wrap">
              <table className="w-full min-w-[980px]">
                <thead className="border-b border-zinc-100 bg-zinc-50/60">
                  <tr>
                    <th className="th">Produk</th>
                    <th className="th">Kategori</th>
                    <th className="th text-right">Harga Jual</th>
                    <th className="th text-right">Harga Modal</th>
                    <th className="th text-right">Stok</th>
                    <th className="th text-right">Stok Min</th>
                    <th className="th text-right">Lead Time</th>
                    <th className="th">Status</th>
                    {isAdmin && <th className="th text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {data.items.map((p) => (
                    <tr key={p.id} className="hover:bg-zinc-50/60">
                      <td className="td">
                        <p className="font-semibold text-zinc-900">{p.nama}</p>
                        <p className="text-[11px] text-zinc-500">
                          {p.sku}
                          {p.ukuran ? ` · ${p.ukuran}` : ''}
                          {p.warna ? ` · ${p.warna}` : ''}
                        </p>
                      </td>
                      <td className="td">{p.category_name || categoryName[p.kategori_id] || '—'}</td>
                      <td className="td text-right font-medium">{fmtRupiah(p.harga_jual)}</td>
                      <td className="td text-right text-zinc-500">{fmtRupiah(p.harga_modal)}</td>
                      <td className="td text-right">
                        <span className={`inline-flex items-center gap-1 font-bold ${p.is_low_stock ? 'text-red-600' : 'text-zinc-900'}`}>
                          {p.is_low_stock && <AlertTriangle className="h-3.5 w-3.5" />}
                          {fmtNum(p.stok)}
                        </span>
                      </td>
                      <td className="td text-right text-zinc-500">{fmtNum(p.stok_minimum)}</td>
                      <td className="td text-right">{p.lead_time_days} hari</td>
                      <td className="td">
                        {p.is_active ? <Badge color="green">Aktif</Badge> : <Badge color="zinc">Nonaktif</Badge>}
                        {p.is_active && p.is_low_stock && <Badge color="red" className="ml-1">Stok rendah</Badge>}
                      </td>
                      {isAdmin && (
                        <td className="td">
                          <div className="flex justify-end gap-1">
                            <button type="button" onClick={() => openEdit(p)} className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800" title="Ubah produk">
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button type="button" onClick={() => toggleActive(p)} className={`rounded-lg p-1.5 hover:bg-zinc-100 ${p.is_active ? 'text-zinc-400 hover:text-red-600' : 'text-emerald-500 hover:text-emerald-700'}`} title={p.is_active ? 'Nonaktifkan produk' : 'Aktifkan produk'}>
                              <Power className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={data.page} pages={data.pages} total={data.total} size={data.size} onChange={setPage} />
          </>
        )}
      </Card>

      {/* Modal form produk */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Ubah Produk' : 'Tambah Produk'}
        subtitle={editing ? 'Stok tidak diubah di sini — gunakan menu Stok untuk mutasi.' : 'Stok awal (jika > 0) otomatis dicatat sebagai mutasi masuk saldo awal.'}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setFormOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="product-form" loading={saving}>
              {editing ? 'Simpan Perubahan' : 'Tambah Produk'}
            </Button>
          </>
        }
      >
        <form id="product-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <Field label="SKU">
            <input className="input" required value={form.sku} onChange={(e) => setField('sku', e.target.value)} placeholder="NK-RUN-005" />
          </Field>
          <Field label="Kategori">
            <select className="input" required value={form.kategori_id} onChange={(e) => setField('kategori_id', e.target.value)}>
              <option value="">Pilih kategori</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nama}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Nama Produk" className="sm:col-span-2">
            <input className="input" required value={form.nama} onChange={(e) => setField('nama', e.target.value)} placeholder="Nike Air Zoom Pegasus 41" />
          </Field>
          <Field label="Ukuran">
            <input className="input" value={form.ukuran} onChange={(e) => setField('ukuran', e.target.value)} placeholder="42 / M / All" />
          </Field>
          <Field label="Warna">
            <input className="input" value={form.warna} onChange={(e) => setField('warna', e.target.value)} placeholder="Black" />
          </Field>
          <Field label="Harga Jual (Rp)">
            <input className="input" type="number" min="0" step="1000" required value={form.harga_jual} onChange={(e) => setField('harga_jual', e.target.value)} />
          </Field>
          <Field label="Harga Modal (Rp)">
            <input className="input" type="number" min="0" step="1000" required value={form.harga_modal} onChange={(e) => setField('harga_modal', e.target.value)} />
          </Field>
          {!editing && (
            <Field label="Stok Awal" hint="Akan dicatat sebagai mutasi masuk 'Saldo awal produk'">
              <input className="input" type="number" min="0" step="1" required value={form.stok} onChange={(e) => setField('stok', e.target.value)} />
            </Field>
          )}
          <Field label="Stok Minimum" hint="Ambang peringatan stok rendah">
            <input className="input" type="number" min="0" step="1" required value={form.stok_minimum} onChange={(e) => setField('stok_minimum', e.target.value)} />
          </Field>
          <Field label="Lead Time (hari)" hint="Estimasi waktu barang tiba setelah dipesan">
            <input className="input" type="number" min="1" max="90" step="1" required value={form.lead_time_days} onChange={(e) => setField('lead_time_days', e.target.value)} />
          </Field>
          {editing && (
            <Field label="Status Produk">
              <label className="flex h-[38px] items-center gap-2 text-sm text-zinc-700">
                <input type="checkbox" checked={form.is_active} onChange={(e) => setField('is_active', e.target.checked)} className="h-4 w-4 rounded border-zinc-300 text-orange-500 focus:ring-orange-500" />
                Produk aktif (tersedia untuk transaksi & prediksi)
              </label>
            </Field>
          )}
        </form>
      </Modal>

      <CategoryManager
        open={catOpen}
        onClose={() => setCatOpen(false)}
        categories={categories}
        reload={async () => {
          await loadCategories()
          await loadProducts()
        }}
      />
    </div>
  )
}
