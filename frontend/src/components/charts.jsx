import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { fmtDateShort, fmtNum, fmtRupiah } from '../utils/format.js'

const AXIS = { fontSize: 11, fill: '#71717a' }
const GRID = { stroke: '#e4e4e7', strokeDasharray: '3 3' }

function ChartTooltip({ active, payload, label, money }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-bold text-zinc-800">{label}</p>
      {payload.map((p) => (
        <p key={p.dataKey} className="flex items-center gap-2 text-zinc-600">
          <span className="inline-block h-2 w-2 rounded-full" style={{ background: p.color || p.stroke }} />
          {p.name}: <b className="text-zinc-900">{money ? fmtRupiah(p.value, true) : fmtNum(p.value, 0)}</b>
        </p>
      ))}
    </div>
  )
}

export function SalesTrendChart({ data }) {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <defs>
            <linearGradient id="unitsGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f97316" stopOpacity={0.35} />
              <stop offset="100%" stopColor="#f97316" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid {...GRID} vertical={false} />
          <XAxis dataKey="date" tickFormatter={fmtDateShort} tick={AXIS} tickLine={false} axisLine={false} minTickGap={24} />
          <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} />
          <Tooltip content={<ChartTooltip />} labelFormatter={(v) => fmtDateShort(v)} />
          <Area type="monotone" dataKey="units" name="Unit terjual" stroke="#f97316" strokeWidth={2} fill="url(#unitsGradient)" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

export function CategoryStockChart({ data }) {
  const colors = ['#18181b', '#f97316', '#fb923c', '#fdba74', '#52525b', '#a1a1aa']
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <CartesianGrid {...GRID} vertical={false} />
          <XAxis dataKey="category_name" tick={AXIS} tickLine={false} axisLine={false} />
          <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} />
          <Tooltip content={<ChartTooltip />} cursor={{ fill: '#f4f4f5' }} />
          <Bar dataKey="total_stock" name="Unit stok" radius={[6, 6, 0, 0]} barSize={36}>
            {data.map((_, i) => (
              <Cell key={i} fill={colors[i % colors.length]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function ForecastChart({ history, forecast }) {
  const lastHistory = history?.length ? history[history.length - 1] : null
  const merged = [
    ...(history || []).map((h) => ({ date: h.date, aktual: h.qty, prediksi: null })),
    ...(lastHistory ? [{ date: lastHistory.date, aktual: lastHistory.qty, prediksi: lastHistory.qty }] : []),
    ...(forecast || []).map((f) => ({ date: f.date, aktual: null, prediksi: f.qty })),
  ]
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={merged} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
          <defs>
            <linearGradient id="histGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#a1a1aa" stopOpacity={0.35} />
              <stop offset="100%" stopColor="#a1a1aa" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid {...GRID} vertical={false} />
          <XAxis dataKey="date" tickFormatter={fmtDateShort} tick={AXIS} tickLine={false} axisLine={false} minTickGap={28} />
          <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} />
          <Tooltip content={<ChartTooltip />} labelFormatter={(v) => fmtDateShort(v)} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          {lastHistory && <ReferenceLine x={lastHistory.date} stroke="#f97316" strokeDasharray="4 4" label={{ value: 'Hari ini', position: 'insideTopRight', fontSize: 11, fill: '#f97316' }} />}
          <Area type="monotone" dataKey="aktual" name="Aktual (90 hari)" stroke="#a1a1aa" strokeWidth={1.5} fill="url(#histGradient)" connectNulls={false} />
          <Line type="monotone" dataKey="prediksi" name="Prediksi AI" stroke="#f97316" strokeWidth={2.5} dot={{ r: 2, fill: '#f97316' }} connectNulls={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}
