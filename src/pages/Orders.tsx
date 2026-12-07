import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, apiList } from '../lib/api'
import { useAuth } from '../lib/auth'
import { errMsg, fmtDate, formatINR } from '../lib/util'
import { ArrowLeft, Check, Copy, Eye, Mail, Phone, RotateCcw, User, XCircle } from 'lucide-react'
import { Badge, ErrorBox, Field, IconButton, Meta, PageHeader, Spinner, StatStrip, Tabs, useConfirm, useToast } from '../components/ui'
import { DataTable, type TableColumn } from '../components/DataTable'
import { Select, cap } from '../components/Select'

export interface OrderItem { productId: string; variantId: string; name: string; sku: string; image?: string; size?: string; color?: string; quantity: number; unitPrice: number; lineTotal: number }
export interface Order {
  id: string; userId: string; email: string; phone: string
  shippingAddress: { fullName: string; phone: string; line1: string; line2?: string; city: string; state: string; pincode: string }
  items: OrderItem[]; subtotal: number; discount: number; couponCode?: string; shipping: number; taxIncluded: number; total: number
  paymentMode: 'test' | 'live'; paymentStatus: string; fulfillmentStatus: string
  providerOrderId?: string; providerPaymentId?: string; paidAt?: number | null
  tracking?: { carrier: string; trackingNumber: string; url?: string; shippedAt: number }
  refund?: { id: string; amount: number; status: string; at: number; reason?: string }
  notes?: { text: string; by: string; at: number }[]; isDemo?: boolean; cancelReason?: string; createdAt: number
}

// Mirrors the server's transition table (the server is authoritative and re-validates).
const NEXT: Record<string, string[]> = {
  awaiting_payment: ['cancelled'], processing: ['packed', 'cancelled'], packed: ['shipped', 'cancelled'], shipped: ['delivered'], delivered: [], cancelled: [],
}
const payTone = (s: string) => (s === 'paid' ? 'ok' : s === 'failed' || s === 'refund_pending' ? 'bad' : s === 'refunded' ? 'neutral' : 'warn') as 'ok' | 'bad' | 'neutral' | 'warn'
const label = (s: string) => s.replace(/_/g, ' ')

const STEPS = ['awaiting_payment', 'processing', 'packed', 'shipped', 'delivered']

function Stepper({ status }: { status: string }) {
  if (status === 'cancelled') return <p className="mb-6 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-danger">This order was cancelled.</p>
  const at = STEPS.indexOf(status)
  return (
    <ol className="card mb-6 flex items-center !py-5" aria-label="Fulfilment progress">
      {STEPS.map((st, i) => (
        <li key={st} className="flex flex-1 items-center last:flex-none">
          <div className="flex flex-col items-center gap-1.5">
            <span className={`stepper-dot grid h-8 w-8 place-items-center rounded-full text-xs font-bold ${i < at ? 'bg-espresso text-[#e8cf9e]' : i === at ? 'bg-gold-deep text-white ring-4 ring-gold-soft' : 'bg-stone-100 text-taupe'}`}>{i < at ? <Check size={15} /> : i + 1}</span>
            <span className={`text-center text-[0.62rem] font-medium capitalize leading-tight sm:text-[0.7rem] ${i === at ? 'block' : 'hidden sm:block'} ${i <= at ? 'text-ink' : 'text-taupe'}`}>{label(st)}</span>
          </div>
          {i < STEPS.length - 1 && <span className={`mx-1 mb-5 h-0.5 flex-1 rounded sm:mx-2 ${i < at ? 'bg-champagne' : 'bg-stone-200'}`} />}
        </li>
      ))}
    </ol>
  )
}

