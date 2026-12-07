import { useEffect, useId, useRef, useState } from 'react'
import type { LucideIcon } from 'lucide-react'
import { TrendingDown, TrendingUp } from 'lucide-react'

export type Tone = 'rose' | 'violet' | 'sky' | 'emerald' | 'amber'
export const TONE_COLORS: Record<Tone, [string, string]> = {
  rose: ['#d9a0a0', '#a8506a'], violet: ['#b0587a', '#5e2239'], sky: ['#b9a4b0', '#6e5566'], emerald: ['#a8b89a', '#5a7a5f'], amber: ['#e2c791', '#b88a3e'],
}

/** Eases a number up from 0 (skipped when the user prefers reduced motion). */
export function useCountUp(to: number, ms = 900) {
  const [v, setV] = useState(0)
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setV(to); return }
    let raf = 0, t0 = 0
    const tick = (t: number) => {
      t0 ||= t
      const p = Math.min(1, (t - t0) / ms)
      setV(to * (1 - Math.pow(1 - p, 3)))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [to, ms])
  return v
}

function Spark({ data, color }: { data: number[]; color: string }) {
  const id = useId().replace(/:/g, '')
  if (data.length < 2) return null
  const W = 120, H = 36, max = Math.max(1, ...data), min = Math.min(...data), span = Math.max(1, max - min)
  const pts: [number, number][] = data.map((v, i) => [(i * W) / (data.length - 1), H - 4 - ((v - min) / span) * (H - 8)])
  const line = smooth(pts)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-9 w-full" aria-hidden="true" preserveAspectRatio="none">
      <defs><linearGradient id={`k${id}`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".3" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
      <path d={`${line} L${W},${H} L0,${H} Z`} fill={`url(#k${id})`} className="chart-fade" />
      <path d={line} fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" vectorEffect="non-scaling-stroke" pathLength={1} className="chart-draw" />
    </svg>
  )
}

export function Stat({ label, value, format, hint, icon: Icon, tone = 'rose', index = 0, spark, delta }: { label: string; value: number; format?(v: number): string; hint?: string; icon?: LucideIcon; tone?: Tone; index?: number; spark?: number[]; delta?: number | null }) {
  const n = useCountUp(value)
  const [a, b] = TONE_COLORS[tone]
  return (
    <div className="card card-hover anim-up group relative overflow-hidden" style={{ ['--i' as string]: index }}>
      <span className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full opacity-[.14] transition-opacity group-hover:opacity-30" style={{ background: `radial-gradient(circle, ${a}, transparent 70%)` }} />
      <div className="relative flex items-center gap-2.5">
        {Icon && <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-white" style={{ background: `linear-gradient(135deg, ${a}, ${b})`, boxShadow: `0 8px 16px -8px ${b}` }}><Icon size={16} strokeWidth={1.8} /></div>}
        <p className="eyebrow">{label}</p>
        {delta != null && Number.isFinite(delta) && (
          <span className={`ml-auto inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[0.7rem] font-semibold ${delta >= 0 ? 'bg-emerald-50 text-ok' : 'bg-[#fbeeec] text-danger'}`}>
            {delta >= 0 ? <TrendingUp size={11} /> : <TrendingDown size={11} />}{Math.abs(Math.round(delta))}%
          </span>
        )}
      </div>
      <p className="relative mt-4 font-serif text-[2.2rem] font-medium leading-none tracking-tight text-espresso">{(format ?? ((x) => String(Math.round(x))))(Math.round(n))}</p>
      <div className="relative mt-3 flex items-end justify-between gap-3">
        {hint && <p className="min-w-0 text-xs text-taupe-deep">{hint}</p>}
        {spark && <div className="w-24 shrink-0"><Spark data={spark} color={b} /></div>}
      </div>
    </div>
  )
}

/** Smooth path through points using Catmull-Rom → cubic Bézier. */
function smooth(pts: [number, number][]) {
  if (pts.length < 2) return ''
  let d = `M${pts[0][0]},${pts[0][1]}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] ?? p2
    d += ` C${p1[0] + (p2[0] - p0[0]) / 6},${p1[1] + (p2[1] - p0[1]) / 6} ${p2[0] - (p3[0] - p1[0]) / 6},${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]},${p2[1]}`
  }
  return d
}

/** Animated gradient area/line chart with hover tooltip and a screen-reader table. */
export function AreaChart({ data, format, label, tone = 'violet', tick }: { data: { label: string; value: number }[]; format(v: number): string; label: string; tone?: Tone; tick?(l: string): string }) {
  const id = useId().replace(/:/g, '')
  const ref = useRef<SVGSVGElement>(null)
  const [hover, setHover] = useState<number | null>(null)
  const [a, b] = TONE_COLORS[tone]
  if (!data.length) return <p className="py-10 text-center text-sm text-taupe-deep">No verified payments in this period yet.</p>
  const W = 720, H = 220, top = 16, padX = 6
  const max = Math.max(1, ...data.map((d) => d.value))
  const x = (i: number) => padX + (data.length === 1 ? (W - padX * 2) / 2 : (i * (W - padX * 2)) / (data.length - 1))
  const y = (v: number) => H - (v / max) * (H - top)
  const pts: [number, number][] = data.map((d, i) => [x(i), y(d.value)])
  const line = smooth(pts)
  const area = `${line} L${x(data.length - 1)},${H} L${x(0)},${H} Z`
  const onMove = (e: React.MouseEvent) => {
    const r = ref.current!.getBoundingClientRect()
    const px = ((e.clientX - r.left) / r.width) * W
    setHover(Math.max(0, Math.min(data.length - 1, Math.round(((px - padX) / (W - padX * 2)) * (data.length - 1)))))
  }
  const h = hover === null ? null : data[hover]
  return (
    <figure className="relative">
      <svg ref={ref} viewBox={`0 0 ${W} ${H + 26}`} role="img" aria-label={label} className="w-full" onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
        <defs>
          <linearGradient id={`f${id}`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={a} stopOpacity=".28" /><stop offset="1" stopColor={a} stopOpacity="0" /></linearGradient>
          <linearGradient id={`s${id}`} x1="0" x2="1"><stop offset="0" stopColor={a} /><stop offset="1" stopColor={b} /></linearGradient>
        </defs>
        {[0.25, 0.5, 0.75, 1].map((g) => <line key={g} x1={padX} x2={W - padX} y1={H - g * (H - top)} y2={H - g * (H - top)} stroke="#ece3dd" strokeDasharray="2 6" />)}
        <path d={area} fill={`url(#f${id})`} className="chart-fade" />
        <path d={line} fill="none" stroke={`url(#s${id})`} strokeWidth="2.25" strokeLinecap="round" pathLength={1} className="chart-draw" />
        {data.map((d, i) => (data.length <= 12 || i % Math.ceil(data.length / 8) === 0) && <text key={d.label} x={x(i)} y={H + 20} textAnchor="middle" fontSize="10" fill="#9a8c88">{tick ? tick(d.label) : d.label.slice(-5)}</text>)}
        {hover !== null && h && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={top} y2={H} stroke={b} strokeOpacity=".35" strokeDasharray="4 4" />
            <circle cx={x(hover)} cy={y(h.value)} r="6" fill="#fff" stroke={b} strokeWidth="3" />
          </g>
        )}
      </svg>
      {hover !== null && h && (
        <div className="pointer-events-none absolute top-0 -translate-x-1/2 rounded-md border border-champagne/40 bg-espresso px-3 py-1.5 text-xs text-white shadow-xl" style={{ left: `${(x(hover) / W) * 100}%` }}>
          <p className="text-white/60">{h.label}</p><p className="font-semibold">{format(h.value)}</p>
        </div>
      )}
      <div className="sr-only"><table><caption>{label}</caption><tbody>{data.map((d) => <tr key={d.label}><th>{d.label}</th><td>{format(d.value)}</td></tr>)}</tbody></table></div>
    </figure>
  )
}

