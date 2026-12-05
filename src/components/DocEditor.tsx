import { useEffect, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, Save } from 'lucide-react'
import { api } from '../lib/api'
import { errMsg } from '../lib/util'
import { useAuth } from '../lib/auth'
import type { Permission } from '../lib/permissions'
import { ErrorBox, PageHeader, Spinner, useToast } from './ui'
import { Tip } from './Tip'

/** Loads one settings-style document, hands the editable draft to `children`, and saves the whole document. */
export function DocEditor<T extends object>({ endpoint, title, subtitle, permission, defaults, children }: {
  endpoint: string; title: string; subtitle?: string; permission: Permission; defaults: T
  children(draft: T, set: <K extends keyof T>(k: K, v: T[K]) => void): ReactNode
}) {
  const { can } = useAuth()
  const toast = useToast()
  const [draft, setDraft] = useState<T | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api<Partial<T>>(endpoint).then((d) => setDraft({ ...defaults, ...d })).catch((e) => setErr(errMsg(e)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endpoint])

  if (err) return <ErrorBox message={err} />
  if (!draft) return <Spinner />
  const writable = can(permission)
  const set = <K extends keyof T>(k: K, v: T[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d))

  async function save() {
    setBusy(true)
    try {
      await api(endpoint, { method: 'PUT', body: JSON.stringify(draft) })
      toast('Saved')
    } catch (e) { toast(errMsg(e), 'error') } finally { setBusy(false) }
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); void save() }}>
      <PageHeader sticky title={title} subtitle={subtitle} actions={writable ? <button className="btn btn-solid" disabled={busy}><Save size={15} />{busy ? 'Saving…' : 'Save changes'}</button> : undefined} />
      {!writable && <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">Read only for your role.</p>}
      <fieldset disabled={!writable} className="space-y-6">{children(draft, set)}</fieldset>
    </form>
  )
}

/** Editable list of objects with add / remove, and move up / down when `reorder` is set. */
export function RepeatList<T>({ items, onChange, blank, max, addLabel, render, reorder = false, itemLabel }: {
  items: T[]; onChange(next: T[]): void; blank: T; max?: number; addLabel: string; render(item: T, patch: (p: Partial<T>) => void, i: number): ReactNode
  reorder?: boolean
  /** Heading for each entry, e.g. (i) => `Slide ${i + 1}`. */
  itemLabel?(i: number): string
}) {
  const move = (i: number, d: -1 | 1) => { const next = [...items]; [next[i], next[i + d]] = [next[i + d], next[i]]; onChange(next) }
  return (
    <div className="space-y-3">
      {items.map((it, i) => (
        <div key={i} className="relative rounded-xl border border-line bg-ivory/70 p-4">
          {(itemLabel || reorder) && (
            <div className="mb-3 flex items-center justify-between gap-2">
              {itemLabel && <p className="text-[0.66rem] font-semibold uppercase tracking-[0.18em] text-gold-deep">{itemLabel(i)}</p>}
              {reorder && items.length > 1 && (
                <div className="ml-auto flex gap-1">
                  <Tip title="Move up" wrap><button type="button" aria-label="Move up" className="grid h-8 w-8 place-items-center rounded-lg border border-line bg-white text-taupe-deep transition hover:bg-gold-soft hover:text-gold-deep disabled:opacity-30" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={14} /></button></Tip>
                  <Tip title="Move down" wrap><button type="button" aria-label="Move down" className="grid h-8 w-8 place-items-center rounded-lg border border-line bg-white text-taupe-deep transition hover:bg-gold-soft hover:text-gold-deep disabled:opacity-30" disabled={i === items.length - 1} onClick={() => move(i, 1)}><ArrowDown size={14} /></button></Tip>
                </div>
              )}
            </div>
          )}
          {render(it, (p) => onChange(items.map((x, k) => (k === i ? { ...x, ...p } : x))), i)}
          <button type="button" className="btn btn-sm btn-danger mt-3" onClick={() => onChange(items.filter((_, k) => k !== i))}>Remove</button>
        </div>
      ))}
      {(max == null || items.length < max) && <button type="button" className="btn btn-sm" onClick={() => onChange([...items, blank])}>+ {addLabel}</button>}
    </div>
  )
}
