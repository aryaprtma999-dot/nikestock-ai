import { useMemo, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  BarChart3,
  Boxes,
  BrainCircuit,
  ClipboardCheck,
  FileBarChart2,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  ShieldCheck,
  ShoppingCart,
  UserCog,
  Users,
  X,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'
import { cls, Badge } from '../components/ui.jsx'

export const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/products', label: 'Produk', icon: Package },
  { to: '/inventory', label: 'Stok', icon: Boxes },
  { to: '/sales', label: 'Penjualan', icon: ShoppingCart },
  { to: '/forecast', label: 'Prediksi AI', icon: BrainCircuit, highlight: true },
  { to: '/recommendations', label: 'Rekomendasi Restock', icon: ClipboardCheck, highlight: true },
  { to: '/reports', label: 'Laporan', icon: FileBarChart2 },
  { to: '/users', label: 'Pengguna', icon: Users, adminOnly: true },
]

export function BrandMark({ className = 'h-9 w-9' }) {
  return (
    <div className={cls('flex items-center justify-center rounded-xl bg-zinc-900', className)}>
      <svg viewBox="0 0 64 64" className="h-[72%] w-[72%]" aria-hidden="true">
        <path d="M10 38c11 3 28-2 44-15-3 9-15 19-30 23-7 2-12 0-14-8z" fill="#f97316" />
        <circle cx="47" cy="18" r="4.5" fill="#ffffff" />
      </svg>
    </div>
  )
}

function SidebarContent({ onNavigate }) {
  const { user, isAdmin, logout } = useAuth()
  const navigate = useNavigate()
  const items = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin)
  const initials = useMemo(
    () =>
      (user?.nama || 'U')
        .split(' ')
        .slice(0, 2)
        .map((s) => s[0])
        .join('')
        .toUpperCase(),
    [user],
  )

  return (
    <div className="flex h-full flex-col bg-zinc-950 text-zinc-300">
      <div className="flex items-center gap-3 px-5 py-5">
        <BrandMark />
        <div>
          <p className="text-base font-extrabold tracking-tight text-white">
            NikeStock <span className="text-orange-500">AI</span>
          </p>
          <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-zinc-500">Smart Inventory</p>
        </div>
      </div>

      <div className="px-5 pb-2">
        <div className="h-px bg-zinc-800" />
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-3">
        <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-600">Menu Utama</p>
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            className={({ isActive }) =>
              cls(
                'group flex items-center gap-3 whitespace-nowrap rounded-xl px-3 py-2.5 text-[13px] font-medium transition',
                isActive ? 'bg-orange-500 text-white shadow-lg shadow-orange-500/20' : 'text-zinc-400 hover:bg-zinc-900 hover:text-white',
              )
            }
          >
            {({ isActive }) => (
              <>
                <item.icon className={cls('h-[18px] w-[18px] shrink-0', isActive ? 'text-white' : item.highlight ? 'text-orange-400' : 'text-zinc-500 group-hover:text-zinc-300')} />
                <span className="flex-1">{item.label}</span>
                {item.highlight && !isActive && <span className="rounded-full bg-orange-500/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-orange-400">AI</span>}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-zinc-800 p-3">
        <div className="mb-2 flex items-center gap-3 rounded-xl bg-zinc-900 px-3 py-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-orange-500 text-xs font-extrabold text-white">{initials}</div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">{user?.nama}</p>
            <p className="truncate text-[11px] text-zinc-500">{user?.email}</p>
          </div>
        </div>
        <div className="flex items-center justify-between gap-2 px-1">
          <Badge color={isAdmin ? 'orange' : 'blue'}>
            {isAdmin ? <ShieldCheck className="h-3 w-3" /> : <UserCog className="h-3 w-3" />}
            {isAdmin ? 'Admin' : 'Manager'}
          </Badge>
          <button
            type="button"
            onClick={() => {
              logout()
              navigate('/login')
            }}
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-zinc-400 transition hover:bg-zinc-900 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" /> Keluar
          </button>
        </div>
      </div>
    </div>
  )
}

export default function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()
  const { user, isAdmin } = useAuth()
  const current = NAV_ITEMS.find((item) => location.pathname.startsWith(item.to))

  return (
    <div className="min-h-screen bg-zinc-50">
      {/* Sidebar desktop */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 lg:block">
        <SidebarContent />
      </aside>

      {/* Sidebar mobile */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-zinc-950/60" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 shadow-2xl">
            <SidebarContent onNavigate={() => setMobileOpen(false)} />
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </aside>
        </div>
      )}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white/85 backdrop-blur">
          <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="rounded-lg border border-zinc-200 p-2 text-zinc-600 lg:hidden"
                aria-label="Buka menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <h1 className="text-lg font-bold tracking-tight text-zinc-900">{current?.label || 'NikeStock AI'}</h1>
                <p className="hidden text-[11px] text-zinc-500 sm:block">
                  {isAdmin ? 'Mode Admin — kelola operasional, data, dan model AI' : 'Mode Manager — pantau performa dan ambil keputusan restock'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 sm:gap-3">
              <div className="hidden items-center gap-2 rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-600 sm:flex">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                </span>
                {user?.nama}
              </div>
              <BarChart3 className="hidden h-5 w-5 text-zinc-300 sm:block" />
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
        <footer className="mx-auto w-full max-w-[1440px] px-4 pb-6 text-center text-[11px] text-zinc-400 sm:px-6 lg:px-8">
          NikeStock AI · UAS AI dalam Bisnis · Data penjualan demo bersifat simulasi
        </footer>
      </div>
    </div>
  )
}
