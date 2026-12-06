import { createContext, useCallback, useContext, useEffect, useState, type ReactNode, type SyntheticEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { isTopLevel, sectionFor } from '../lib/nav'
import { Tip } from './Tip'
import { AlertCircle, CheckCircle2, Inbox, Loader2, X, type LucideIcon } from 'lucide-react'

export function PageHeader({ title, subtitle, actions, sticky = false, back }: { title: string; subtitle?: string; actions?: ReactNode; sticky?: boolean; back?: ReactNode }) {
  const { pathname } = useLocation()
  const { group, item } = sectionFor(pathname)
  const eyebrow = [group, item && item.label !== group && item.label !== title ? item.label : null].filter(Boolean).join(' · ')
  return (
    <>
      <div className={sticky ? 'page-head sticky top-14 z-20 -mx-4 mb-6 px-4 py-3 sm:-mx-6 sm:px-6 lg:top-0 lg:-ml-3 lg:-mr-6 lg:pl-3 lg:pr-6 2xl:-mr-8 2xl:pr-8' : 'page-head mb-6'}>
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            {back && <div className="mb-1.5">{back}</div>}
            {eyebrow && !sticky && <p className="eyebrow mb-1.5 text-gold-deep/80">{eyebrow}</p>}
            <h1 className={`truncate font-medium leading-tight ${sticky ? 'text-xl sm:text-2xl' : 'text-[1.7rem] sm:text-[2.1rem]'}`}>{title}</h1>
            {!sticky && <hr className="hairline mt-2.5 w-24" />}
            {subtitle && <p className={`mt-1.5 max-w-2xl text-sm text-taupe-deep ${sticky ? 'hidden truncate sm:block' : ''}`}>{subtitle}</p>}
          </div>
          {actions && <div className={`flex-wrap items-center justify-end gap-2 ${sticky ? 'hidden sm:flex' : 'flex shrink-0'}`}>{actions}</div>}
        </div>
      </div>
      {/* Phones: editor actions sit in a bar at the bottom of the screen, within thumb reach. */}
      {sticky && actions && <div className="action-bar fixed inset-x-0 bottom-0 z-30 flex items-center justify-end gap-2 px-4 py-3 sm:hidden lg:hidden" data-over-tabs={isTopLevel(pathname) || undefined}>{actions}</div>}
    </>
  )
}

export const Spinner = () => <div className="grid min-h-40 place-items-center"><Loader2 className="animate-spin text-gold-deep" size={26} /></div>

export function ErrorBox({ message }: { message: string }) {
  return (
    <p role="alert" className="mb-4 flex items-start gap-2 rounded-xl border border-danger/25 bg-[#fbeeec] p-3 text-sm text-danger">
      <AlertCircle size={16} className="mt-0.5 shrink-0" />{message}
    </p>
  )
}

export function Empty({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="card py-14 text-center">
      <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-full bg-gold-soft text-gold-deep"><Inbox size={22} /></div>
      <p className="font-serif text-lg font-bold">{title}</p>
      {text && <p className="mx-auto mt-1.5 max-w-md text-sm text-taupe-deep">{text}</p>}
      {children && <div className="mt-5">{children}</div>}
    </div>
  )
}

const TONES: Record<string, string> = {
  ok: 'bg-emerald-50 text-ok ring-emerald-600/20', warn: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  bad: 'bg-[#fbeeec] text-danger ring-red-600/20', neutral: 'bg-stone-100 text-taupe-deep ring-stone-400/20',
  brand: 'bg-gold-soft text-gold-deep ring-gold-deep/20',
}
export const Badge = ({ tone = 'neutral', children }: { tone?: keyof typeof TONES; children: ReactNode }) => (
  <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ring-1 ring-inset ${TONES[tone]}`}>{children}</span>
)

export function Field({ label, hint, children, className = '' }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-taupe-deep">{hint}</span>}
    </label>
  )
}

type SecTone = 'rose' | 'violet' | 'sky' | 'emerald' | 'amber'
/** Titled card section for editor pages, with a coloured icon tile. */
export function Section({ title, hint, icon: Icon, tone = 'rose', children, className = '' }: { title?: string; hint?: string; icon?: LucideIcon; tone?: SecTone; children: ReactNode; className?: string }) {
  return (
    <section className={`card ${className}`}>
      {(title || hint) && (
        <header className="sec-head mb-5 flex items-center gap-3 border-b border-line/70 pb-4 sm:col-span-2 xl:col-span-full">
          {Icon && <div className="sec-ico grid h-10 w-10 shrink-0 place-items-center rounded-full" data-tone={tone}><Icon size={17} strokeWidth={1.7} /></div>}
          <div className="min-w-0 flex-1">
            {title && <h2 className="sec-title font-serif text-lg font-medium leading-tight text-espresso">{title}</h2>}
            {hint && <p className="mt-0.5 text-[0.8rem] text-taupe-deep">{hint}</p>}
          </div>
        </header>
      )}
      {children}
    </section>
  )
}

/**
 * Compact on/off switch for a list row's status (Visible / Hidden, Published / Draft…). `onChange` may be async:
 * the switch flips straight away and flips back if it rejects. Clicks never reach the row (which opens the editor).
 */
export function StatusToggle({ checked, onChange, onLabel, offLabel, disabled, title }: { checked: boolean; onChange(v: boolean): Promise<unknown> | void; onLabel: string; offLabel: string; disabled?: boolean; title?: string }) {
  const [shown, setShown] = useState(checked)
  const [busy, setBusy] = useState(false)
  useEffect(() => setShown(checked), [checked])
  const flip = async (e: SyntheticEvent) => {
    e.stopPropagation()
    if (disabled || busy) return
    const next = !shown
    setShown(next); setBusy(true)
    try { await onChange(next) } catch { setShown(!next) } finally { setBusy(false) }
  }
  return (
    <button type="button" role="switch" aria-checked={shown} aria-label={title ?? `${shown ? onLabel : offLabel}, click to change`} disabled={disabled} title={title}
      onClick={flip} onKeyDown={(e) => e.stopPropagation()}
      className={`inline-flex items-center gap-2.5 rounded-full py-1 pl-1 pr-1.5 text-[0.8rem] font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${busy ? 'opacity-70' : ''} ${shown ? 'text-ok' : 'text-taupe-deep'}`}>
      <span className="switch" data-on={shown}><span /></span>
      <span className="min-w-[4.5rem] text-left">{shown ? onLabel : offLabel}</span>
    </button>
  )
}

/** Toggle switch row. */
export function Switch({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange(v: boolean): void; label: string; hint?: string; disabled?: boolean }) {
  const flip = () => !disabled && onChange(!checked)
  return (
    <div role="switch" aria-checked={checked} aria-disabled={disabled} tabIndex={disabled ? -1 : 0} onClick={flip} onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && (e.preventDefault(), flip())}
      className={`flex items-center justify-between gap-4 rounded-xl border border-line bg-white px-3.5 py-3 transition ${disabled ? 'opacity-50' : 'cursor-pointer hover:border-gold/60'}`}>
      <span className="min-w-0"><span className="block text-sm font-medium">{label}</span>{hint && <span className="block text-xs text-taupe-deep">{hint}</span>}</span>
      <span className="switch" data-on={checked}><span /></span>
    </div>
  )
}

/** Pill tabs with counts (used as quick filters above tables). */
export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange(v: T): void; items: { value: T; label: string; count?: number }[] }) {
  return (
    <div role="tablist" className="tabs mb-4 -mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:rounded-xl sm:border sm:border-line sm:bg-white sm:p-1.5 sm:shadow-[var(--shadow-card)]">
      {items.map((t) => {
        const on = t.value === value
        return (
          <button key={t.value} role="tab" aria-selected={on} type="button" onClick={() => onChange(t.value)}
            className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition sm:rounded-lg sm:px-3.5 sm:py-1.5 ${on ? 'bg-espresso text-[#f3e3c3] shadow-md' : 'border border-line bg-white text-taupe-deep hover:bg-gold-soft hover:text-gold-deep sm:border-transparent sm:bg-transparent'}`}>
            {t.label}
            {t.count !== undefined && <span className={`rounded-full px-1.5 text-[0.7rem] font-semibold ${on ? 'bg-white/25 text-white' : 'bg-stone-100 text-taupe-deep'}`}>{t.count}</span>}
          </button>
        )
      })}
    </div>
  )
}

