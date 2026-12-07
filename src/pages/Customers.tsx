import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ClipboardList, Eye, Mail, Search, ShieldCheck } from 'lucide-react'
import { api, apiList } from '../lib/api'
import { useAuth } from '../lib/auth'
import { errMsg, fmtDate, formatINR } from '../lib/util'
import { Badge, ErrorBox, IconButton, Meta, PageHeader, Section, StatStrip, useConfirm, useToast } from '../components/ui'
import { DataTable, type TableColumn } from '../components/DataTable'
import { Select } from '../components/Select'
import type { Order } from './Orders'

interface Customer { uid: string; email: string | null; name: string | null; verified: boolean; createdAt: string; lastSignIn: string; role: string | null }

const day = (s?: string) => (s ? new Date(s).toLocaleDateString('en-IN') : '—')
const Avatar = ({ c, size = 9 }: { c: Customer; size?: number }) => (
  <div className="grid shrink-0 place-items-center rounded-full font-bold text-white" style={{ width: `${size * 0.25}rem`, height: `${size * 0.25}rem`, background: 'linear-gradient(135deg,#c8a46a,#8f3a55)' }}>{(c.name ?? c.email ?? '?')[0].toUpperCase()}</div>
)

/** Shared role change used by the list and the detail page. */
function useRoleChange(onDone: (uid: string, role: string | null) => void) {
  const toast = useToast()
  const confirm = useConfirm()
  return async (c: Customer, role: string | null) => {
    const ok = await confirm(role
      ? { title: 'Grant staff access', message: <>Give <b className="text-espresso">{c.email}</b> <b className="text-espresso">{role}</b> access to this admin panel?</>, confirmLabel: `Yes, make ${role}`, tone: 'brand', icon: ShieldCheck }
      : { title: 'Remove staff access', message: <>Remove admin panel access from <b className="text-espresso">{c.email}</b>? They can still shop as a customer.</>, confirmLabel: 'Yes, remove access', icon: ShieldCheck })
    if (!ok) return
    try { await api('/api/admin/users', { method: 'POST', body: JSON.stringify({ uid: c.uid, role }) }); toast('Role updated'); onDone(c.uid, role) } catch (e) { toast(errMsg(e), 'error') }
  }
}

const RoleSelect = ({ c, onPick }: { c: Customer; onPick(role: string): void }) => (
  <Select small width="9.5rem" label={`Grant role to ${c.email}`} value="" placeholder="Grant role…" onChange={onPick} options={[{ value: 'admin', label: 'Admin' }, { value: 'editor', label: 'Editor' }, { value: 'fulfillment', label: 'Fulfilment' }]} />
)