/** Whole-number axis steps that end at or above `max` (e.g. 1 → [0,1], 7 → [0,2,4,6,8]). */
function niceTicks(max: number, count = 4) {
  const raw = Math.max(1, max) / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = Math.max(1, [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag)
  const top = Math.max(step, Math.ceil(max / step) * step)
  return Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step)
}

/** Animated gradient bar chart with a y-axis, hover tooltip and a screen-reader table. */
export function BarChart({ data, format, label, tone = 'rose', tick, highlightLast }: { data: { label: string; value: number }[]; format(v: number): string; label: string; tone?: Tone; tick?(l: string): string; highlightLast?: boolean }) {
  const id = useId().replace(/:/g, '')
  const [hover, setHover] = useState<number | null>(null)
  const [a, b] = TONE_COLORS[tone]
  if (!data.length) return <p className="py-10 text-center text-sm text-taupe-deep">No verified payments in this period yet.</p>
  const ticks = niceTicks(Math.max(...data.map((d) => d.value)))
  const top = ticks[ticks.length - 1]
  const W = 720, H = 210, padL = 34, padR = 6, padT = 10
  const slot = (W - padL - padR) / data.length
  const bw = Math.min(26, slot * 0.66)
  const y = (v: number) => H - (v / top) * (H - padT)
  const cx = (i: number) => padL + i * slot + slot / 2
  const every = Math.ceil(data.length / 6)
  const h = hover === null ? null : data[hover]
  return (
    <figure className="relative">
      <svg viewBox={`0 0 ${W} ${H + 30}`} role="img" aria-label={label} className="w-full" onMouseLeave={() => setHover(null)}>
        <defs>
          <linearGradient id={`b${id}`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={a} /><stop offset="1" stopColor={b} /></linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} stroke={t === 0 ? '#e2d6d0' : '#efe6e1'} strokeDasharray={t === 0 ? undefined : '3 6'} />
            <text x={padL - 10} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#9a8c88">{t}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const bh = d.value > 0 ? Math.max(4, H - y(d.value)) : 0
          const active = hover === i || (hover === null && highlightLast && i === data.length - 1)
          const last = i === data.length - 1
          return (
            <g key={d.label} onMouseEnter={() => setHover(i)}>
              <rect x={padL + i * slot} y={padT} width={slot} height={H - padT} fill={hover === i ? '#f6eeea' : 'transparent'} rx="6" />
              {d.value > 0
                ? <rect className="bar" style={{ animationDelay: `${i * 18}ms` }} x={cx(i) - bw / 2} y={H - bh} width={bw} height={bh} rx={Math.min(6, bw / 2)} fill={`url(#b${id})`} opacity={hover === null || active ? 1 : 0.55} />
                : <rect x={cx(i) - bw / 2} y={H - 3} width={bw} height={3} rx="1.5" fill="#ece3dd" />}
              {((i % every === 0 && data.length - 1 - i >= every / 2) || last) && <text x={cx(i)} y={H + 20} textAnchor={last ? 'end' : 'middle'} dx={last ? slot / 2 : 0} fontSize="11" fill={last && highlightLast ? '#5e2239' : '#9a8c88'} fontWeight={last && highlightLast ? 600 : 400}>{tick ? tick(d.label) : d.label.slice(-5)}</text>}
            </g>
          )
        })}
      </svg>
      {h && hover !== null && (
        <div className="pointer-events-none absolute -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-md bg-espresso px-3 py-1.5 text-xs text-white shadow-xl" style={{ left: `${(cx(hover) / W) * 100}%`, top: `${(Math.min(y(h.value), H - 4) / (H + 30)) * 100}%`, marginTop: -8 }}>
          <p className="text-white/60">{tick ? tick(h.label) : h.label}</p><p className="font-semibold">{format(h.value)}</p>
        </div>
      )}
      <div className="sr-only"><table><caption>{label}</caption><tbody>{data.map((d) => <tr key={d.label}><th>{d.label}</th><td>{format(d.value)}</td></tr>)}</tbody></table></div>
    </figure>
  )
}

