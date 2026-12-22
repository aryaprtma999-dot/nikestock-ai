export function fmtRupiah(value, compact = false) {
  const num = Number(value) || 0
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
    notation: compact ? 'compact' : 'standard',
  }).format(num)
}

export function fmtNum(value, digits = 0) {
  const num = Number(value)
  if (Number.isNaN(num)) return '—'
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: digits, minimumFractionDigits: 0 }).format(num)
}

export function fmtPct(value, digits = 1) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—'
  return `${Number(value).toFixed(digits)}%`
}

export function fmtDate(value, withTime = false) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  })
}

export function fmtDateShort(value) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' })
}

export function todayISO() {
  const d = new Date()
  const tzOffset = d.getTimezoneOffset() * 60000
  return new Date(d.getTime() - tzOffset).toISOString().slice(0, 10)
}

export function daysAgoISO(days) {
  const d = new Date()
  d.setDate(d.getDate() - days)
  const tzOffset = d.getTimezoneOffset() * 60000
  return new Date(d.getTime() - tzOffset).toISOString().slice(0, 10)
}

export const MODEL_LABELS = {
  random_forest: 'Random Forest',
  hist_gradient_boosting: 'HistGradientBoosting',
  seasonal_naive: 'Seasonal Naive (baseline)',
}

export const URGENCY_STYLES = {
  kritis: 'bg-red-100 text-red-700 ring-red-200',
  tinggi: 'bg-orange-100 text-orange-700 ring-orange-200',
  sedang: 'bg-amber-100 text-amber-700 ring-amber-200',
  rendah: 'bg-zinc-100 text-zinc-600 ring-zinc-200',
}

export const STATUS_LABELS = {
  menunggu: 'Menunggu',
  disetujui: 'Disetujui',
  ditolak: 'Ditolak',
  diterima: 'Diterima',
  kedaluwarsa: 'Kedaluwarsa',
}

export const MOVEMENT_LABELS = {
  masuk: 'Masuk',
  keluar: 'Keluar',
  penjualan: 'Penjualan',
  penyesuaian: 'Penyesuaian',
}