/* ============================== list ============================== */
export default function CustomersPage() {
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [rows, setRows] = useState<Customer[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const open = (c: Customer) => nav(`/customers/${c.uid}`, { state: { customer: c } })
  const [monthStart] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1).getTime() })

  useEffect(() => {
    const t = setTimeout(() => {
      api<{ users: Customer[] }>(`/api/admin/users?q=${encodeURIComponent(q)}`).then((r) => { setRows(r.users); setErr(null) }).catch((e) => setErr(errMsg(e)))
    }, 300)
    return () => clearTimeout(t)
  }, [q])

  const columns: TableColumn<Customer>[] = [
    { id: 'name', name: 'Customer', sortable: true, selector: (c) => c.name ?? c.email ?? '', grow: 2, minWidth: '220px', cell: (c) => (
      <div className="flex min-w-0 items-center gap-3">
        <Avatar c={c} />
        <div className="min-w-0"><p className="truncate font-medium">{c.name ?? '—'}</p><p className="truncate text-xs text-taupe-deep">{c.email}{c.verified ? '' : ' (unverified)'}</p></div>
      </div>) },
    { id: 'joined', name: 'Joined', sortable: true, selector: (c) => (c.createdAt ? Date.parse(c.createdAt) : 0), minWidth: '120px', cell: (c) => day(c.createdAt) },
    { id: 'last', name: 'Last sign-in', sortable: true, selector: (c) => (c.lastSignIn ? Date.parse(c.lastSignIn) : 0), minWidth: '120px', cell: (c) => day(c.lastSignIn) },
    { id: 'role', name: 'Role', sortable: true, selector: (c) => c.role ?? 'customer', minWidth: '110px', cell: (c) => (c.role ? <Badge tone="brand">{c.role}</Badge> : <span className="text-taupe-deep">customer</span>) },
    // Roles are granted and removed on the customer's page (Staff access), not from the list.
    { id: 'actions', width: '96px', cell: (c) => <IconButton label="View customer & orders" tone="brand" to={`/customers/${c.uid}`}><Eye size={15} /></IconButton> },
  ]

  return (
    <div>
      <PageHeader title="Customers" subtitle="Accounts registered on the storefront. Passwords and tokens are never shown." />
      {err && <ErrorBox message={err} />}
      {rows && <StatStrip stats={[
        { label: q ? 'Matching accounts' : 'Accounts', value: rows.length, tone: 'brand' },
        { label: 'Verified email', value: rows.filter((c) => c.verified).length, hint: `${rows.filter((c) => !c.verified).length} unverified`, tone: 'ok' },
        { label: 'Joined this month', value: rows.filter((c) => c.createdAt && Date.parse(c.createdAt) >= monthStart).length },
        { label: 'Staff', value: rows.filter((c) => c.role).length, hint: 'Admin, editor or fulfilment', tone: 'warn' },
      ]} />}
      <div className="relative mb-4 w-full sm:w-80">
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-taupe" />
        <input className="field !pl-9" type="search" placeholder="Search by name or email" aria-label="Search customers" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <DataTable columns={columns} data={rows ?? []} loading={!rows} onRowClicked={open} empty="No customers found." />
    </div>
  )
}

/* ============================== detail (page) ============================== */
const orderCols: TableColumn<Order>[] = [
  { id: 'order', name: 'Order', sortable: true, selector: (o) => o.id, grow: 1.4, minWidth: '150px', cell: (o) => <Link className="link" to={`/orders/${o.id}`}>{o.id}</Link> },
  { id: 'placed', name: 'Placed', sortable: true, selector: (o) => o.createdAt, grow: 1.3, minWidth: '160px', cell: (o) => fmtDate(o.createdAt) },
  { name: 'Payment', cell: (o) => <Badge tone={o.paymentStatus === 'paid' ? 'ok' : o.paymentStatus === 'failed' ? 'bad' : 'warn'}>{o.paymentStatus.replace(/_/g, ' ')}</Badge> },
  { name: 'Total', right: true, sortable: true, selector: (o) => o.total, cell: (o) => <b>{formatINR(o.total)}</b> },
]