/** Donut with a legend; each slice draws in. */
export function Donut({ data, label, unit = 'orders', format, center }: { data: { label: string; value: number; color: string }[]; label: string; unit?: string; format?(v: number): string; center?: string }) {
  const total = data.reduce((n, d) => n + d.value, 0)
  const R = 54, C = 2 * Math.PI * R
  let acc = 0
  return (
    <div className="flex flex-wrap items-center gap-6">
      <svg viewBox="0 0 140 140" role="img" aria-label={label} className="h-40 w-40 shrink-0 -rotate-90">
        <circle cx="70" cy="70" r={R} fill="none" stroke="#f1e9e4" strokeWidth="16" />
        {data.filter((d) => d.value > 0).map((d, i) => {
          const len = total ? (d.value / total) * C : 0
          const el = <circle key={d.label} className="donut-seg" style={{ animationDelay: `${i * 120}ms`, ['--len' as string]: len }} cx="70" cy="70" r={R} fill="none" stroke={d.color} strokeWidth="16" strokeLinecap="butt" strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-acc}><title>{`${d.label}: ${d.value}`}</title></circle>
          acc += len
          return el
        })}
        <g className="rotate-90" style={{ transformOrigin: '70px 70px' }}><text x="70" y="68" textAnchor="middle" fontSize="22" fontWeight="800" fill="#1f1719">{center ?? (format ? format(total) : total)}</text><text x="70" y="84" textAnchor="middle" fontSize="9" fill="#9a8c88">{unit}</text></g>
      </svg>
      <ul className="min-w-40 flex-1 space-y-2 text-sm">
        {data.map((d, i) => (
          <li key={`${d.label}-${i}`} className="flex items-center justify-between gap-3"><span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: d.color }} />{d.label}</span><b>{format ? format(d.value) : d.value}</b></li>
        ))}
      </ul>
    </div>
  )
}

/** Horizontal ranked bars (categories, products). */
export function HBars({ data, format, label, tone = 'rose' }: { data: { label: string; value: number; sub?: string }[]; format(v: number): string; label: string; tone?: Tone }) {
  const [a, b] = TONE_COLORS[tone]
  const max = Math.max(1, ...data.map((d) => d.value))
  return (
    <ul className="space-y-3.5" aria-label={label}>
      {data.map((d, i) => (
        <li key={`${d.label}-${i}`}>
          <div className="mb-1.5 flex items-baseline justify-between gap-3 text-[0.8rem]">
            <span className="min-w-0 truncate font-medium capitalize text-ink">{d.label}</span>
            <span className="shrink-0 tabular-nums text-taupe-deep">{d.sub && <span className="mr-2 text-xs">{d.sub}</span>}<b className="text-ink">{format(d.value)}</b></span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-[#f1e9e4]">
            <div className="hbar h-full rounded-full" style={{ width: `${Math.max(d.value ? 4 : 0, (d.value / max) * 100)}%`, background: `linear-gradient(90deg, ${a}, ${b})`, animationDelay: `${i * 80}ms` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}
