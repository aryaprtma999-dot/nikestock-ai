import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, BrainCircuit, Eye, EyeOff, Lock, Mail, PackageCheck, TrendingUp } from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'
import { errMsg } from '../api/client.js'
import { Button, Field } from '../components/ui.jsx'
import { BrandMark } from '../layouts/AppLayout.jsx'

const DEMO_ACCOUNTS = [
  { label: 'Admin', email: 'admin@nikestock.id', password: 'Admin123!', desc: 'Kelola produk, stok, penjualan, latih model AI' },
  { label: 'Manager', email: 'manager@nikestock.id', password: 'Manager123!', desc: 'Pantau dashboard, setujui rekomendasi restock' },
]

export default function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await login(email.trim(), password)
      navigate('/dashboard', { replace: true })
    } catch (err) {
      setError(errMsg(err))
    } finally {
      setLoading(false)
    }
  }

  const fillDemo = (account) => {
    setEmail(account.email)
    setPassword(account.password)
    setError('')
  }

  return (
    <div className="flex min-h-screen bg-zinc-50">
      {/* Panel kiri: branding */}
      <div className="relative hidden w-[46%] flex-col justify-between overflow-hidden bg-zinc-950 p-10 text-white lg:flex xl:p-14">
        <div className="pointer-events-none absolute -right-40 -top-40 h-[420px] w-[420px] rounded-full bg-orange-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-52 -left-24 h-[460px] w-[460px] rounded-full bg-orange-600/10 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <BrandMark className="h-11 w-11 bg-zinc-900 ring-1 ring-zinc-800" />
          <div>
            <p className="text-xl font-extrabold tracking-tight">
              NikeStock <span className="text-orange-500">AI</span>
            </p>
            <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-zinc-500">Smart Inventory & Forecasting</p>
          </div>
        </div>

        <div className="relative max-w-lg">
          <span className="mb-4 inline-flex items-center gap-2 rounded-full border border-orange-500/30 bg-orange-500/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-orange-400">
            <BrainCircuit className="h-3.5 w-3.5" /> Machine Learning · Scikit-learn
          </span>
          <h1 className="text-4xl font-black leading-[1.1] tracking-tight xl:text-5xl">
            Stok tepat.
            <br />
            <span className="text-orange-500">Restock cerdas.</span>
            <br />
            Keputusan berbasis data.
          </h1>
          <p className="mt-5 text-sm leading-relaxed text-zinc-400">
            Prediksi permintaan 7, 14, dan 30 hari ke depan dari data penjualan historis, lalu ubah menjadi rekomendasi restock yang terukur.
          </p>
          <div className="mt-8 space-y-4">
            {[
              { icon: TrendingUp, title: 'Prediksi permintaan akurat', desc: 'Random Forest & HistGradientBoosting, dievaluasi terhadap baseline seasonal naive.' },
              { icon: PackageCheck, title: 'Rekomendasi restock terukur', desc: 'Safety stock, reorder point, kuantitas, urgensi, dan estimasi biaya.' },
              { icon: BrainCircuit, title: 'Alur kerja terpisah', desc: 'Admin mengelola data & model, Manager menyetujui keputusan restock.' },
            ].map((f) => (
              <div key={f.title} className="flex gap-3">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-900 text-orange-400 ring-1 ring-zinc-800">
                  <f.icon className="h-[18px] w-[18px]" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">{f.title}</p>
                  <p className="text-xs leading-relaxed text-zinc-500">{f.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <p className="relative text-[11px] text-zinc-600">© {new Date().getFullYear()} NikeStock AI · Proyek UAS AI dalam Bisnis · Data demo simulasi</p>
      </div>

      {/* Panel kanan: form */}
      <div className="flex w-full flex-1 items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <BrandMark className="h-11 w-11" />
            <p className="text-xl font-extrabold tracking-tight text-zinc-900">
              NikeStock <span className="text-orange-500">AI</span>
            </p>
          </div>

          <h2 className="text-2xl font-extrabold tracking-tight text-zinc-900">Masuk ke akun Anda</h2>
          <p className="mt-1 text-sm text-zinc-500">Gunakan akun Admin atau Manager untuk melanjutkan.</p>

          <form onSubmit={submit} className="mt-7 space-y-4">
            <Field label="Email">
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  type="email"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@nikestock.id"
                  className="input pl-9"
                />
              </div>
            </Field>
            <Field label="Password">
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="input pl-9 pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-zinc-400 hover:text-zinc-600"
                  aria-label="Tampilkan password"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </Field>

            {error && <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm font-medium text-red-700">{error}</div>}

            <Button type="submit" size="lg" loading={loading} className="w-full">
              Masuk <ArrowRight className="h-4 w-4" />
            </Button>
          </form>

          <div className="mt-8">
            <div className="mb-3 flex items-center gap-3">
              <div className="h-px flex-1 bg-zinc-200" />
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">Akun Demo</span>
              <div className="h-px flex-1 bg-zinc-200" />
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.label}
                  type="button"
                  onClick={() => fillDemo(acc)}
                  className="group rounded-xl border border-zinc-200 bg-white p-3 text-left transition hover:border-orange-300 hover:bg-orange-50/50"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-zinc-900">{acc.label}</span>
                    <ArrowRight className="h-3.5 w-3.5 text-zinc-300 transition group-hover:translate-x-0.5 group-hover:text-orange-500" />
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-zinc-500">{acc.desc}</p>
                  <p className="mt-2 font-mono text-[10px] text-zinc-400">{acc.email}</p>
                </button>
              ))}
            </div>
            <p className="mt-3 text-center text-[11px] text-zinc-400">Klik kartu untuk mengisi kredensial otomatis, lalu tekan Masuk.</p>
          </div>
        </div>
      </div>
    </div>
  )
}
