import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { AlertTriangle, ArrowLeft, ArrowRight, Boxes, ChevronDown, ClipboardCheck, History, Minus, Package, Plus, Save, Search, SlidersHorizontal } from 'lucide-react'
import { api, apiList } from '../lib/api'
import { useList, type Doc } from '../lib/hooks'
import { useAuth } from '../lib/auth'
import { errMsg, fmtDate } from '../lib/util'
import { Badge, ErrorBox, Field, IconButton, PageHeader, Section, Spinner, StatStrip, useToast } from '../components/ui'
import { Select } from '../components/Select'
import { DataTable, type TableColumn } from '../components/DataTable'

interface Variant { id: string; sku: string; size?: string; color?: string; stock: number; reserved: number }
interface Product { name: string; sku: string; variants: Variant[]; lowStockThreshold: number; status: string; images?: { url: string }[] }
interface Movement { id: string; variantId: string; delta: number; reason: string; orderId?: string; actor?: string; createdAt: number }

const vname = (v: Variant) => [v.size, v.color].filter(Boolean).join(' / ') || 'Default'
const avail = (v: Variant) => v.stock - v.reserved
type Level = 'out' | 'low' | 'ok'
const levelOf = (v: Variant, threshold: number): Level => (avail(v) <= 0 ? 'out' : avail(v) <= threshold ? 'low' : 'ok')

/** Sizes in wearing order (XS → 5XL), anything unknown after them in the order first seen. */
const SIZE_ORDER = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '2XL', 'XXXL', '3XL', '4XL', '5XL', 'FREE', 'FREE SIZE']
const sizeRank = (s: string) => { const i = SIZE_ORDER.indexOf(s.trim().toUpperCase()); return i < 0 ? 100 : i }

interface Summary { p: Doc<Product>; total: number; held: number; out: number; low: number }
const summarise = (p: Doc<Product>): Summary => ({
  p,
  total: p.variants.reduce((n, v) => n + Math.max(0, avail(v)), 0),
  held: p.variants.reduce((n, v) => n + v.reserved, 0),
  out: p.variants.filter((v) => levelOf(v, p.lowStockThreshold) === 'out').length,
  low: p.variants.filter((v) => levelOf(v, p.lowStockThreshold) === 'low').length,
})

const CELL: Record<Level, string> = {
  out: 'border-red-200 bg-[#fbeeec] text-danger hover:border-danger/50',
  low: 'border-amber-200 bg-amber-50 text-[#9a6a1f] hover:border-amber-400',
  ok: 'border-line bg-white text-ink hover:border-gold/60',
}

/**
 * Size × colour stock grid for one product. By default each number opens the adjust form for that variant;
 * with `onPick` it selects the variant instead (the adjust page), highlighting `selected`.
 */