export function CustomerDetailPage() {
  const { uid } = useParams()
  const { can } = useAuth()
  const stateCustomer = (useLocation().state as { customer?: Customer } | null)?.customer
  const [c, setC] = useState<Customer | null>(stateCustomer ?? null)
  const [orders, setOrders] = useState<Order[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const setRole = useRoleChange((_, role) => setC((x) => (x ? { ...x, role } : x)))
  const nav = useNavigate()

  useEffect(() => {
    apiList<Order>('/api/admin/orders', { userId: uid, limit: 100 })
      .then((r) => setOrders(r.results)).catch((e) => setErr(errMsg(e)))
  }, [uid])

  // Opened directly (no router state): look the account up by the e-mail on its first order.
  useEffect(() => {
    if (c || !orders?.[0]?.email) return
    api<{ users: Customer[] }>(`/api/admin/users?q=${encodeURIComponent(orders[0].email)}`).then((r) => setC(r.users.find((u) => u.uid === uid) ?? null)).catch(() => undefined)
  }, [c, orders, uid])

  const spent = (orders ?? []).filter((o) => o.paymentStatus === 'paid').reduce((n, o) => n + o.total, 0)
  const back = <Link to="/customers" className="link inline-flex items-center gap-1 text-sm"><ArrowLeft size={14} />All customers</Link>

  const paidOrders = (orders ?? []).filter((o) => o.paymentStatus === 'paid')
  const lastOrder = (orders ?? []).reduce<number>((m, o) => Math.max(m, o.createdAt), 0)
  const lastAddress = orders?.find((o) => o.shippingAddress)?.shippingAddress
  const name = c?.name ?? orders?.[0]?.shippingAddress?.fullName ?? null
  const email = c?.email ?? orders?.[0]?.email ?? null

  return (
    <div>
      <PageHeader title="Customer profile" back={back} />
      {err && <ErrorBox message={err} />}

      <section className="order-hero mb-6">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div className="flex min-w-0 items-center gap-4">
            <div className="avatar h-16 w-16 text-2xl">{(name ?? email ?? '?')[0].toUpperCase()}</div>
            <div className="min-w-0">
              <p className="truncate font-serif text-2xl text-white">{name ?? '—'}</p>
              <p className="truncate text-sm text-ivory/70">{email}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {c && <Badge tone={c.verified ? 'ok' : 'warn'}>{c.verified ? 'Verified' : 'Unverified'}</Badge>}
                <Badge tone={c?.role ? 'brand' : 'neutral'}>{c?.role ?? 'customer'}</Badge>
              </div>
            </div>
          </div>
          {email && <div className="flex gap-2"><a className="btn btn-sm btn-glass" href={`mailto:${email}`}><Mail size={14} />Email</a></div>}
        </div>
      </section>

      <StatStrip stats={[
        { label: 'Orders', value: orders?.length ?? '…', hint: `${paidOrders.length} paid`, tone: 'brand' },
        { label: 'Lifetime spend', value: formatINR(spent), hint: 'Paid orders', tone: 'ok' },
        { label: 'Average order', value: paidOrders.length ? formatINR(Math.round(spent / paidOrders.length)) : '—' },
        { label: 'Last order', value: lastOrder ? new Date(lastOrder).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '—', hint: lastOrder ? new Date(lastOrder).getFullYear().toString() : 'No orders yet' },
      ]} />

      <div className="grid gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          <section className="card">
            <p className="eyebrow mb-1 !text-[0.6rem]">Account</p>
            <Meta items={[['Joined', day(c?.createdAt)], ['Last sign-in', day(c?.lastSignIn)], ['Account ID', <code key="id" className="text-xs">{uid}</code>]]} />
          </section>
          {lastAddress && (
            <section className="card text-sm leading-6">
              <p className="eyebrow mb-2 !text-[0.6rem]">Latest delivery address</p>
              <p className="font-medium">{lastAddress.fullName}</p>
              <p className="text-taupe-deep">{lastAddress.line1}{lastAddress.line2 ? `, ${lastAddress.line2}` : ''}<br />{lastAddress.city}, {lastAddress.state} {lastAddress.pincode}<br />{lastAddress.phone}</p>
            </section>
          )}
          {c && can('roles:manage') && (
            <Section title="Staff access" hint="Changes apply straight away." icon={ShieldCheck} tone="violet">
              {c.role
                ? <button className="btn btn-danger w-full" onClick={() => void setRole(c, null)}>Remove “{c.role}” access</button>
                : <RoleSelect c={c} onPick={(r) => void setRole(c, r)} />}
            </Section>
          )}
        </div>
        <Section title="Order history" hint="Most recent first. Tap an order to open it." icon={ClipboardList} tone="sky">
          <DataTable<Order> columns={orderCols} data={orders ?? []} loading={!orders} paginate={(orders?.length ?? 0) > 10} defaultSortFieldId="placed" defaultSortAsc={false} onRowClicked={(o) => nav(`/orders/${o.id}`)} empty="No orders yet." />
        </Section>
      </div>
    </div>
  )
}