/** Small square icon button for table row actions. */
export function IconButton({ label, onClick, to, tone = 'default', children }: { label: string; onClick?(): void; to?: string; tone?: 'default' | 'danger' | 'brand'; children: ReactNode }) {
  const cls = `grid h-8 w-8 place-items-center rounded-lg border transition ${tone === 'danger' ? 'border-red-100 text-danger hover:bg-[#fbeeec]' : tone === 'brand' ? 'border-gold/30 bg-gold-soft text-gold-deep hover:bg-gold/20' : 'border-line text-taupe-deep hover:bg-ivory hover:text-ink'}`
  return (
    <Tip title={label}>
      {to
        ? <Link to={to} aria-label={label} className={cls} onClick={(e) => e.stopPropagation()}>{children}</Link>
        : <button type="button" aria-label={label} className={cls} onClick={(e) => { e.stopPropagation(); onClick?.() }}>{children}</button>}
    </Tip>
  )
}

export function Modal({ title, onClose, children, wide = false }: { title: string; onClose(): void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 grid place-items-end bg-espresso/50 backdrop-blur-[2px] sm:place-items-center sm:p-4" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.stopPropagation()}
        className={`relative max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl sm:rounded-2xl sm:p-6 ${wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'}`}>
        <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#c8a46a] via-[#8f3a55] to-[#c8a46a]" />
        <div className="mb-5 flex items-center justify-between gap-4 border-b border-line/70 pb-4">
          <h2 className="text-xl">{title}</h2>
          <Tip title="Close"><button onClick={onClose} aria-label="Close" className="btn btn-ghost btn-icon"><X size={18} /></button></Tip>
        </div>
        {children}
      </div>
    </div>
  )
}