export function OrdersPage() {
  const [max, setMax] = useState(100)
  const [rows, setRows] = useState<Order[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const nav = useNavigate()
  const [pay, setPay] = useState('all')
  const [ful, setFul] = useState('all')

  useEffect(() => {
    let live = true
    apiList<Order>('/api/admin/orders', { limit: max })
      .then((r) => live && setRows(r.results))
      .catch((e) => live && setErr(errMsg(e)))
    return () => { live = false }
  }, [max])

  const filtered = useMemo(() => (rows ?? []).filter((o) => (pay === 'all' || o.paymentStatus === pay) && (ful === 'all' || o.fulfillmentStatus === ful)), [rows, pay, ful])

  const columns: TableColumn<Order>[] = [
    { id: 'id', name: 'Order', sortable: true, selector: (o) => o.id, grow: 1.6, minWidth: '170px', cell: (o) => <span className="flex flex-wrap items-center gap-1.5"><Link className="link" to={`/orders/${o.id}`}>{o.id}</Link>{o.isDemo && <Badge>demo</Badge>}{o.paymentMode === 'test' && <Badge tone="warn">test</Badge>}</span> },
    { id: 'placed', name: 'Placed', sortable: true, selector: (o) => o.createdAt, grow: 1.3, minWidth: '160px', cell: (o) => <span className="text-taupe-deep">{fmtDate(o.createdAt)}</span> },
    { id: 'customer', name: 'Customer', sortable: true, selector: (o) => o.shippingAddress?.fullName ?? '', grow: 1.6, minWidth: '180px', cell: (o) => <div className="min-w-0"><p className="truncate font-medium">{o.shippingAddress?.fullName}</p><p className="truncate text-xs text-taupe-deep">{o.email}</p></div> },
    { id: 'payment', name: 'Payment', sortable: true, selector: (o) => o.paymentStatus, minWidth: '130px', cell: (o) => <Badge tone={payTone(o.paymentStatus)}>{label(o.paymentStatus)}</Badge> },
    { id: 'fulfilment', name: 'Fulfilment', sortable: true, selector: (o) => o.fulfillmentStatus, minWidth: '130px', cell: (o) => <Badge tone={o.fulfillmentStatus === 'delivered' ? 'ok' : o.fulfillmentStatus === 'cancelled' ? 'bad' : 'brand'}>{label(o.fulfillmentStatus)}</Badge> },
    { id: 'total', name: 'Total', sortable: true, right: true, selector: (o) => o.total, minWidth: '110px', cell: (o) => <b>{formatINR(o.total)}</b> },
    { id: 'actions', width: '96px', cell: (o) => <IconButton label={`View order ${o.id}`} to={`/orders/${o.id}`} tone="brand"><Eye size={15} /></IconButton> },
  ]

  return (
    <div>
      <PageHeader title="Orders" subtitle="Newest first. Search covers the loaded orders." />
      {err && <ErrorBox message={err} />}
      {rows && <StatStrip stats={[
        { label: 'To pack', value: rows.filter((o) => o.fulfillmentStatus === 'processing').length, hint: 'Paid, not packed yet', tone: 'brand', active: ful === 'processing', onClick: () => setFul(ful === 'processing' ? 'all' : 'processing') },
        { label: 'Ready to ship', value: rows.filter((o) => o.fulfillmentStatus === 'packed').length, hint: 'Packed', tone: 'warn', active: ful === 'packed', onClick: () => setFul(ful === 'packed' ? 'all' : 'packed') },
        { label: 'In transit', value: rows.filter((o) => o.fulfillmentStatus === 'shipped').length, hint: 'Shipped', tone: 'neutral', active: ful === 'shipped', onClick: () => setFul(ful === 'shipped' ? 'all' : 'shipped') },
        { label: 'Needs refund', value: rows.filter((o) => o.paymentStatus === 'refund_pending').length, hint: 'Cancelled after payment', tone: 'bad', active: pay === 'refund_pending', onClick: () => setPay(pay === 'refund_pending' ? 'all' : 'refund_pending') },
        { label: 'Paid revenue', value: formatINR(rows.filter((o) => o.paymentStatus === 'paid').reduce((n, o) => n + o.total, 0)), hint: `${rows.length} orders loaded`, tone: 'ok' },
      ]} />}
      <Tabs value={ful} onChange={setFul} items={[{ value: 'all', label: 'All', count: rows?.length }, ...Object.keys(NEXT).map((k) => ({ value: k, label: label(k)[0].toUpperCase() + label(k).slice(1), count: (rows ?? []).filter((o) => o.fulfillmentStatus === k).length }))]} />
      <DataTable columns={columns} data={filtered} loading={!rows} defaultSortFieldId="placed" defaultSortAsc={false}
        searchPlaceholder="Search order ID, email or name" searchText={(o) => `${o.id} ${o.email} ${o.shippingAddress?.fullName}`}
        onRowClicked={(o) => nav(`/orders/${o.id}`)}
        empty={rows?.length ? 'No orders match these filters.' : 'Orders appear here after customers check out.'}
        filters={<>
          <Select width="12rem" label="Payment status" value={pay} onChange={setPay} options={[{ value: 'all', label: 'All Payments' }, ...['created', 'pending', 'paid', 'failed', 'refund_pending', 'refunded'].map((v) => ({ value: v, label: cap(v) }))]} />
        </>} />
      {rows && rows.length >= max && <div className="mt-4 text-center"><button className="btn" onClick={() => setMax(max + 100)}>Load more orders</button></div>}
    </div>
  )
}

export function OrderDetailPage() {
  const { id } = useParams()
  const { can } = useAuth()
  const toast = useToast()
  const confirm = useConfirm()
  const [o, setO] = useState<Order | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [track, setTrack] = useState({ carrier: '', trackingNumber: '', url: '' })
  const [note, setNote] = useState('')
  const [refundAmt, setRefundAmt] = useState('')
  const [reason, setReason] = useState('')
  // One key per refund attempt. A resubmit of this attempt can never pay out twice; it changes only after a definite answer.
  const [refundKey, setRefundKey] = useState(() => crypto.randomUUID())

  const load = () => api<Order>(`/api/admin/orders/${id}`).then(setO).catch((e) => setErr(errMsg(e)))
  useEffect(() => { void load() }, [id]) // eslint-disable-line react-hooks/exhaustive-deps

  async function act<T>(fn: () => Promise<T>, ok: string) {
    setBusy(true)
    try { await fn(); toast(ok); await load() } catch (e) { toast(errMsg(e), 'error') } finally { setBusy(false) }
  }

  if (err) return <ErrorBox message={err} />
  if (!o) return <Spinner />
  const a = o.shippingAddress
  const fulfil = can('orders:fulfil')
  const paid = o.paymentStatus === 'paid'

  const nextSteps = fulfil ? (NEXT[o.fulfillmentStatus] ?? []).filter((s) => s === 'cancelled' || paid) : []
  const advance = async (s: string) => {
    if (s === 'cancelled' && !(await confirm({
      title: 'Cancel order',
      message: <>Cancel <b className="text-espresso">{a.fullName || o.email}</b>’s order? The items go back into stock.{paid && ' The customer has paid, so you will need to issue a refund.'}</>,
      confirmLabel: 'Yes, cancel order', cancelLabel: 'No, keep it', icon: XCircle,
    }))) return
    void act(() => api(`/api/admin/orders/${o.id}`, { method: 'PATCH', body: JSON.stringify({ action: 'status', status: s }) }), `Marked ${label(s)}`)
  }
  const units = o.items.reduce((n, i) => n + i.quantity, 0)
  const addressText = [a.fullName, a.line1, a.line2, `${a.city}, ${a.state} ${a.pincode}`, a.phone].filter(Boolean).join('\n')
  const copy = (text: string, what: string) => { void navigator.clipboard?.writeText(text).then(() => toast(`${what} copied`), () => toast('Could not copy', 'error')) }

  return (
    <div>
      <PageHeader sticky title={o.id} subtitle={`Placed ${fmtDate(o.createdAt)} · ${formatINR(o.total)}`} back={<Link to="/orders" className="link inline-flex items-center gap-1 text-sm"><ArrowLeft size={14} />All orders</Link>} />

      {/* summary */}
      <section className="order-hero mb-6">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="avatar h-12 w-12 text-lg">{(a.fullName || o.email || '?')[0].toUpperCase()}</div>
            <div className="min-w-0">
              <p className="truncate font-serif text-xl text-white">{a.fullName}</p>
              <p className="truncate text-sm text-ivory/70">{o.email} · {o.phone}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Badge tone={payTone(o.paymentStatus)}>{label(o.paymentStatus)}</Badge>
                <Badge tone={o.fulfillmentStatus === 'delivered' ? 'ok' : o.fulfillmentStatus === 'cancelled' ? 'bad' : 'brand'}>{label(o.fulfillmentStatus)}</Badge>
                {o.paymentMode === 'test' && <Badge tone="warn">test payment</Badge>}{o.isDemo && <Badge>demo data</Badge>}
              </div>
            </div>
          </div>
          <div className="text-left sm:text-right">
            <p className="text-[0.62rem] font-semibold uppercase tracking-[0.2em] text-[#e8cf9e]/80">Order total</p>
            <p className="font-serif text-3xl text-white">{formatINR(o.total)}</p>
            <p className="text-xs text-ivory/60">{units} {units === 1 ? 'piece' : 'pieces'}{o.couponCode ? ` · ${o.couponCode}` : ''}</p>
          </div>
        </div>
        {nextSteps.length > 0 && (
          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
            <span className="mr-1 text-[0.62rem] font-semibold uppercase tracking-[0.2em] text-[#e8cf9e]/80">Next step</span>
            {nextSteps.map((s) => (
              <button key={s} type="button" disabled={busy} onClick={() => advance(s)} className={`btn btn-sm ${s === 'cancelled' ? 'btn-glass !border-red-300/40 !text-red-200' : 'btn-champagne'}`}>
                {s === 'cancelled' ? 'Cancel order' : `Mark ${label(s)}`}
              </button>
            ))}
          </div>
        )}
      </section>

      <Stepper status={o.fulfillmentStatus} />
      {o.paymentStatus === 'refund_pending' && <p className="mb-4 rounded-xl border border-danger/25 bg-red-50 p-3 text-sm text-danger">This order needs a refund{o.cancelReason ? ` (${label(o.cancelReason)})` : ''}. Issue it below — the status only changes once Razorpay confirms.</p>}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
          <section className="card">
            <h2 className="card-title mb-1">Pieces in this order</h2>
            <ul className="divide-y divide-line">
              {o.items.map((i) => (
                <li key={i.productId + i.variantId} className="flex items-center gap-3.5 py-3.5 text-sm">
                  {i.image ? <img src={i.image} alt="" className="h-24 w-[4.5rem] shrink-0 rounded-xl object-cover object-top" /> : <div className="h-24 w-[4.5rem] shrink-0 rounded-xl bg-cream" />}
                  <div className="min-w-0 flex-1">
                    <Link to={`/products/${i.productId}`} className="font-serif text-[1.05rem] text-espresso hover:text-gold-deep">{i.name}</Link>
                    <div className="mt-1 flex flex-wrap gap-1.5">{i.size && <span className="pill !tracking-[0.12em]">Size {i.size}</span>}{i.color && <span className="pill !tracking-[0.12em]">{i.color}</span>}</div>
                    <p className="mt-1.5 text-xs text-taupe-deep">{i.sku} · {formatINR(i.unitPrice)} × {i.quantity}</p>
                  </div>
                  <b className="whitespace-nowrap">{formatINR(i.lineTotal)}</b>
                </li>
              ))}
            </ul>
            <dl className="mt-2 space-y-1.5 rounded-xl bg-ivory p-4 text-sm">
              <div className="flex justify-between"><dt className="text-taupe-deep">Subtotal</dt><dd>{formatINR(o.subtotal)}</dd></div>
              {o.discount > 0 && <div className="flex justify-between"><dt className="text-taupe-deep">Discount {o.couponCode && `(${o.couponCode})`}</dt><dd className="text-ok">−{formatINR(o.discount)}</dd></div>}
              <div className="flex justify-between"><dt className="text-taupe-deep">Shipping</dt><dd>{o.shipping ? formatINR(o.shipping) : 'Free'}</dd></div>
              <div className="flex justify-between"><dt className="text-taupe-deep">GST included</dt><dd>{formatINR(o.taxIncluded)}</dd></div>
              <div className="flex justify-between border-t border-line pt-2 font-serif text-xl"><dt>Total</dt><dd>{formatINR(o.total)}</dd></div>
            </dl>
          </section>

          <section className="card">
            <h2 className="card-title mb-3">Notes & activity</h2>
            <ol className="timeline mb-4 text-sm">
              <li><p>Order placed</p><span>{fmtDate(o.createdAt)}</span></li>
              {o.paidAt && <li><p>Payment received</p><span>{fmtDate(o.paidAt)}</span></li>}
              {o.tracking && <li><p>Shipped with {o.tracking.carrier} · {o.tracking.trackingNumber}</p><span>{fmtDate(o.tracking.shippedAt)}</span></li>}
              {o.refund && <li><p>Refund {formatINR(o.refund.amount)} · {o.refund.status}</p><span>{fmtDate(o.refund.at)}</span></li>}
              {(o.notes ?? []).map((n, i) => <li key={i} data-note><p>{n.text}</p><span>{n.by} · {fmtDate(n.at)}</span></li>)}
            </ol>
            {fulfil && <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (note.trim()) void act(() => api(`/api/admin/orders/${o.id}`, { method: 'PATCH', body: JSON.stringify({ action: 'note', text: note }) }).then(() => setNote('')), 'Note added') }}>
              <input className="field" aria-label="Add a note" placeholder="Add an internal note (only staff see it)" value={note} onChange={(e) => setNote(e.target.value)} /><button className="btn" disabled={busy}>Add</button></form>}
          </section>
        </div>

        <aside className="space-y-6">
          <section className="card text-sm leading-6">
            <div className="mb-2 flex items-center justify-between gap-2"><h2 className="card-title">Ship to</h2><button type="button" className="btn btn-sm btn-ghost" onClick={() => copy(addressText, 'Address')}><Copy size={14} />Copy</button></div>
            <p className="font-medium">{a.fullName}</p>
            <p className="text-taupe-deep">{a.line1}{a.line2 ? `, ${a.line2}` : ''}<br />{a.city}, {a.state} {a.pincode}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <a className="btn btn-sm" href={`tel:${a.phone || o.phone}`}><Phone size={14} />Call</a>
              <a className="btn btn-sm" href={`mailto:${o.email}`}><Mail size={14} />Email</a>
              {o.userId && <Link className="btn btn-sm" to={`/customers/${o.userId}`}><User size={14} />Profile</Link>}
            </div>
          </section>

          <section className="card text-sm">
            <h2 className="card-title mb-1">Payment</h2>
            <Meta items={[
              ['Status', <Badge key="s" tone={payTone(o.paymentStatus)}>{label(o.paymentStatus)}</Badge>],
              ['Paid at', fmtDate(o.paidAt)],
              ['Razorpay order', <code key="ro" className="text-xs">{o.providerOrderId ?? '—'}</code>],
              ['Payment id', <code key="pi" className="text-xs">{o.providerPaymentId ?? '—'}</code>],
              ...(o.refund ? [['Refunded', `${formatINR(o.refund.amount)} (${o.refund.status})`] as [string, React.ReactNode]] : []),
            ]} />
            {can('orders:refund') && (paid || o.paymentStatus === 'refund_pending') && (
              <form className="mt-4 space-y-2 border-t border-line pt-4" onSubmit={async (e) => {
                e.preventDefault()
                const amount = Math.round(Number(refundAmt || o.total / 100) * 100)
                if (!(await confirm({
                  title: 'Issue refund',
                  message: <>Refund <b className="text-espresso">{formatINR(amount)}</b> to the customer through Razorpay? This cannot be undone.</>,
                  confirmLabel: `Yes, refund ${formatINR(amount)}`, icon: RotateCcw,
                }))) return
                void act(() => api(`/api/admin/orders/${o.id}/refund`, { method: 'POST', body: JSON.stringify({ amount, reason, idempotencyKey: refundKey }) }).then(() => setRefundKey(crypto.randomUUID())), 'Refund submitted')
              }}>
                <Field label="Refund amount (₹)" hint="Defaults to the full order total. The server checks it against Razorpay."><input type="number" step="0.01" min="0" className="field" placeholder={String(o.total / 100)} value={refundAmt} onChange={(e) => setRefundAmt(e.target.value)} /></Field>
                <Field label="Reason"><input className="field" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
                <button className="btn btn-danger w-full" disabled={busy}>Issue refund</button>
              </form>
            )}
          </section>

          <section className="card text-sm">
            <h2 className="card-title mb-2">Delivery</h2>
            {o.tracking
              ? <div className="rounded-xl bg-ivory p-3"><p className="font-medium">{o.tracking.carrier}</p><p className="text-taupe-deep">{o.tracking.trackingNumber}</p>{o.tracking.url && <a className="link text-xs" href={o.tracking.url} target="_blank" rel="noreferrer">Track parcel ↗</a>}</div>
              : <p className="text-taupe-deep">No tracking yet.</p>}
            {fulfil && paid && o.fulfillmentStatus !== 'cancelled' && (
              <form className="mt-4 space-y-2 border-t border-line pt-4" onSubmit={(e) => { e.preventDefault(); void act(() => api(`/api/admin/orders/${o.id}`, { method: 'PATCH', body: JSON.stringify({ action: 'tracking', ...track }) }), 'Tracking saved') }}>
                <Field label="Carrier"><input className="field" required value={track.carrier} onChange={(e) => setTrack({ ...track, carrier: e.target.value })} /></Field>
                <Field label="Tracking number"><input className="field" required value={track.trackingNumber} onChange={(e) => setTrack({ ...track, trackingNumber: e.target.value })} /></Field>
                <Field label="Tracking URL (optional)"><input type="url" className="field" value={track.url} onChange={(e) => setTrack({ ...track, url: e.target.value })} /></Field>
                <button className="btn w-full" disabled={busy}>Save tracking</button>
              </form>
            )}
          </section>
        </aside>
      </div>
    </div>
  )
}
