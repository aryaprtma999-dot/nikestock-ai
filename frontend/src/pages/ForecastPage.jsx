import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Activity,
  BrainCircuit,
  ChevronRight,
  FlaskConical,
  Gauge,
  Info,
  LineChart,
  Play,
  RefreshCw,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react'
import api, { errMsg } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'
import { Badge, Button, Card, CardHeader, EmptyState, LoadingBlock, Modal, Spinner, useToast } from '../components/ui.jsx'
import { ForecastChart } from '../components/charts.jsx'
import { fmtDate, fmtDateShort, fmtNum, fmtPct, MODEL_LABELS, STATUS_LABELS, URGENCY_STYLES } from '../utils/format.js'

const CANDIDATES = ['random_forest', 'hist_gradient_boosting', 'seasonal_naive']

function MetricTile({ label, value, sub, icon: Icon, tone = 'zinc' }) {
  const tones = {
    zinc: 'bg-zinc-100 text-zinc-600',
    orange: 'bg-orange-100 text-orange-600',
    green: 'bg-emerald-100 text-emerald-600',
    blue: 'bg-sky-100 text-sky-600',
    purple: 'bg-violet-100 text-violet-600',
  }
  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-3.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">{label}</p>
        {Icon && (
          <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${tones[tone]}`}>
            <Icon className="h-3.5 w-3.5" />
          </span>
        )}
      </div>
      <p className="mt-1.5 text-xl font-extrabold tracking-tight text-zinc-900">{value}</p>
      {sub && <p className="mt-0.5 text-[11px] text-zinc-500">{sub}</p>}
    </div>
  )
}

export default function ForecastPage() {
  const { isAdmin } = useAuth()
  const toast = useToast()
  const [activeModel, setActiveModel] = useState(null)
  const [modelRuns, setModelRuns] = useState([])
  const [predictions, setPredictions] = useState(null)
  const [loading, setLoading] = useState(true)
  const [training, setTraining] = useState(false)
  const [predicting, setPredicting] = useState(false)
  const [horizon, setHorizon] = useState(14)
  const [confirmTrain, setConfirmTrain] = useState(false)
  const [detail, setDetail] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)

  const loadModels = useCallback(async () => {
    try {
      const [runsRes, activeRes] = await Promise.all([api.get('/ml/models'), api.get('/ml/models/active').catch((e) => (e?.response?.status === 404 ? { data: null } : Promise.reject(e)))])
      setModelRuns(runsRes.data)
      setActiveModel(activeRes.data)
    } catch (err) {
      toast.error(errMsg(err))
    }
  }, [toast])

  const loadPredictions = useCallback(async () => {
    try {
      const res = await api.get('/ml/predictions')
      setPredictions(res.data)
      setHorizon(res.data.horizon_days)
    } catch (err) {
      if (err?.response?.status === 404) setPredictions(null)
      else toast.error(errMsg(err))
    }
  }, [toast])

  useEffect(() => {
    ;(async () => {
      setLoading(true)
      await Promise.all([loadModels(), loadPredictions()])
      setLoading(false)
    })()
  }, [loadModels, loadPredictions])

  const train = async () => {
    setTraining(true)
    try {
      const res = await api.post('/ml/train')
      const m = res.data.metrics || {}
      const sel = m.selected_metrics || {}
      toast.success(`Model ${MODEL_LABELS[res.data.model_name] || res.data.model_name} (${res.data.model_version}) aktif · MAE ${fmtNum(sel.mae, 2)}`)
      setConfirmTrain(false)
      setPredictions(null)
      await loadModels()
      try {
        await loadPredictions()
      } catch {
        /* belum ada prediksi untuk model baru */
      }
    } catch (err) {
      toast.error(errMsg(err))
    } finally {
      setTraining(false)
    }
  }

  const runPredict = async () => {
    setPredicting(true)
    try {
      const res = await api.post('/ml/predict', { horizon_days: Number(horizon) })
      toast.success(`Prediksi ${res.data.products_count} produk dibuat · ${res.data.recommendations_created} rekomendasi restock baru`)
      await loadPredictions()
    } catch (err) {
      toast.error(errMsg(err))
    } finally {
      setPredicting(false)
    }
  }

  const openDetail = async (productId) => {
    setDetail({ product_id: productId })
    setDetailLoading(true)
    try {
      const res = await api.get(`/ml/forecast/${productId}`)
      setDetail(res.data)
    } catch (err) {
      toast.error(errMsg(err))
      setDetail(null)
    } finally {
      setDetailLoading(false)
    }
  }

  const metrics = activeModel?.metrics || {}
  const selected = metrics.selected_metrics || {}
  const candidates = metrics.models || {}
  const predictionsStart = useMemo(() => (predictions?.items?.[0]?.daily?.length ? predictions.items[0].daily[0].date : null), [predictions])
  const predictionsEnd = useMemo(() => (predictions?.items?.[0]?.daily?.length ? predictions.items[0].daily[predictions.items[0].daily.length - 1].date : null), [predictions])
  const totalPredicted = useMemo(() => (predictions?.items || []).reduce((sum, i) => sum + i.total_predicted, 0), [predictions])

  if (loading) return <LoadingBlock label="Memuat status model AI..." />

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-zinc-900">Prediksi Permintaan AI</h2>
          <p className="mt-1 text-sm text-zinc-500">Model dilatih dari data penjualan historis di database — bukan angka yang ditulis manual.</p>
        </div>
        {isAdmin && activeModel && (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => setConfirmTrain(true)} disabled={training || predicting}>
              <RefreshCw className={`h-4 w-4 ${training ? 'animate-spin' : ''}`} /> Latih Ulang Model
            </Button>
            <div className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white p-1">
              {[7, 14, 30].map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => setHorizon(h)}
                  className={`rounded-md px-2.5 py-1 text-xs font-bold transition ${Number(horizon) === h ? 'bg-zinc-900 text-white' : 'text-zinc-500 hover:bg-zinc-100'}`}
                >
                  {h} hari
                </button>
              ))}
            </div>
            <Button size="sm" onClick={runPredict} loading={predicting} disabled={training}>
              {!predicting && <Play className="h-4 w-4" />} Jalankan Prediksi
            </Button>
          </div>
        )}
      </div>

      {/* Belum ada model */}
      {!activeModel ? (
        <Card>
          <div className="mx-auto max-w-2xl px-6 py-12 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-zinc-900 text-orange-400">
              <BrainCircuit className="h-7 w-7" />
            </div>
            <h3 className="text-xl font-extrabold text-zinc-900">Model AI belum dilatih</h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-500">
              Sistem akan membangun panel penjualan harian per produk, membuat fitur lag & rolling, melatih <b>Random Forest</b> dan <b>HistGradientBoosting</b>, lalu membandingkannya dengan baseline <b>seasonal naive</b>.
              Model dengan MAE uji terkecil disimpan sebagai model aktif beserta metriknya.
            </p>
            <div className="mx-auto mt-6 grid max-w-lg grid-cols-3 gap-2 text-left text-xs">
              {[
                { n: '1', t: 'Bangun fitur', d: 'Lag 1–28 hari, rolling mean/std, kalender, promo, kategori' },
                { n: '2', t: 'Latih & evaluasi', d: 'Split waktu 80/20, MAE, RMSE, MAPE, R²' },
                { n: '3', t: 'Prediksi 7/14/30 hari', d: 'Forecast rekursif + rekomendasi restock' },
              ].map((s) => (
                <div key={s.n} className="rounded-xl border border-zinc-200 bg-zinc-50 p-3">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-orange-500 text-[10px] font-extrabold text-white">{s.n}</span>
                  <p className="mt-2 font-bold text-zinc-800">{s.t}</p>
                  <p className="mt-0.5 leading-snug text-zinc-500">{s.d}</p>
                </div>
              ))}
            </div>
            <div className="mt-6">
              {isAdmin ? (
                <Button size="lg" loading={training} onClick={() => setConfirmTrain(true)}>
                  <Sparkles className="h-4 w-4" /> Latih Model Sekarang
                </Button>
              ) : (
                <p className="rounded-xl bg-amber-50 px-4 py-3 text-xs text-amber-800">
                  <b>Manager:</b> hanya Admin yang dapat melatih model. Hubungi Admin agar model segera dilatih dari data penjualan.
                </p>
              )}
            </div>
          </div>
        </Card>
      ) : (
        <>
          {/* Info model aktif */}
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 px-5 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-orange-600 text-white shadow-md shadow-orange-500/25">
                  <BrainCircuit className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-extrabold text-zinc-900">{MODEL_LABELS[activeModel.model_name] || activeModel.model_name}</h3>
                    <Badge color="green">Model Aktif</Badge>
                    <Badge color="dark">{activeModel.model_version}</Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    Dilatih {fmtDate(activeModel.trained_at, true)} oleh {activeModel.trained_by_name || 'sistem'} · {fmtNum(activeModel.training_rows)} baris data · rentang {fmtDate(activeModel.date_range_start)} – {fmtDate(activeModel.date_range_end)} · durasi {activeModel.duration_seconds ?? '—'} detik
                  </p>
                </div>
              </div>
            </div>
            <div className="grid gap-5 p-5 xl:grid-cols-5">
              <div className="grid grid-cols-2 gap-3 xl:col-span-2">
                <MetricTile label="MAE" value={fmtNum(selected.mae, 2)} sub="unit / hari (semakin kecil lebih baik)" icon={Target} tone="orange" />
                <MetricTile label="RMSE" value={fmtNum(selected.rmse, 2)} sub="unit / hari" icon={Activity} tone="blue" />
                <MetricTile label="MAPE" value={fmtPct(selected.mape)} sub="pada hari dengan penjualan > 0" icon={Gauge} tone="purple" />
                <MetricTile label="R²" value={selected.r2 === null || selected.r2 === undefined ? '—' : fmtNum(selected.r2, 3)} sub="variasi yang dijelaskan model" icon={TrendingUp} tone="green" />
              </div>
              <div className="xl:col-span-3">
                <div className="overflow-hidden rounded-xl border border-zinc-200">
                  <table className="w-full text-sm">
                    <thead className="bg-zinc-50 text-[11px] uppercase tracking-wider text-zinc-500">
                      <tr>
                        <th className="px-3 py-2.5 text-left font-semibold">Kandidat Model</th>
                        <th className="px-3 py-2.5 text-right font-semibold">MAE</th>
                        <th className="px-3 py-2.5 text-right font-semibold">RMSE</th>
                        <th className="px-3 py-2.5 text-right font-semibold">MAPE</th>
                        <th className="px-3 py-2.5 text-right font-semibold">R²</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {CANDIDATES.filter((c) => candidates[c]).map((name) => {
                        const m = candidates[name]
                        const isSelected = metrics.selected === name
                        return (
                          <tr key={name} className={isSelected ? 'bg-orange-50/70' : ''}>
                            <td className="px-3 py-2.5 font-medium text-zinc-800">
                              <span className="flex items-center gap-2">
                                {MODEL_LABELS[name] || name}
                                {isSelected && <Badge color="orange">Terpilih</Badge>}
                              </span>
                            </td>
                            <td className={`px-3 py-2.5 text-right ${isSelected ? 'font-extrabold text-zinc-900' : 'text-zinc-600'}`}>{fmtNum(m.mae, 2)}</td>
                            <td className="px-3 py-2.5 text-right text-zinc-600">{fmtNum(m.rmse, 2)}</td>
                            <td className="px-3 py-2.5 text-right text-zinc-600">{fmtPct(m.mape)}</td>
                            <td className="px-3 py-2.5 text-right text-zinc-600">{m.r2 === null || m.r2 === undefined ? '—' : fmtNum(m.r2, 3)}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
                <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-relaxed text-zinc-500">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  Evaluasi pada {fmtNum(metrics.test_rows)} baris uji (20% data terakhir berdasarkan waktu, setelah {fmtDate(metrics.cutoff_date)}). Model dipilih berdasarkan MAE uji terkecil; baseline seasonal naive = penjualan 7 hari sebelumnya.
                  {metrics.refit_on_all_data ? ' Setelah terpilih, model final dilatih ulang pada seluruh data agar pola permintaan terbaru ikut dipelajari.' : ''}
                </p>
              </div>
            </div>
          </Card>

          {/* Hasil prediksi */}
          {!predictions ? (
            <Card>
              <EmptyState
                icon={LineChart}
                title="Belum ada hasil prediksi untuk model aktif"
                description={
                  isAdmin
                    ? `Pilih horizon 7, 14, atau 30 hari di kanan atas, lalu klik "Jalankan Prediksi". Sistem akan memprediksi permintaan harian tiap produk dan membuat rekomendasi restock.`
                    : 'Admin belum menjalankan prediksi untuk model aktif ini. Hasil prediksi dan rekomendasi restock akan muncul setelahnya.'
                }
                action={isAdmin ? <Button onClick={runPredict} loading={predicting}><Play className="h-4 w-4" /> Jalankan Prediksi {horizon} Hari</Button> : null}
              />
            </Card>
          ) : (
            <Card>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 px-5 py-4">
                <div>
                  <h3 className="text-sm font-bold text-zinc-900">Hasil Prediksi {predictions.horizon_days} Hari ke Depan</h3>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    Periode {fmtDate(predictionsStart)} – {fmtDate(predictionsEnd)} · dibuat {fmtDate(predictions.generated_at, true)} · total prediksi {fmtNum(totalPredicted)} unit · {predictions.items.length} produk
                  </p>
                </div>
                <Badge color="dark">
                  <Sparkles className="h-3 w-3" /> {predictions.model_label} · {predictions.model_version}
                </Badge>
              </div>
              <div className="table-wrap">
                <table className="w-full min-w-[900px]">
                  <thead className="border-b border-zinc-100 bg-zinc-50/60">
                    <tr>
                      <th className="th">Produk</th>
                      <th className="th">Kategori</th>
                      <th className="th text-right">Stok Saat Ini</th>
                      <th className="th text-right">Total Prediksi {predictions.horizon_days} Hari</th>
                      <th className="th text-right">Rata-rata / Hari</th>
                      <th className="th">Rekomendasi Restock</th>
                      <th className="th text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {predictions.items.map((item) => (
                      <tr key={item.product_id} className="cursor-pointer hover:bg-orange-50/40" onClick={() => openDetail(item.product_id)}>
                        <td className="td">
                          <p className="font-semibold text-zinc-900">{item.nama}</p>
                          <p className="text-[11px] text-zinc-500">{item.sku}</p>
                        </td>
                        <td className="td">
                          <Badge color="zinc">{item.kategori}</Badge>
                        </td>
                        <td className="td text-right font-medium">{fmtNum(item.stok)}</td>
                        <td className="td text-right font-extrabold text-orange-600">{fmtNum(item.total_predicted)}</td>
                        <td className="td text-right">{fmtNum(item.avg_daily, 1)}</td>
                        <td className="td">
                          {item.recommendation_qty ? (
                            <span className="flex flex-wrap items-center gap-1.5">
                              <Badge color="orange">+{fmtNum(item.recommendation_qty)} unit</Badge>
                              <Badge color={item.recommendation_status === 'disetujui' ? 'blue' : 'amber'}>{STATUS_LABELS[item.recommendation_status] || item.recommendation_status}</Badge>
                            </span>
                          ) : (
                            <span className="text-xs font-medium text-emerald-600">Stok mencukupi — tidak perlu restock</span>
                          )}
                        </td>
                        <td className="td text-right">
                          <button type="button" className="inline-flex items-center gap-1 text-xs font-semibold text-orange-600 hover:text-orange-700">
                            Lihat grafik <ChevronRight className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {predictions.not_predicted?.length > 0 && (
                <div className="border-t border-zinc-100 bg-amber-50/60 px-5 py-3 text-xs text-amber-800">
                  <b>Tidak diprediksi (historis &lt; 60 hari):</b> {predictions.not_predicted.map((p) => `${p.sku} — ${p.nama}`).join(', ')}
                </div>
              )}
            </Card>
          )}
        </>
      )}

      {/* Riwayat pelatihan */}
      {modelRuns.length > 0 && (
        <Card>
          <CardHeader title="Riwayat Pelatihan Model" subtitle="Setiap pelatihan tersimpan lengkap dengan versi, data, dan metrik evaluasi" />
          <div className="table-wrap">
            <table className="w-full min-w-[900px]">
              <thead className="border-b border-zinc-100 bg-zinc-50/60">
                <tr>
                  <th className="th">Versi</th>
                  <th className="th">Model</th>
                  <th className="th">Status</th>
                  <th className="th text-right">Data Latih</th>
                  <th className="th text-right">MAE</th>
                  <th className="th text-right">RMSE</th>
                  <th className="th text-right">MAPE</th>
                  <th className="th text-right">R²</th>
                  <th className="th text-right">MAE Baseline</th>
                  <th className="th">Dilatih</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {modelRuns.map((run) => {
                  const sel = run.metrics?.selected_metrics || {}
                  const base = run.metrics?.models?.seasonal_naive || {}
                  const better = sel.mae !== undefined && base.mae !== undefined && sel.mae < base.mae
                  return (
                    <tr key={run.id} className={run.is_active ? 'bg-orange-50/40' : ''}>
                      <td className="td whitespace-nowrap font-mono text-xs font-semibold">{run.model_version}</td>
                      <td className="td">{MODEL_LABELS[run.model_name] || run.model_name}</td>
                      <td className="td">{run.is_active ? <Badge color="green">Aktif</Badge> : <Badge color="zinc">Arsip</Badge>}</td>
                      <td className="td text-right">{fmtNum(run.training_rows)}</td>
                      <td className="td text-right font-semibold">{fmtNum(sel.mae, 2)}</td>
                      <td className="td text-right">{fmtNum(sel.rmse, 2)}</td>
                      <td className="td text-right">{fmtPct(sel.mape)}</td>
                      <td className="td text-right">{sel.r2 === null || sel.r2 === undefined ? '—' : fmtNum(sel.r2, 3)}</td>
                      <td className="td text-right text-zinc-500">
                        {fmtNum(base.mae, 2)} {sel.mae !== undefined && base.mae !== undefined && (better ? <span className="ml-1 text-[10px] font-bold text-emerald-600">lebih baik</span> : <span className="ml-1 text-[10px] font-bold text-red-500">tidak lebih baik</span>)}
                      </td>
                      <td className="td whitespace-nowrap text-xs text-zinc-500">{fmtDate(run.trained_at, true)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Konfirmasi latih */}
      <Modal
        open={confirmTrain}
        onClose={() => !training && setConfirmTrain(false)}
        title={activeModel ? 'Latih Ulang Model AI' : 'Latih Model AI'}
        subtitle="Pelatihan menggunakan seluruh data penjualan terbaru di database"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmTrain(false)} disabled={training}>
              Batal
            </Button>
            <Button onClick={train} loading={training}>
              {!training && <FlaskConical className="h-4 w-4" />} {training ? 'Sedang melatih model...' : 'Mulai Pelatihan'}
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm leading-relaxed text-zinc-600">
          <p>Proses yang akan dijalankan:</p>
          <ol className="list-decimal space-y-1.5 pl-5 text-xs">
            <li>Membaca data penjualan per produk dan mengisi hari tanpa penjualan dengan 0.</li>
            <li>Membentuk fitur lag (1–28 hari), rolling mean/std, kalender, promo, harga, dan kategori.</li>
            <li>Split berbasis waktu 80% latih / 20% uji, lalu melatih Random Forest dan HistGradientBoosting.</li>
            <li>Mengevaluasi MAE, RMSE, MAPE, R² dan membandingkan dengan baseline seasonal naive.</li>
            <li>Menyimpan artefak model (.joblib) + metadata, mencatat di riwayat, dan mengaktifkan model terbaik.</li>
          </ol>
          {activeModel && (
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Model aktif saat ini <b>{activeModel.model_version}</b> akan digantikan. Hasil prediksi lama untuk model tersebut tidak berlaku lagi sampai prediksi dijalankan ulang.
            </p>
          )}
          {training && (
            <div className="flex items-center gap-2 rounded-xl bg-orange-50 px-3 py-2.5 text-xs font-medium text-orange-700">
              <Spinner className="h-4 w-4" /> Melatih kandidat model dan mengevaluasi... biasanya 3–8 detik.
            </div>
          )}
        </div>
      </Modal>

      {/* Detail prediksi produk */}
      <Modal
        open={!!detail}
        onClose={() => setDetail(null)}
        title={detail?.nama ? `Prediksi: ${detail.nama}` : 'Memuat detail prediksi...'}
        subtitle={detail?.sku ? `${detail.sku} · ${detail.kategori} · model ${detail.model_version}` : ''}
        size="xl"
        footer={<Button variant="secondary" onClick={() => setDetail(null)}>Tutup</Button>}
      >
        {detailLoading || !detail?.forecast ? (
          <LoadingBlock label="Menghitung detail prediksi..." />
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <MetricTile label="Stok Saat Ini" value={`${fmtNum(detail.stok)} unit`} sub={`Stok minimum ${detail.stok_minimum}`} icon={Info} />
              <MetricTile label={`Total Prediksi ${detail.horizon_days} Hari`} value={fmtNum(detail.forecast.reduce((a, b) => a + b.qty, 0))} sub={`${fmtDateShort(detail.forecast[0].date)} – ${fmtDateShort(detail.forecast[detail.forecast.length - 1].date)}`} icon={TrendingUp} tone="orange" />
              <MetricTile label="Rata-rata Harian" value={fmtNum(detail.forecast.reduce((a, b) => a + b.qty, 0) / detail.forecast.length, 1)} sub="unit / hari" icon={Activity} tone="blue" />
              <MetricTile label="Lead Time" value={`${detail.lead_time_days} hari`} sub="estimasi barang tiba" icon={Target} tone="purple" />
            </div>
            <div className="rounded-xl border border-zinc-200 p-3">
              <ForecastChart history={detail.history} forecast={detail.forecast} />
              <p className="mt-1 text-center text-[11px] text-zinc-400">Garis abu-abu: penjualan aktual 90 hari terakhir · Garis oranye: prediksi model AI untuk {detail.horizon_days} hari ke depan</p>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="overflow-hidden rounded-xl border border-zinc-200">
                <p className="border-b border-zinc-100 bg-zinc-50 px-3 py-2 text-xs font-bold text-zinc-700">Rincian Prediksi Harian</p>
                <div className="max-h-56 overflow-y-auto">
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-white text-zinc-500">
                      <tr>
                        <th className="px-3 py-2 text-left font-semibold">Tanggal</th>
                        <th className="px-3 py-2 text-right font-semibold">Prediksi (unit)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-50">
                      {detail.forecast.map((f) => (
                        <tr key={f.date}>
                          <td className="px-3 py-1.5 text-zinc-600">{fmtDate(f.date)}</td>
                          <td className="px-3 py-1.5 text-right font-semibold text-zinc-900">{fmtNum(f.qty)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <div className="rounded-xl border border-zinc-200 p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-zinc-500">Rekomendasi Restock dari Model</p>
                {detail.recommendation ? (
                  <div className="mt-3 space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge className={URGENCY_STYLES[detail.recommendation.urgensi]}>{detail.recommendation.urgensi.toUpperCase()}</Badge>
                      <Badge color="orange">Restock {fmtNum(detail.recommendation.rekomendasi_qty)} unit</Badge>
                      <Badge color="zinc">{STATUS_LABELS[detail.recommendation.status]}</Badge>
                    </div>
                    <p className="text-xs leading-relaxed text-zinc-600">{detail.recommendation.alasan}</p>
                    <p className="text-xs text-zinc-500">
                      Estimasi biaya: <b className="text-zinc-900">{new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(detail.recommendation.estimasi_biaya)}</b>
                    </p>
                  </div>
                ) : (
                  <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2.5 text-xs text-emerald-700">Stok saat ini diperkirakan cukup untuk memenuhi prediksi permintaan periode ini — belum perlu restock.</p>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
