import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, Info, Loader2, X } from 'lucide-react'

export function cls(...classes) {
  return classes.filter(Boolean).join(' ')
}

/* ------------------------------ Button ------------------------------ */
const BUTTON_VARIANTS = {
  primary: 'bg-orange-500 text-white hover:bg-orange-600 shadow-sm shadow-orange-500/20',
  dark: 'bg-zinc-900 text-white hover:bg-zinc-800',
  secondary: 'bg-white text-zinc-800 border border-zinc-300 hover:bg-zinc-50',
  ghost: 'bg-transparent text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900',
  danger: 'bg-red-600 text-white hover:bg-red-700',
  success: 'bg-emerald-600 text-white hover:bg-emerald-700',
  soft: 'bg-orange-50 text-orange-700 hover:bg-orange-100 border border-orange-200',
}

const BUTTON_SIZES = {
  sm: 'px-2.5 py-1.5 text-xs',
  md: 'px-3.5 py-2 text-sm',
  lg: 'px-5 py-2.5 text-sm',
}

export function Button({ variant = 'primary', size = 'md', loading = false, className = '', children, disabled, type = 'button', ...props }) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cls(
        'inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition focus:outline-none focus:ring-2 focus:ring-orange-500/30 disabled:cursor-not-allowed disabled:opacity-50',
        BUTTON_VARIANTS[variant],
        BUTTON_SIZES[size],
        className,
      )}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  )
}

/* ------------------------------ Card ------------------------------ */
export function Card({ className = '', children, ...props }) {
  return (
    <div className={cls('card', className)} {...props}>
      {children}
    </div>
  )
}

export function CardHeader({ title, subtitle, actions, className = '' }) {
  return (
    <div className={cls('flex flex-wrap items-start justify-between gap-3 border-b border-zinc-100 px-5 py-4', className)}>
      <div>
        <h3 className="text-sm font-bold text-zinc-900">{title}</h3>
        {subtitle && <p className="mt-0.5 text-xs text-zinc-500">{subtitle}</p>}
      </div>
      {actions}
    </div>
  )
}

/* ------------------------------ Badge ------------------------------ */
const BADGE_COLORS = {
  zinc: 'bg-zinc-100 text-zinc-700 ring-zinc-200',
  orange: 'bg-orange-100 text-orange-700 ring-orange-200',
  green: 'bg-emerald-100 text-emerald-700 ring-emerald-200',
  red: 'bg-red-100 text-red-700 ring-red-200',
  amber: 'bg-amber-100 text-amber-700 ring-amber-200',
  blue: 'bg-sky-100 text-sky-700 ring-sky-200',
  purple: 'bg-violet-100 text-violet-700 ring-violet-200',
  dark: 'bg-zinc-900 text-white ring-zinc-900',
}

export function Badge({ color = 'zinc', className = '', children }) {
  return (
    <span
      className={cls(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset',
        BADGE_COLORS[color] || BADGE_COLORS.zinc,
        className,
      )}
    >
      {children}
    </span>
  )
}

/* ------------------------------ Modal ------------------------------ */
export function Modal({ open, onClose, title, subtitle, children, footer, size = 'md' }) {
  useEffect(() => {
    if (!open) return undefined
    const handler = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [open, onClose])

  if (!open) return null
  const widths = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' }
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-zinc-950/50 p-4 backdrop-blur-sm">
      <div className="flex min-h-full items-start justify-center">
        <div className={cls('my-6 w-full rounded-2xl bg-white shadow-2xl', widths[size] || widths.md)}>
        <div className="flex items-start justify-between gap-4 border-b border-zinc-100 px-5 py-4">
          <div>
            <h3 className="text-base font-bold text-zinc-900">{title}</h3>
            {subtitle && <p className="mt-0.5 text-xs text-zinc-500">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-zinc-100 px-5 py-3">{footer}</div>}
        </div>
      </div>
    </div>
  )
}

/* ------------------------------ Spinner ------------------------------ */
export function Spinner({ className = 'h-5 w-5' }) {
  return <Loader2 className={cls('animate-spin text-orange-500', className)} />
}

export function LoadingBlock({ label = 'Memuat data...' }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-16 text-sm text-zinc-500">
      <Spinner className="h-6 w-6" />
      {label}
    </div>
  )
}

