import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { CalendarDays, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, X } from 'lucide-react'

/*
 * Date (and date + time) picker modelled on the Al-Neama HRMS CustomDatePicker: a typeable field with a calendar
 * icon and clear button, and a popup with day / month / year views. Values are local, in the same string formats as
 * the native inputs it replaces: 'YYYY-MM-DD', or 'YYYY-MM-DDTHH:mm' with `withTime`. Empty string means no date.
 */

const DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const pad = (n: number) => String(n).padStart(2, '0')

interface Parts { y: number; m: number; d: number; h: number; min: number } // m is 0-based

const parse = (v?: string): Parts | null => {
  const r = v?.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/)
  return r ? { y: +r[1], m: +r[2] - 1, d: +r[3], h: +(r[4] ?? 0), min: +(r[5] ?? 0) } : null
}
const ymdOf = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`
const toValue = (p: Parts, withTime: boolean) => ymdOf(p.y, p.m, p.d) + (withTime ? `T${pad(p.h)}:${pad(p.min)}` : '')
const timeLabel = (h: number, min: number) => `${((h + 11) % 12) + 1}:${pad(min)} ${h < 12 ? 'am' : 'pm'}`
const show = (p: Parts, withTime: boolean) => `${p.d} ${MONTHS[p.m].slice(0, 3)} ${p.y}${withTime ? `, ${timeLabel(p.h, p.min)}` : ''}`
const nowParts = (): Parts => { const n = new Date(); return { y: n.getFullYear(), m: n.getMonth(), d: n.getDate(), h: n.getHours(), min: n.getMinutes() } }

/** Typed dates: 2026-12-05, 05/12/2026 (day first) or 5 Dec 2026, optionally followed by a time like 10:30 or 4:15 pm. */
function parseTyped(text: string, keep: Parts | null): Parts | null {
  const s = text.trim().toLowerCase()
  const t = s.match(/(\d{1,2}):(\d{2})\s*(am|pm)?$/)
  const datePart = (t ? s.slice(0, t.index) : s).replace(/[,\s]+$/, '')
  let y: number, m: number, d: number
  let r: RegExpMatchArray | null
  if ((r = datePart.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/))) { y = +r[1]; m = +r[2] - 1; d = +r[3] }
  else if ((r = datePart.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/))) { d = +r[1]; m = +r[2] - 1; y = +r[3] }
  else if ((r = datePart.match(/^(\d{1,2})\s+([a-z]{3})[a-z]*\s+(\d{4})$/))) {
    const short = r[2]
    m = MONTHS.findIndex((x) => x.toLowerCase().startsWith(short)); d = +r[1]; y = +r[3]
    if (m < 0) return null
  } else return null
  const dt = new Date(y, m, d)
  if (dt.getFullYear() !== y || dt.getMonth() !== m || dt.getDate() !== d) return null
  let h = keep?.h ?? 0
  let min = keep?.min ?? 0
  if (t) {
    h = +t[1]; min = +t[2]
    if (t[3]) { if (h < 1 || h > 12) return null; h = (h % 12) + (t[3] === 'pm' ? 12 : 0) }
    if (h > 23 || min > 59) return null
  }
  return { y, m, d, h, min }
}

interface Props {
  value: string
  onChange(value: string): void
  /** 'YYYY-MM-DD' bounds (inclusive); days outside them can't be picked. */
  min?: string
  max?: string
  withTime?: boolean
  placeholder?: string
  ariaLabel?: string
  /** Shorter field for toolbars. */
  compact?: boolean
  disabled?: boolean
  className?: string
}

export function DatePicker({ value, onChange, min, max, withTime = false, placeholder, ariaLabel, compact = false, disabled = false, className = '' }: Props) {
  const sel = parse(value)
  const [open, setOpen] = useState(false)
  const [view, setView] = useState<'days' | 'months' | 'years'>('days')
  const [cursor, setCursor] = useState(() => { const p = sel ?? nowParts(); return { y: p.y, m: p.m } })
  const [draft, setDraft] = useState<string | null>(null)
  const [pos, setPos] = useState<CSSProperties>({})
  const box = useRef<HTMLDivElement>(null)
  const pop = useRef<HTMLDivElement>(null)

  const place = useCallback(() => {
    const r = box.current?.getBoundingClientRect()
    if (!r) return
    const vw = window.innerWidth, vh = window.innerHeight
    const W = Math.min(304, vw - 16), H = withTime ? 430 : 372
    // Below when it fits, otherwise whichever side has more room (scrolling inside if even that is short).
    const below = vh - r.bottom - 14, aboveRoom = r.top - 14
    const above = below < H && aboveRoom > below
    setPos({
      position: 'fixed', zIndex: 1400, width: W, left: Math.max(8, Math.min(r.left, vw - W - 8)), maxHeight: Math.max(220, above ? aboveRoom : below), overflowY: 'auto',
      ...(above ? { bottom: vh - r.top + 6 } : { top: r.bottom + 6 }),
    })
  }, [withTime])

  const openIt = () => {
    if (open || disabled) return
    const p = parse(value) ?? nowParts()
    setCursor({ y: p.y, m: p.m })
    setView('days')
    place()
    setOpen(true)
  }

  useEffect(() => {
    if (!open) return
    const down = (e: MouseEvent) => {
      const t = e.target as Node
      if (!box.current?.contains(t) && !pop.current?.contains(t)) setOpen(false)
    }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', down)
    document.addEventListener('keydown', key)
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    return () => {
      document.removeEventListener('mousedown', down)
      document.removeEventListener('keydown', key)
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
    }
  }, [open, place])

  const inRange = (iso: string) => !(min && iso < min.slice(0, 10)) && !(max && iso > max.slice(0, 10))
  const commit = (p: Parts | null) => onChange(p ? toValue(p, withTime) : '')

  const commitDraft = () => {
    if (draft === null) return
    if (!draft.trim()) commit(null)
    else {
      const p = parseTyped(draft, sel)
      if (p && inRange(ymdOf(p.y, p.m, p.d))) { commit(p); setCursor({ y: p.y, m: p.m }) }
    }
    setDraft(null)
  }

  const pickDay = (d: number) => {
    commit({ y: cursor.y, m: cursor.m, d, h: sel?.h ?? 0, min: sel?.min ?? 0 })
    if (!withTime) setOpen(false)
  }
  const setTime = (h: number, mi: number) => {
    const base = sel ?? nowParts()
    commit({ ...base, h, min: mi })
  }
  const shift = (months: number) => setCursor((c) => { const d = new Date(c.y, c.m + months, 1); return { y: d.getFullYear(), m: d.getMonth() } })
  const step = (dir: -1 | 1, big: boolean) => shift(dir * (view === 'years' ? 144 : big || view === 'months' ? 12 : 1))
  const goToday = () => {
    const n = nowParts()
    if (!inRange(ymdOf(n.y, n.m, n.d))) return
    commit(withTime ? n : { ...n, h: 0, min: 0 })
    setCursor({ y: n.y, m: n.m })
    if (!withTime) setOpen(false)
  }

  const today = nowParts()
  const navBtn = 'grid h-8 w-8 place-items-center rounded-lg text-taupe-deep transition hover:bg-gold-soft hover:text-gold-deep'
  const cell = 'grid place-items-center text-[0.82rem] transition disabled:cursor-not-allowed disabled:opacity-30'
  const yearStart = Math.floor(cursor.y / 12) * 12

  const days = () => {
    const first = new Date(cursor.y, cursor.m, 1).getDay()
    const count = new Date(cursor.y, cursor.m + 1, 0).getDate()
    const out = Array.from({ length: first }, (_, i) => <span key={`e${i}`} />)
    for (let d = 1; d <= count; d++) {
      const iso = ymdOf(cursor.y, cursor.m, d)
      const isSel = !!sel && ymdOf(sel.y, sel.m, sel.d) === iso
      const isToday = ymdOf(today.y, today.m, today.d) === iso
      out.push(
        <button key={d} type="button" disabled={!inRange(iso)} onClick={() => pickDay(d)} aria-pressed={isSel} aria-label={show({ y: cursor.y, m: cursor.m, d, h: 0, min: 0 }, false)}
          className={`${cell} relative mx-auto h-9 w-9 rounded-full ${isSel ? 'bg-espresso font-semibold text-[#f3e3c3] shadow-md' : isToday ? 'font-bold text-gold-deep hover:bg-gold-soft' : 'text-ink hover:bg-gold-soft hover:text-gold-deep'}`}>
          {d}
          {isToday && !isSel && <span className="absolute bottom-1 left-1/2 h-[2px] w-3.5 -translate-x-1/2 rounded-full bg-gold-deep" aria-hidden />}
        </button>,
      )
    }
    return out
  }

  const pickCell = (on: boolean, now: boolean) => `${cell} h-11 rounded-xl ${on ? 'bg-espresso font-semibold text-[#f3e3c3] shadow' : now ? 'font-semibold text-gold-deep ring-1 ring-gold/40 hover:bg-gold-soft' : 'text-ink hover:bg-gold-soft hover:text-gold-deep'}`
  const selCls = 'h-9 rounded-lg border border-line bg-white px-2 text-sm text-ink focus:border-gold-deep focus:outline-none'

  return (
    <div ref={box} className={`relative ${compact ? 'w-[10.5rem]' : 'w-full'} ${className}`}>
      <input
        type="text" inputMode="numeric" aria-label={ariaLabel} aria-haspopup="dialog" aria-expanded={open} disabled={disabled}
        placeholder={placeholder ?? (withTime ? 'Pick date & time' : 'Pick a date')}
        value={draft ?? (sel ? show(sel, withTime) : '')}
        onFocus={openIt} onClick={openIt}
        onChange={(e) => setDraft(e.target.value)} onBlur={commitDraft}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commitDraft(); setOpen(false) } else if (e.key === 'Tab') setOpen(false) }}
        className={`field cursor-pointer !pr-16 ${compact ? '!min-h-9 !py-1 text-xs' : ''} ${open ? '!border-gold-deep ring-2 ring-gold-deep/15' : ''}`}
      />
      <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-0.5">
        {sel && !disabled && (
          <button type="button" aria-label="Clear date" onClick={() => { commit(null); setDraft(null) }} className="grid h-6 w-6 place-items-center rounded-full text-taupe transition hover:bg-gold-soft hover:text-gold-deep"><X size={13} /></button>
        )}
        <button type="button" tabIndex={-1} aria-label="Open calendar" disabled={disabled} onClick={() => (open ? setOpen(false) : openIt())} className="grid h-7 w-7 place-items-center rounded-lg text-gold-deep transition hover:bg-gold-soft"><CalendarDays size={15} /></button>
      </div>

      {open && createPortal(
        <div ref={pop} role="dialog" aria-label={ariaLabel ?? 'Choose date'} style={pos}
          className="dp-pop rounded-2xl border border-line bg-white p-3.5 shadow-[0_24px_60px_-20px_rgba(29,20,22,.45)]">
          <div className="mb-3 flex items-center justify-between gap-1">
            <div className="flex">
              <button type="button" className={navBtn} aria-label={view === 'years' ? 'Earlier years' : 'Previous year'} onClick={() => step(-1, true)}><ChevronsLeft size={16} /></button>
              {view === 'days' && <button type="button" className={navBtn} aria-label="Previous month" onClick={() => step(-1, false)}><ChevronLeft size={16} /></button>}
            </div>
            <div className="flex items-baseline gap-1.5 font-serif text-[1.05rem] text-espresso">
              {view === 'days' && <>
                <button type="button" className="rounded-md px-1 hover:text-gold-deep" onClick={() => setView('months')}>{MONTHS[cursor.m]}</button>
                <button type="button" className="rounded-md px-1 text-gold-deep hover:underline" onClick={() => setView('years')}>{cursor.y}</button>
              </>}
              {view === 'months' && <button type="button" className="rounded-md px-1 hover:text-gold-deep" onClick={() => setView('years')}>{cursor.y}</button>}
              {view === 'years' && <span>{yearStart} – {yearStart + 11}</span>}
            </div>
            <div className="flex">
              {view === 'days' && <button type="button" className={navBtn} aria-label="Next month" onClick={() => step(1, false)}><ChevronRight size={16} /></button>}
              <button type="button" className={navBtn} aria-label={view === 'years' ? 'Later years' : 'Next year'} onClick={() => step(1, true)}><ChevronsRight size={16} /></button>
            </div>
          </div>

          {view === 'days' && <>
            <div className="mb-1 grid grid-cols-7 border-b border-line/70 pb-1.5">
              {DAYS.map((d) => <span key={d} className="text-center text-[0.62rem] font-semibold uppercase tracking-[0.14em] text-taupe">{d}</span>)}
            </div>
            <div className="grid grid-cols-7 gap-y-0.5 pt-1">{days()}</div>
          </>}
          {view === 'months' && (
            <div className="grid grid-cols-3 gap-2">
              {MONTHS.map((name, i) => (
                <button key={name} type="button" className={pickCell(i === cursor.m, i === today.m && cursor.y === today.y)} onClick={() => { setCursor((c) => ({ ...c, m: i })); setView('days') }}>{name.slice(0, 3)}</button>
              ))}
            </div>
          )}
          {view === 'years' && (
            <div className="grid grid-cols-3 gap-2">
              {Array.from({ length: 12 }, (_, i) => yearStart + i).map((y) => (
                <button key={y} type="button" className={pickCell(y === cursor.y, y === today.y)} onClick={() => { setCursor((c) => ({ ...c, y })); setView('months') }}>{y}</button>
              ))}
            </div>
          )}

          {withTime && view === 'days' && (
            <div className="mt-3 flex items-center gap-2 border-t border-line/70 pt-3">
              <span className="mr-auto text-[0.62rem] font-semibold uppercase tracking-[0.16em] text-taupe">Time</span>
              <select aria-label="Hour" className={selCls} value={((sel?.h ?? 0) + 11) % 12 + 1} onChange={(e) => { const h12 = +e.target.value % 12; setTime(h12 + ((sel?.h ?? 0) >= 12 ? 12 : 0), sel?.min ?? 0) }}>
                {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => <option key={h} value={h}>{h}</option>)}
              </select>
              <span className="text-taupe">:</span>
              <select aria-label="Minute" className={selCls} value={sel?.min ?? 0} onChange={(e) => setTime(sel?.h ?? 0, +e.target.value)}>
                {Array.from({ length: 60 }, (_, i) => i).map((mi) => <option key={mi} value={mi}>{pad(mi)}</option>)}
              </select>
              <div className="seg !p-0.5" role="group" aria-label="AM or PM">
                {(['am', 'pm'] as const).map((ap) => {
                  const h = sel?.h ?? 0
                  const on = (h < 12) === (ap === 'am')
                  return <button key={ap} type="button" aria-pressed={on} className="!h-8 !px-2.5 text-xs uppercase" onClick={() => setTime(ap === 'am' ? h % 12 : (h % 12) + 12, sel?.min ?? 0)}>{ap}</button>
                })}
              </div>
            </div>
          )}

          <div className="mt-3 flex items-center justify-between border-t border-line/70 pt-2.5">
            <button type="button" className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-gold-deep transition hover:bg-gold-soft" onClick={goToday}>{withTime ? 'Now' : 'Today'}</button>
            <div className="flex gap-1.5">
              {sel && <button type="button" className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-taupe-deep transition hover:bg-gold-soft" onClick={() => { commit(null); setOpen(false) }}>Clear</button>}
              {withTime && <button type="button" className="rounded-lg bg-espresso px-3.5 py-1.5 text-xs font-semibold text-[#f3e3c3] shadow transition hover:bg-ink" onClick={() => setOpen(false)}>Done</button>}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  )
}
