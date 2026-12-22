import { useCallback, useEffect, useMemo, useState } from 'react'
import { Calculator, CheckCircle2, ClipboardCheck, PackageCheck, RefreshCw, RotateCcw, Sparkles, ThumbsDown, ThumbsUp, Wallet, XCircle } from 'lucide-react'
import api, { errMsg } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'
import { Badge, Button, Card, EmptyState, Field, LoadingBlock, Modal, StatCard, useToast } from '../components/ui.jsx'
import { fmtDate, fmtNum, fmtRupiah, STATUS_LABELS, URGENCY_STYLES } from '../utils/format.js'

const STATUS_BADGE = { menunggu: 'amber', disetujui: 'blue', ditolak: 'red', diterima: 'green', kedaluwarsa: 'zinc' }

export default function RecommendationsPage() {
  const { isAdmin, isManager } = useAuth()
  const toast = useToast()
  const [list, setList] = useState([])
  const [activeList, setActiveList] = useState([])
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState('active')
  const [urgencyFilter, setUrgencyFilter] = useState('')
  const [generating, setGenerating] = useState(false)
  const [detail, setDetail] = useState(null)
  const [action, setAction] = useState(null) // { type, rec }
  const [note, setNote] = useState('')
  const [processing, setProcessing] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const params = {}
      if (statusFilter === 'active') params.active_only = true
      else {
        params.active_only = false
        if (statusFilter !== 'all') params.status = statusFilter
      }
      if (urgencyFilter) params.urgensi = urgencyFilter
      const [listRes, activeRes] = await Promise.all([api.get('/recommendations', { params }), api.get('/recommendations', { params: { active_only: true } })])
      setList(listRes.data)
      setActiveList(activeRes.data)
    } catch (err) {
      toast.error(errMsg(err))
    } finally {
      setLoading(false)
    }
  }, [statusFilter, urgencyFilter, toast])

  useEffect(() => {
    load()
  }, [load])

  const summary = useMemo(() => {
    const pending = activeList.filter((r) => r.status === 'menunggu')
    const approved = activeList.filter((r) => r.status === 'disetujui')
    return {
      pendingCount: pending.length,
      pendingCost: pending.reduce((sum, r) => sum + Number(r.estimasi_biaya), 0),
      pendingUnits: pending.reduce((sum, r) => sum + Number(r.rekomendasi_qty), 0),
      critical: activeList.filter((r) => r.urgensi === 'kritis').length,
      approvedCount: approved.length,
      approvedUnits: approved.reduce((sum, r) => sum + Number(r.rekomendasi_qty), 0),
    }
  }, [activeList])

  const regenerate = async () => {
    setGenerating(true)
    try {
      const res = await api.post('/recommendations/generate')
      toast.success(`Rekomendasi dibuat ulang dari model ${res.data.model_version}: ${res.data.created} rekomendasi aktif, ${res.data.expired} lama kedaluwarsa`)
      await load()
    } catch (err) {
      toast.error(errMsg(err))
    } finally {
      setGenerating(false)
    }
  }

  const openAction = (type, rec) => {
    setNote('')
    setAction({ type, rec })
  }

  const executeAction = async () => {
    if (!action) return
    setProcessing(true)
    try {
      const { type, rec } = action
      if (type === 'approve') {
        await api.post(`/recommendations/${rec.id}/approve`)
        toast.success(`Restock ${rec.product_sku} sebanyak ${rec.rekomendasi_qty} unit disetujui. Admin dapat menerima barang.`)
      } else if (type === 'reject') {
        await api.post(`/recommendations/${rec.id}/reject`, { catatan: note.trim() || null })
        toast.info('Rekomendasi ditolak')
      } else if (type === 'receive') {
        await api.post(`/recommendations/${rec.id}/receive`)
        toast.success(`Barang diterima: stok ${rec.product_sku} bertambah ${rec.rekomendasi_qty} unit dan tercatat di ledger`)
      }
      setAction(null)
      await load()
    } catch (err) {
      toast.error(errMsg(err))
    } finally {
      setProcessing(false)
    }
  }

  const actionMeta = {
    approve: { title: 'Setujui Rekomendasi Restock', button: 'Setujui', variant: 'success', icon: ThumbsUp },
    reject: { title: 'Tolak Rekomendasi Restock', button: 'Tolak Rekomendasi', variant: 'danger', icon: ThumbsDown },
    receive: { title: 'Terima Barang Restock', button: 'Terima Barang & Tambah Stok', variant: 'primary', icon: PackageCheck },
  }[action?.type || 'approve']

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-zinc-900">Rekomendasi Restock</h2>
          <p className="mt-1 text-sm text-zinc-500">Dihitung dari prediksi model aktif: safety stock, reorder point, dan kuantitas restock yang disarankan.</p>
        </div>
        {isAdmin && (
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" loading={generating} onClick={regenerate} disabled={loading}>
              {!generating && <RotateCcw className="h-4 w-4" />} Buat Ulang dari Prediksi
            </Button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Menunggu Keputusan" value={fmtNum(summary.pendingCount)} sub={`${fmtNum(summary.pendingUnits)} unit diusulkan`} icon={ClipboardCheck} tone={summary.pendingCount ? 'orange' : 'zinc'} />
        <StatCard label="Estimasi Biaya Restock" value={fmtRupiah(summary.pendingCost, true)} sub="untuk rekomendasi menunggu" icon={Wallet} tone="blue" />
        <StatCard label="Urgensi Kritis" value={fmtNum(summary.critical)} sub="stok tersedia ≤ safety stock" icon={XCircle} tone={summary.critical ? 'red' : 'green'} />
        <StatCard label="Disetujui, Belum Diterima" value={`${fmtNum(summary.approvedCount)} rekomendasi`} sub={`${fmtNum(summary.approvedUnits)} unit on order`} icon={PackageCheck} tone={summary.approvedCount ? 'purple' : 'zinc'} />
      </div>

      {isManager && summary.pendingCount > 0 && (
        <div className="flex items-start gap-3 rounded-2xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm text-orange-800">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            Ada <b>{summary.pendingCount} rekomendasi menunggu</b> persetujuan Anda. Setelah disetujui, Admin akan mencatat penerimaan barang dan stok bertambah otomatis.
          </p>
        </div>
      )}

      <Card>
        <div className="flex flex-wrap items-end gap-3 border-b border-zinc-100 p-4">
          <Field label="Status" className="w-auto">
            <select className="input min-w-[190px]" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="active">Aktif (menunggu & disetujui)</option>
              <option value="all">Semua Riwayat</option>
              <option value="menunggu">Menunggu</option>
              <option value="disetujui">Disetujui</option>
              <option value="diterima">Diterima</option>
              <option value="ditolak">Ditolak</option>
              <option value="kedaluwarsa">Kedaluwarsa</option>
            </select>
          </Field>
          <Field label="Urgensi" className="w-auto">
            <select className="input min-w-[140px]" value={urgencyFilter} onChange={(e) => setUrgencyFilter(e.target.value)}>
              <option value="">Semua Urgensi</option>
              <option value="kritis">Kritis</option>
              <option value="tinggi">Tinggi</option>
              <option value="sedang">Sedang</option>
              <option value="rendah">Rendah</option>
            </select>
          </Field>
          <div className="ml-auto">
            <Button variant="ghost" size="sm" onClick={load} disabled={loading}>
              <RefreshCw className="h-3.5 w-3.5" /> Segarkan
            </Button>
          </div>
        </div>

        {loading ? (
          <LoadingBlock />
        ) : list.length === 0 ? (
          <EmptyState
            icon={ClipboardCheck}
            title="Belum ada rekomendasi restock"
            description={
              isAdmin
                ? 'Pastikan model sudah dilatih dan prediksi sudah dijalankan di menu Prediksi AI, lalu klik "Buat Ulang dari Prediksi".'
                : 'Rekomendasi muncul setelah Admin melatih model, menjalankan prediksi, dan stok tidak mencukupi permintaan yang diprediksi.'
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="w-full min-w-[960px] [&_td]:px-3 [&_th]:px-3">
              <thead className="border-b border-zinc-100 bg-zinc-50/60">
                <tr>
                  <th className="th">Produk</th>
                  <th className="th">Urgensi</th>
                  <th className="th text-right">Prediksi Periode</th>
                  <th className="th text-right">Stok / On Order</th>
                  <th className="th text-right">Rekomendasi</th>
                  <th className="th text-right">Estimasi Biaya</th>
                  <th className="th">Status</th>
                  <th className="th text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {list.map((r) => (
                  <tr key={r.id} className="hover:bg-zinc-50/60">
                    <td className="td min-w-[210px]">
                      <p className="font-semibold text-zinc-900">{r.product_name}</p>
                      <p className="text-[11px] leading-relaxed text-zinc-500">
                        {r.product_sku} · {r.kategori}
                        <br />
                        {r.periode_hari} hari · SS {fmtNum(r.safety_stock, 1)} · ROP {fmtNum(r.reorder_point, 1)}
                      </p>
                    </td>
                    <td className="td">
                      <Badge className={URGENCY_STYLES[r.urgensi]}>{r.urgensi.toUpperCase()}</Badge>
                    </td>
                    <td className="td whitespace-nowrap text-right font-medium">{fmtNum(r.prediksi_permintaan)} unit</td>
                    <td className="td whitespace-nowrap text-right">
                      <span className="font-semibold text-zinc-900">{fmtNum(r.stok_saat_ini)}</span>
                      <span className="text-zinc-400"> / {fmtNum(r.stok_on_order)}</span>
                    </td>
                    <td className="td whitespace-nowrap text-right">
                      <span className="text-base font-extrabold text-orange-600">+{fmtNum(r.rekomendasi_qty)}</span>
                      <span className="ml-1 text-[11px] text-zinc-400">unit</span>
                    </td>
                    <td className="td whitespace-nowrap text-right font-medium">{fmtRupiah(r.estimasi_biaya)}</td>
                    <td className="td">
                      <Badge color={STATUS_BADGE[r.status] || 'zinc'}>{STATUS_LABELS[r.status] || r.status}</Badge>
                      {r.diputuskan_oleh_name && <p className="mt-1 whitespace-nowrap text-[10px] text-zinc-400">oleh {r.diputuskan_oleh_name}</p>}
                    </td>
                    <td className="td">
                      <div className="flex items-center justify-end gap-1">
                        <button type="button" onClick={() => setDetail(r)} className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800" title="Lihat perhitungan">
                          <Calculator className="h-4 w-4" />
                        </button>
                        {isManager && r.status === 'menunggu' && (
                          <>
                            <Button size="sm" variant="success" className="px-2" onClick={() => openAction('approve', r)}>
                              <CheckCircle2 className="h-3.5 w-3.5" /> Setujui
                            </Button>
                            <Button size="sm" variant="secondary" className="px-2" onClick={() => openAction('reject', r)}>
                              Tolak
                            </Button>
                          </>
                        )}
                        {isAdmin && r.status === 'disetujui' && (
                          <Button size="sm" className="whitespace-nowrap px-2" onClick={() => openAction('receive', r)}>
                            <PackageCheck className="h-3.5 w-3.5" /> Terima Barang
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!isAdmin && !isManager && null}
      </Card>

      {/* Modal detail perhitungan */}
      <Modal open={!!detail} onClose={() => setDetail(null)} title={detail ? `Perhitungan Restock — ${detail.product_name}` : ''} subtitle={detail ? `${detail.product_sku} · model ${detail.model_version || '—'}` : ''} size="lg" footer={<Button variant="secondary" onClick={() => setDetail(null)}>Tutup</Button>}>
        {detail && (
          <div className="space-y-4">
            <p className="rounded-xl bg-zinc-50 px-4 py-3 text-xs leading-relaxed text-zinc-700">{detail.alasan}</p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { l: `Prediksi ${detail.periode_hari} hari`, v: `${fmtNum(detail.prediksi_permintaan)} unit`, s: `lead time: ${fmtNum(detail.prediksi_lead_time)} unit` },
                { l: 'Safety Stock', v: `${fmtNum(detail.safety_stock, 1)} unit`, s: 'z = 1,65 · service level 95%' },
                { l: 'Reorder Point', v: `${fmtNum(detail.reorder_point, 1)} unit`, s: 'prediksi lead time + safety stock' },
                { l: 'Kebutuhan Restock', v: `${fmtNum(detail.rekomendasi_qty)} unit`, s: fmtRupiah(detail.estimasi_biaya) },
              ].map((x) => (
                <div key={x.l} className="rounded-xl border border-zinc-200 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">{x.l}</p>
                  <p className="mt-1 text-lg font-extrabold text-zinc-900">{x.v}</p>
                  <p className="text-[11px] text-zinc-500">{x.s}</p>
                </div>
              ))}
            </div>
            <div className="rounded-xl border border-zinc-200 p-3 text-xs leading-relaxed text-zinc-600">
              <p className="mb-1 font-bold text-zinc-800">Rumus yang digunakan</p>
              <p>• Safety stock = z × σ × √lead time, dengan σ = standar deviasi penjualan harian 90 hari terakhir.</p>
              <p>• Reorder point (ROP) = prediksi permintaan selama lead time + safety stock.</p>
              <p>• Kuantitas restock = max(0, ⌈prediksi permintaan {detail.periode_hari} hari + safety stock − (stok + on order)⌉).</p>
              <p>• Urgensi: kritis bila stok tersedia ≤ safety stock; tinggi bila &lt; ROP; sedang bila masih di atas ROP.</p>
            </div>
            {detail.catatan && (
              <p className="rounded-xl bg-amber-50 px-4 py-3 text-xs text-amber-800">
                <b>Catatan:</b> {detail.catatan}
              </p>
            )}
            <p className="text-[11px] text-zinc-400">
              Dibuat {fmtDate(detail.dibuat_pada, true)}
              {detail.diputuskan_pada ? ` · diputuskan ${fmtDate(detail.diputuskan_pada, true)} oleh ${detail.diputuskan_oleh_name || '—'}` : ''}
            </p>
          </div>
        )}
      </Modal>

      {/* Modal aksi approve/reject/receive */}
      <Modal open={!!action} onClose={() => !processing && setAction(null)} title={actionMeta.title} subtitle={action ? `${action.rec.product_name} (${action.rec.product_sku})` : ''} footer={<><Button variant="secondary" onClick={() => setAction(null)} disabled={processing}>Batal</Button><Button variant={actionMeta.variant} onClick={executeAction} loading={processing}>{!processing && <actionMeta.icon className="h-4 w-4" />} {actionMeta.button}</Button></>}>
        {action && (
          <div className="space-y-3 text-sm text-zinc-600">
            {action.type === 'approve' && (
              <p>
                Setujui restock <b className="text-zinc-900">{action.rec.rekomendasi_qty} unit</b> untuk <b className="text-zinc-900">{action.rec.product_name}</b> dengan estimasi biaya <b className="text-zinc-900">{fmtRupiah(action.rec.estimasi_biaya)}</b>? Setelah disetujui, Admin dapat mencatat penerimaan barang.
              </p>
            )}
            {action.type === 'reject' && (
              <>
                <p>
                  Tolak rekomendasi restock <b className="text-zinc-900">{action.rec.rekomendasi_qty} unit</b> untuk <b className="text-zinc-900">{action.rec.product_name}</b>? Produk ini tidak akan diusulkan lagi sampai prediksi berikutnya dibuat.
                </p>
                <Field label="Alasan penolakan (opsional)">
                  <textarea className="input min-h-[84px]" maxLength={255} value={note} onChange={(e) => setNote(e.target.value)} placeholder="mis. Sudah ada pesanan pembelian terpisah" />
                </Field>
              </>
            )}
            {action.type === 'receive' && (
              <p>
                Konfirmasi barang untuk <b className="text-zinc-900">{action.rec.product_name}</b> sebanyak <b className="text-zinc-900">{action.rec.rekomendasi_qty} unit</b> telah diterima? Stok akan bertambah otomatis dan mutasi <b>masuk</b> tercatat di ledger dengan referensi restock #{action.rec.id}.
              </p>
            )}
          </div>
        )}
      </Modal>
    </div>
  )
}