/* ------------------------------ EmptyState ------------------------------ */
export function EmptyState({ icon: Icon = Info, title, description, action, className = '' }) {
  return (
    <div className={cls('flex flex-col items-center justify-center px-6 py-12 text-center', className)}>
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-400">
        <Icon className="h-6 w-6" />
      </div>
      <h4 className="text-sm font-bold text-zinc-800">{title}</h4>
      {description && <p className="mt-1 max-w-md text-xs leading-relaxed text-zinc-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

/* ------------------------------ Pagination ------------------------------ */
export function Pagination({ page, pages, total, size, onChange }) {
  if (!total) return null
  const from = (page - 1) * size + 1
  const to = Math.min(page * size, total)
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 px-4 py-3 text-xs text-zinc-500">
      <span>
        Menampilkan <b className="text-zinc-800">{from}</b>–<b className="text-zinc-800">{to}</b> dari <b className="text-zinc-800">{total}</b> data
      </span>
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
          className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2 py-1.5 font-semibold text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-40"
        >
          <ChevronLeft className="h-3.5 w-3.5" /> Sebelumnya
        </button>
        <span className="px-2 font-semibold text-zinc-700">
          {page} / {pages}
        </span>
        <button
          type="button"
          disabled={page >= pages}
          onClick={() => onChange(page + 1)}
          className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2 py-1.5 font-semibold text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-40"
        >
          Berikutnya <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  )
}

/* ------------------------------ StatCard ------------------------------ */
const STAT_TONES = {
  zinc: 'bg-zinc-100 text-zinc-700',
  orange: 'bg-orange-100 text-orange-600',
  green: 'bg-emerald-100 text-emerald-600',
  red: 'bg-red-100 text-red-600',
  blue: 'bg-sky-100 text-sky-600',
  purple: 'bg-violet-100 text-violet-600',
}

export function StatCard({ label, value, sub, icon: Icon, tone = 'zinc' }) {
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">{label}</p>
          <p className="mt-1.5 truncate text-2xl font-extrabold tracking-tight text-zinc-900">{value}</p>
          {sub && <p className="mt-1 text-xs text-zinc-500">{sub}</p>}
        </div>
        {Icon && (
          <div className={cls('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', STAT_TONES[tone])}>
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>
    </Card>
  )
}

/* ------------------------------ Field helpers ------------------------------ */
export function Field({ label, hint, children, className = '' }) {
  return (
    <div className={className}>
      <label className="label">{label}</label>
      {children}
      {hint && <p className="mt-1 text-[11px] text-zinc-400">{hint}</p>}
    </div>
  )
}

/* ------------------------------ Toast ------------------------------ */
const ToastContext = createContext(null)

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const push = useCallback(
    (type, message) => {
      const id = Math.random().toString(36).slice(2)
      setToasts((prev) => [...prev, { id, type, message }])
      setTimeout(() => dismiss(id), 4500)
    },
    [dismiss],
  )

  const toast = useMemo(
    () => ({
      success: (message) => push('success', message),
      error: (message) => push('error', message),
      info: (message) => push('info', message),
    }),
    [push],
  )

  const styles = {
    success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    error: 'border-red-200 bg-red-50 text-red-800',
    info: 'border-sky-200 bg-sky-50 text-sky-800',
  }
  const icons = { success: CheckCircle2, error: AlertCircle, info: Info }

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[min(92vw,360px)] flex-col gap-2">
        {toasts.map((t) => {
          const Icon = icons[t.type] || Info
          return (
            <div
              key={t.id}
              className={cls('pointer-events-auto flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium shadow-lg', styles[t.type])}
            >
              <Icon className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="flex-1 leading-snug">{t.message}</span>
              <button type="button" onClick={() => dismiss(t.id)} className="opacity-60 hover:opacity-100">
                <X className="h-4 w-4" />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  return useContext(ToastContext) || { success: () => {}, error: () => {}, info: () => {} }
}