function StockGrid({ p, writable, selected, onPick }: { p: Doc<Product>; writable: boolean; selected?: string; onPick?(v: Variant): void }) {
  const nav = useNavigate()
  const sizes = [...new Set(p.variants.map((v) => v.size || ''))].sort((a, b) => sizeRank(a) - sizeRank(b))
  const colors = [...new Set(p.variants.map((v) => v.color || ''))]
  const find = (s: string, c: string) => p.variants.find((v) => (v.size || '') === s && (v.color || '') === c)
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-max border-separate border-spacing-1.5 text-sm">
        <thead>
          <tr>
            <th className="w-36 text-left text-[0.62rem] font-semibold uppercase tracking-[0.16em] text-taupe">{colors.some(Boolean) ? 'Colour' : ''}</th>
            {sizes.map((s) => <th key={s} className="min-w-[4.5rem] text-center text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-taupe-deep">{s || 'One size'}</th>)}
          </tr>
        </thead>
        <tbody>
          {colors.map((c) => (
            <tr key={c}>
              <th className="pr-2 text-left font-medium text-espresso">{c || 'Stock'}</th>
              {sizes.map((s) => {
                const v = find(s, c)
                if (!v) return <td key={s} className="text-center text-taupe">—</td>
                const lv = levelOf(v, p.lowStockThreshold)
                const tip = `${vname(v)} · ${v.sku}\nOn hand ${v.stock}${v.reserved ? ` · ${v.reserved} held in checkouts` : ''}${writable ? (onPick ? '\nClick to choose' : '\nClick to adjust') : ''}`
                const on = selected === v.id
                return (
                  <td key={s}>
                    <button type="button" title={tip} disabled={!writable} aria-pressed={onPick ? on : undefined}
                      onClick={() => (onPick ? onPick(v) : nav(`/inventory/${p.id}/adjust?v=${encodeURIComponent(v.id)}`))}
                      className={`flex h-12 w-full flex-col items-center justify-center rounded-xl border font-semibold tabular-nums transition disabled:cursor-default ${on ? '!border-transparent !bg-espresso !text-[#f3e3c3] shadow-md ring-2 ring-gold/40' : CELL[lv]}`}>
                      <span className="text-base leading-none">{Math.max(0, avail(v))}</span>
                      {lv === 'out' ? <span className="mt-0.5 text-[0.6rem] font-medium uppercase tracking-wide">Sold out</span>
                        : v.reserved > 0 ? <span className="mt-0.5 text-[0.6rem] font-medium text-taupe-deep">+{v.reserved} held</span> : null}
                    </button>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

type Filter = 'all' | 'low' | 'out'
const PAGE = 20

const histCols: TableColumn<Movement>[] = [
  { id: 'when', name: 'When', sortable: true, selector: (m) => m.createdAt, grow: 1.4, minWidth: '160px', cell: (m) => fmtDate(m.createdAt) },
  { name: 'Change', sortable: true, selector: (m) => m.delta, minWidth: '110px', cell: (m) => <span><b className={m.delta < 0 ? 'text-danger' : 'text-ok'}>{m.delta > 0 ? '+' : ''}{m.delta}</b> <span className="text-xs text-taupe-deep">{m.variantId}</span></span> },
  { name: 'Reason', grow: 2, minWidth: '160px', wrap: true, cell: (m) => <span>{m.reason}{m.orderId && ` · ${m.orderId}`}</span> },
]

/* ============================== list ============================== */
export default function InventoryPage() {
  const { can } = useAuth()
  const writable = can('inventory:write')
  const { data, loading, error } = useList<Product>('/api/admin/products', { limit: 2000 })
  const [filter, setFilter] = useState<Filter>('all')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<Set<string>>(new Set())
  const [shown, setShown] = useState(PAGE)

  const all = useMemo(() => data.filter((p) => p.status !== 'archived' && p.variants?.length).map(summarise), [data])
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return all
      .filter((s) => filter === 'all' || (filter === 'out' ? s.out > 0 : s.low + s.out > 0))
      .filter((s) => !needle || `${s.p.name} ${s.p.sku} ${s.p.variants.map((v) => `${v.sku} ${v.size ?? ''} ${v.color ?? ''}`).join(' ')}`.toLowerCase().includes(needle))
      // Products that need attention first, then by name.
      .sort((a, b) => Number(b.out > 0) - Number(a.out > 0) || Number(b.low > 0) - Number(a.low > 0) || a.p.name.localeCompare(b.p.name))
  }, [all, filter, q])
  useEffect(() => setShown(PAGE), [filter, q])

  // While filtering for problems or searching, open every product so the highlighted sizes are visible straight away.
  const isOpen = (id: string) => filter !== 'all' || !!q.trim() || open.has(id)
  const toggle = (id: string) => setOpen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })

  const variants = all.flatMap((s) => s.p.variants.map((v) => ({ v, t: s.p.lowStockThreshold })))
  const held = all.reduce((n, s) => n + s.held, 0)
  const chips: { k: Filter; label: string; n: number }[] = [
    { k: 'all', label: 'All products', n: all.length },
    { k: 'low', label: 'Needs restock', n: all.filter((s) => s.low + s.out > 0).length },
    { k: 'out', label: 'Has sold-out sizes', n: all.filter((s) => s.out > 0).length },
  ]

  return (
    <div>
      <PageHeader title="Inventory" subtitle="Stock for every product, size and colour. Open a product to see its sizes, and click a number to add or remove stock. Every change is logged." />
      {error && <ErrorBox message={error} />}
      {!loading && (
        <StatStrip stats={[
          { label: 'Pieces in stock', value: all.reduce((n, s) => n + s.total, 0).toLocaleString('en-IN'), hint: `${all.length} products`, tone: 'ok' },
          { label: 'Running low', value: variants.filter((x) => levelOf(x.v, x.t) === 'low').length, hint: 'Sizes · tap to show', tone: 'warn', active: filter === 'low', onClick: () => setFilter(filter === 'low' ? 'all' : 'low') },
          { label: 'Sold out', value: variants.filter((x) => levelOf(x.v, x.t) === 'out').length, hint: 'Sizes · tap to show', tone: 'bad', active: filter === 'out', onClick: () => setFilter(filter === 'out' ? 'all' : 'out') },
          { label: 'In open checkouts', value: held, hint: 'Reserved until paid' },
        ]} />
      )}

      <div className="card mb-4 flex flex-wrap items-center gap-3 !py-3">
        <label className="relative min-w-[14rem] flex-1 sm:max-w-sm">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-taupe" />
          <input className="field !pl-10" placeholder="Search product, SKU, size or colour" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search inventory" />
        </label>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Show">
          {chips.map((c) => (
            <button key={c.k} type="button" role="radio" aria-checked={filter === c.k} onClick={() => setFilter(c.k)}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${filter === c.k ? 'border-transparent bg-espresso text-ivory shadow-sm' : 'border-line bg-white text-taupe-deep hover:border-gold hover:text-espresso'}`}>
              {c.label} <span className="ml-1 tabular-nums opacity-70">{c.n}</span>
            </button>
          ))}
        </div>
        <span className="ml-auto text-xs text-taupe-deep">{rows.length} {rows.length === 1 ? 'product' : 'products'}</span>
      </div>

      {loading ? <Spinner /> : rows.length === 0 ? (
        <div className="card py-12 text-center text-sm text-taupe-deep">{filter === 'low' ? 'Nothing needs restocking.' : filter === 'out' ? 'No sizes are sold out.' : q ? 'No products match your search.' : 'Add products with sizes or colours to track stock here.'}</div>
      ) : (
        <ul className="space-y-3">
          {rows.slice(0, shown).map(({ p, total, out, low, held: h }) => {
            const expanded = isOpen(p.id)
            return (
              <li key={p.id} className="card !p-0 overflow-hidden">
                <div role="button" tabIndex={0} aria-expanded={expanded} onClick={() => toggle(p.id)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), toggle(p.id))}
                  className="flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 transition hover:bg-[#fcf7f4] sm:px-5">
                  {p.images?.[0]?.url ? <img src={p.images[0].url} alt="" className="h-14 w-11 shrink-0 rounded-lg object-cover" /> : <div className="h-14 w-11 shrink-0 rounded-lg bg-cream" />}
                  <div className="min-w-0 flex-1 basis-48">
                    <p className="truncate font-medium text-espresso">{p.name}</p>
                    <p className="truncate text-xs text-taupe-deep">{p.sku} · {p.variants.length} {p.variants.length === 1 ? 'option' : 'sizes & colours'}{p.status !== 'published' && ` · ${p.status}`}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {out > 0 && <Badge tone="bad">{out} sold out</Badge>}
                    {low > 0 && <Badge tone="warn">{low} low</Badge>}
                    {out + low === 0 && <Badge tone="ok">All in stock</Badge>}
                  </div>
                  <div className="w-24 text-right">
                    <p className="font-serif text-2xl leading-none text-espresso tabular-nums">{total}</p>
                    <p className="mt-1 text-[0.62rem] uppercase tracking-[0.14em] text-taupe-deep">in stock</p>
                  </div>
                  <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                    <IconButton label="Stock history" to={`/inventory/${p.id}/history`}><History size={15} /></IconButton>
                    {writable && <IconButton label="Adjust stock" tone="brand" to={`/inventory/${p.id}/adjust`}><SlidersHorizontal size={15} /></IconButton>}
                  </div>
                  <ChevronDown size={18} className={`shrink-0 text-taupe transition-transform ${expanded ? 'rotate-180' : ''}`} aria-hidden />
                </div>
                {expanded && (
                  <div className="border-t border-line bg-[#fdfaf8] px-3 py-3 sm:px-4">
                    <StockGrid p={p} writable={writable} />
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 px-1.5 text-[0.7rem] text-taupe-deep">
                      <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm border border-red-200 bg-[#fbeeec]" />Sold out</span>
                      <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm border border-amber-200 bg-amber-50" />Low (≤ {p.lowStockThreshold})</span>
                      {h > 0 && <span>{h} reserved in open checkouts, released if not paid</span>}
                      {writable && <span className="ml-auto">Click a number to add or remove stock</span>}
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {rows.length > shown && <div className="mt-4 text-center"><button type="button" className="btn" onClick={() => setShown((n) => n + PAGE)}>Show more ({rows.length - shown} left)</button></div>}
    </div>
  )
}

function useProduct(pid?: string) {
  const [p, setP] = useState<Doc<Product> | null>(null)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    api<Doc<Product>>(`/api/admin/products/${pid}`).then(setP).catch((e) => setErr(errMsg(e)))
  }, [pid])
  return { p, err }
}

const back = <Link to="/inventory" className="link inline-flex items-center gap-1 text-sm"><ArrowLeft size={14} />Inventory</Link>

type Mode = 'add' | 'remove' | 'set'
const MODES: { k: Mode; title: string; text: string; icon: typeof Plus; reasons: string[] }[] = [
  { k: 'add', title: 'Add stock', text: 'New pieces arrived or came back', icon: Plus, reasons: ['New delivery', 'Returned by customer', 'Found during stock count'] },
  { k: 'remove', title: 'Remove stock', text: 'Pieces damaged, lost or sold elsewhere', icon: Minus, reasons: ['Damaged', 'Sold in store / offline', 'Lost or missing', 'Given as gift or sample'] },
  { k: 'set', title: 'Set exact count', text: 'You counted and want to correct it', icon: ClipboardCheck, reasons: ['Stock count correction'] },
]

/* ============================== adjust (page) ============================== */
export function InventoryAdjustPage() {
  const { pid } = useParams()
  const [sp] = useSearchParams()
  const nav = useNavigate()
  const toast = useToast()
  const { p, err } = useProduct(pid)
  const [vid, setVid] = useState(sp.get('v') ?? '')
  const [mode, setMode] = useState<Mode>('add')
  const [qty, setQty] = useState('')
  const [reason, setReason] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  if (err) return <div>{back}<div className="mt-4"><ErrorBox message={err} /></div></div>
  if (!p) return <Spinner />
  const v = p.variants.find((x) => x.id === vid) ?? p.variants[0]
  if (!v) return <div>{back}<div className="mt-4"><ErrorBox message="This product has no sizes or colours to track." /></div></div>

  const m = MODES.find((x) => x.k === mode)!
  const n = Math.max(0, Math.trunc(Number(qty)) || 0)
  const d = mode === 'add' ? n : mode === 'remove' ? -n : (qty === '' ? 0 : n - v.stock)
  const after = v.stock + d
  const label = [v.color, v.size && `size ${v.size}`].filter(Boolean).join(', ') || 'this product'
  const pieces = (x: number) => `${x} ${Math.abs(x) === 1 ? 'piece' : 'pieces'}`
  const problem = qty === '' ? '' : mode !== 'set' && n === 0 ? 'Enter how many pieces.'
    : d === 0 ? `That is already the current count (${pieces(v.stock)}).`
    : after < 0 ? `You can remove at most ${pieces(v.stock)}.`
    : after < v.reserved ? `${pieces(v.reserved)} are reserved by customers who are paying right now, so at least ${v.reserved} must stay.` : ''
  const pick = (k: Mode) => { setMode(k); setQty(''); setReason(MODES.find((x) => x.k === k)!.reasons[0]) }
  const bump = (by: number) => setQty(String(Math.max(0, (Math.trunc(Number(qty)) || 0) + by)))

  async function submit() {
    if (qty === '' || problem) return toast(problem || 'Enter how many pieces.', 'error')
    const why = [reason || m.reasons[0], note.trim()].filter(Boolean).join(' — ')
    setBusy(true)
    try {
      await api('/api/admin/inventory', { method: 'POST', body: JSON.stringify({ productId: p!.id, variantId: v.id, delta: d, reason: why }) })
      toast(`${p!.name} (${label}) now has ${pieces(after)}`); nav('/inventory')
    } catch (e) { toast(errMsg(e), 'error'); setBusy(false) }
  }

  const cta = qty === '' || problem ? 'Save' : mode === 'add' ? `Add ${pieces(n)}` : mode === 'remove' ? `Remove ${pieces(n)}` : `Set to ${pieces(n)}`

  return (
    <form onSubmit={(e) => { e.preventDefault(); void submit() }}>
      <PageHeader sticky title="Update stock" subtitle={p.name} back={back}
        actions={<><Link to="/inventory" className="btn">Cancel</Link><button className="btn btn-solid" disabled={busy || qty === '' || !!problem}><Save size={15} />{busy ? 'Saving…' : cta}</button></>} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="min-w-0 space-y-6">
          <Section title="Which size and colour?" hint="Tap the one you want to change. The number is how many are in stock now." icon={Package} tone="sky">
            <StockGrid p={p} writable selected={v.id} onPick={(x) => { setVid(x.id); setQty('') }} />
            <p className="mt-3 text-sm text-taupe-deep">Selected: <b className="text-espresso">{label}</b> <span className="text-xs">· {v.sku}</span></p>
          </Section>

          <Section title="What happened?" icon={SlidersHorizontal} tone="emerald">
            <div className="grid gap-2.5 sm:grid-cols-3" role="radiogroup" aria-label="Type of change">
              {MODES.map((x) => (
                <button key={x.k} type="button" role="radio" aria-checked={mode === x.k} onClick={() => pick(x.k)}
                  className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition ${mode === x.k ? 'border-transparent bg-espresso text-ivory shadow-md' : 'border-line bg-white hover:border-gold/60'}`}>
                  <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${mode === x.k ? 'bg-white/15 text-[#f3e3c3]' : 'bg-gold-soft text-gold-deep'}`}><x.icon size={17} /></span>
                  <span><span className="block font-semibold">{x.title}</span><span className={`block text-xs ${mode === x.k ? 'text-ivory/70' : 'text-taupe-deep'}`}>{x.text}</span></span>
                </button>
              ))}
            </div>
          </Section>

          <Section title={mode === 'set' ? 'How many are there now?' : mode === 'add' ? 'How many are you adding?' : 'How many are you removing?'} icon={Boxes} tone="amber" className="space-y-5">
            <div className="flex flex-wrap items-center gap-3">
              {/* Plain text input (digits only): no browser spinner, and scrolling the page never changes the number. */}
              <div className="inline-flex h-12 items-stretch overflow-hidden rounded-xl border border-[#ddd0d3] bg-white transition focus-within:border-gold-deep focus-within:shadow-[0_0_0_4px_rgba(125,47,72,.16)]">
                <button type="button" onClick={() => bump(-1)} disabled={n === 0} aria-label="One less"
                  className="grid w-11 place-items-center text-taupe-deep transition hover:bg-[#faf5f1] hover:text-espresso disabled:opacity-35"><Minus size={17} /></button>
                <input type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="off" value={qty} placeholder="0" aria-label="Number of pieces" autoFocus
                  onChange={(e) => setQty(e.target.value.replace(/[^0-9]/g, '').slice(0, 5))}
                  onKeyDown={(e) => { if (e.key === 'ArrowUp') { e.preventDefault(); bump(1) } else if (e.key === 'ArrowDown') { e.preventDefault(); bump(-1) } }}
                  className="w-20 border-x border-[#efe6e1] bg-transparent text-center text-xl font-semibold tabular-nums text-espresso outline-none placeholder:text-[#c9bcc0]" />
                <button type="button" onClick={() => bump(1)} aria-label="One more"
                  className="grid w-11 place-items-center text-taupe-deep transition hover:bg-[#faf5f1] hover:text-espresso"><Plus size={17} /></button>
              </div>
              <span className="text-sm text-taupe-deep">pieces</span>
              {mode !== 'set' && (
                <div className="flex flex-wrap items-center gap-1.5 sm:ml-2">
                  <span className="mr-0.5 text-xs text-taupe">Quick add</span>
                  {[5, 10, 20].map((x) => <button type="button" key={x} className="rounded-full border border-line bg-white px-3 py-1.5 text-xs font-semibold text-taupe-deep transition hover:border-gold hover:text-espresso" onClick={() => bump(x)}>+{x}</button>)}
                </div>
              )}
            </div>
            {problem && <p className="flex items-start gap-2 rounded-xl border border-danger/25 bg-[#fbeeec] p-3 text-sm text-danger"><AlertTriangle size={16} className="mt-0.5 shrink-0" />{problem}</p>}
            <div>
              <span className="label">Reason</span>
              <div className="flex flex-wrap gap-1.5">
                {m.reasons.map((r) => (
                  <button type="button" key={r} onClick={() => setReason(r)}
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${(reason || m.reasons[0]) === r ? 'border-transparent bg-espresso text-ivory' : 'border-line bg-white text-taupe-deep hover:border-gold hover:text-espresso'}`}>{r}</button>
                ))}
              </div>
            </div>
            <Field label="Note (optional)" hint="e.g. supplier invoice number. Saved in the stock history."><input className="field" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} /></Field>
          </Section>
        </div>

        <aside className="card h-fit space-y-4 lg:sticky lg:top-28">
          <p className="card-title">What will change</p>
          <div className="flex items-center justify-around rounded-2xl bg-ivory py-5 text-center">
            <div><p className="eyebrow !text-[0.58rem]">In stock now</p><p className="font-serif text-4xl tabular-nums">{v.stock}</p></div>
            <ArrowRight size={22} className="text-champagne" />
            <div><p className="eyebrow !text-[0.58rem]">After saving</p><p className={`font-serif text-4xl tabular-nums ${problem ? 'text-danger' : d > 0 ? 'text-ok' : d < 0 ? 'text-gold-deep' : ''}`}>{qty === '' ? '—' : Math.max(0, after)}</p></div>
          </div>
          <p className="text-sm leading-relaxed text-ink">
            {qty === '' || problem
              ? <>Choose what happened and enter the number of pieces for <b>{label}</b>.</>
              : <><b>{p.name}</b> in <b>{label}</b> will go from <b>{pieces(v.stock)}</b> to <b>{pieces(after)}</b> ({d > 0 ? `+${d}` : d}).</>}
          </p>
          {v.reserved > 0 && <p className="rounded-xl bg-amber-50 p-3 text-xs text-[#9a6a1f]">{pieces(v.reserved)} reserved by customers checking out right now.</p>}
          <button className="btn btn-solid w-full" disabled={busy || qty === '' || !!problem}><Save size={15} />{busy ? 'Saving…' : cta}</button>
          <Link to={`/inventory/${p.id}/history`} className="link inline-flex items-center gap-1 text-sm"><History size={14} />See past changes</Link>
        </aside>
      </div>
    </form>
  )
}

/* ============================== history (page) ============================== */
export function InventoryHistoryPage() {
  const { pid } = useParams()
  const { p, err } = useProduct(pid)
  const [items, setItems] = useState<Movement[] | null>(null)
  const [variant, setVariant] = useState('all')
  const [qErr, setQErr] = useState<string | null>(null)

  useEffect(() => {
    apiList<Movement>('/api/admin/inventory/movements', { productId: pid, limit: 100 })
      .then((r) => setItems(r.results)).catch((e) => setQErr(errMsg(e)))
  }, [pid])

  if (err) return <div>{back}<div className="mt-4"><ErrorBox message={err} /></div></div>
  const rows = (items ?? []).filter((m) => variant === 'all' || m.variantId === variant)
  return (
    <div>
      <PageHeader title="Stock history" subtitle={p?.name} back={back}
        actions={p && <Link to={`/inventory/${p.id}/adjust`} className="btn btn-solid"><SlidersHorizontal size={15} />Adjust stock</Link>} />
      {qErr && <ErrorBox message={qErr} />}
      <DataTable<Movement> columns={histCols} data={rows} loading={!items} perPage={10} defaultSortFieldId="when" empty="No movements recorded."
        filters={p && <Select width="16rem" label="Filter by variant" value={variant} onChange={setVariant} options={[{ value: 'all', label: 'All Variants' }, ...p.variants.map((x) => ({ value: x.id, label: vname(x) }))]} />} />
    </div>
  )
}
