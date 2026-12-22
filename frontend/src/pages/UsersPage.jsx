import { useCallback, useEffect, useState } from 'react'
import { Pencil, Plus, ShieldCheck, UserCog, Users } from 'lucide-react'
import api, { errMsg } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'
import { Badge, Button, Card, EmptyState, Field, LoadingBlock, Modal, useToast } from '../components/ui.jsx'
import { fmtDate } from '../utils/format.js'

const emptyForm = { nama: '', email: '', password: '', role: 'admin', is_active: true }

export default function UsersPage() {
  const { user: current } = useAuth()
  const toast = useToast()
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await api.get('/users')
      setUsers(res.data)
    } catch (err) {
      toast.error(errMsg(err))
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    load()
  }, [load])

  const openCreate = () => {
    setEditing(null)
    setForm(emptyForm)
    setModalOpen(true)
  }

  const openEdit = (u) => {
    setEditing(u)
    setForm({ nama: u.nama, email: u.email, password: '', role: u.role, is_active: u.is_active })
    setModalOpen(true)
  }

  const submit = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      if (editing) {
        const payload = { nama: form.nama.trim(), role: form.role, is_active: form.is_active }
        if (form.password) payload.password = form.password
        await api.patch(`/users/${editing.id}`, payload)
        toast.success('Pengguna diperbarui')
      } else {
        await api.post('/users', { nama: form.nama.trim(), email: form.email.trim(), password: form.password, role: form.role })
        toast.success('Pengguna ditambahkan')
      }
      setModalOpen(false)
      await load()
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
          <h2 className="text-2xl font-extrabold tracking-tight text-zinc-900">Manajemen Pengguna</h2>
          <p className="mt-1 text-sm text-zinc-500">Kelola akun Admin (operasional) dan Manager (pengambil keputusan restock).</p>
        </div>
        <Button size="sm" onClick={openCreate}>
          <Plus className="h-4 w-4" /> Tambah Pengguna
        </Button>
      </div>

      <Card>
        {loading ? (
          <LoadingBlock />
        ) : users.length === 0 ? (
          <EmptyState icon={Users} title="Belum ada pengguna" />
        ) : (
          <div className="table-wrap">
            <table className="w-full min-w-[760px]">
              <thead className="border-b border-zinc-100 bg-zinc-50/60">
                <tr>
                  <th className="th">Nama</th>
                  <th className="th">Email</th>
                  <th className="th">Role</th>
                  <th className="th">Status</th>
                  <th className="th">Dibuat</th>
                  <th className="th text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-zinc-50/60">
                    <td className="td font-semibold text-zinc-900">
                      {u.nama}
                      {u.id === current?.id && <Badge color="zinc" className="ml-2">Anda</Badge>}
                    </td>
                    <td className="td text-zinc-600">{u.email}</td>
                    <td className="td">
                      <Badge color={u.role === 'admin' ? 'orange' : 'blue'}>
                        {u.role === 'admin' ? <ShieldCheck className="h-3 w-3" /> : <UserCog className="h-3 w-3" />}
                        {u.role === 'admin' ? 'Admin' : 'Manager'}
                      </Badge>
                    </td>
                    <td className="td">{u.is_active ? <Badge color="green">Aktif</Badge> : <Badge color="red">Nonaktif</Badge>}</td>
                    <td className="td whitespace-nowrap text-xs text-zinc-500">{fmtDate(u.created_at)}</td>
                    <td className="td text-right">
                      <button type="button" onClick={() => openEdit(u)} className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800" title="Ubah pengguna">
                        <Pencil className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Ubah Pengguna' : 'Tambah Pengguna'}
        subtitle={editing ? 'Email tidak dapat diubah' : 'Password minimal 6 karakter'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="user-form" loading={saving}>
              {editing ? 'Simpan Perubahan' : 'Tambah Pengguna'}
            </Button>
          </>
        }
      >
        <form id="user-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <Field label="Nama Lengkap" className="sm:col-span-2">
            <input className="input" required minLength={2} value={form.nama} onChange={(e) => setForm((f) => ({ ...f, nama: e.target.value }))} placeholder="Nama pengguna" />
          </Field>
          <Field label="Email" className="sm:col-span-2">
            <input type="email" className="input" required disabled={!!editing} value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} placeholder="nama@nikestock.id" />
          </Field>
          <Field label={editing ? 'Password Baru (kosongkan jika tetap)' : 'Password'}>
            <input type="password" className="input" required={!editing} minLength={6} autoComplete="new-password" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} placeholder="Minimal 6 karakter" />
          </Field>
          <Field label="Role">
            <select className="input" value={form.role} onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))} disabled={editing?.id === current?.id}>
              <option value="admin">Admin — operasional & model AI</option>
              <option value="manager">Manager — persetujuan restock</option>
            </select>
          </Field>
          {editing && (
            <div className="sm:col-span-2">
              <label className="flex items-center gap-2 text-sm text-zinc-700">
                <input type="checkbox" className="h-4 w-4 rounded border-zinc-300 text-orange-500 focus:ring-orange-500" checked={form.is_active} disabled={editing.id === current?.id} onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))} />
                Akun aktif (dapat login)
              </label>
            </div>
          )}
        </form>
      </Modal>
    </div>
  )
}