/* ---------- toasts ---------- */
const ToastCtx = createContext<(text: string, tone?: 'ok' | 'error') => void>(() => undefined)
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<{ id: number; text: string; tone: 'ok' | 'error' }[]>([])
  const push = useCallback((text: string, tone: 'ok' | 'error' = 'ok') => {
    const id = Date.now() + Math.random()
    setItems((s) => [...s.slice(-3), { id, text, tone }])
    setTimeout(() => setItems((s) => s.filter((x) => x.id !== id)), 4000)
  }, [])
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div aria-live="polite" role="status" className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2">
        {items.map((t) => (
          <div key={t.id} className={`flex max-w-sm items-start gap-2.5 rounded-xl px-4 py-3 text-sm text-white shadow-xl ${t.tone === 'ok' ? 'bg-espresso' : 'bg-danger'}`}>
            {t.tone === 'ok' ? <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-emerald-300" /> : <AlertCircle size={17} className="mt-0.5 shrink-0" />}{t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  )
}
// eslint-disable-next-line react-refresh/only-export-components
export const useToast = () => useContext(ToastCtx)

export interface Stat { label: string; value: ReactNode; hint?: string; tone?: 'ok' | 'warn' | 'bad' | 'brand' | 'neutral'; active?: boolean; onClick?(): void }

/** Row of headline figures above a list. Clickable stats act as quick filters. Scrolls sideways on phones. */
export function StatStrip({ stats }: { stats: Stat[] }) {
  return (
    <div className="stat-strip -mx-4 mb-5 flex gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:overflow-visible sm:px-0" style={{ gridTemplateColumns: `repeat(${Math.min(stats.length, 5)}, minmax(0, 1fr))` }}>
      {stats.map((s) => {
        const body = (
          <>
            <span className="stat-dot" data-tone={s.tone ?? 'neutral'} aria-hidden />
            <span className="block text-[0.62rem] font-semibold uppercase tracking-[0.2em] text-taupe-deep">{s.label}</span>
            <span className="mt-1.5 block font-serif text-[1.65rem] leading-none text-espresso">{s.value}</span>
            {s.hint && <span className="mt-1.5 block truncate text-xs text-taupe-deep">{s.hint}</span>}
          </>
        )
        return s.onClick
          ? <button key={s.label} type="button" onClick={s.onClick} aria-pressed={!!s.active} className="stat text-left">{body}</button>
          : <div key={s.label} className="stat">{body}</div>
      })}
    </div>
  )
}

/** Small label / value list used on detail and editor side panels. */
export function Meta({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="divide-y divide-line/70 text-sm">
      {items.map(([k, v]) => <div key={k} className="flex items-baseline justify-between gap-4 py-2"><dt className="text-taupe-deep">{k}</dt><dd className="min-w-0 truncate text-right font-medium text-ink">{v}</dd></div>)}
    </dl>
  )
}
