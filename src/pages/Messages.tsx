import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Copy, Eye, MessageSquare, Reply } from 'lucide-react'
import { apiList } from '../lib/api'
import { useList, type Doc } from '../lib/hooks'
import { errMsg, fmtDate } from '../lib/util'
import { Badge, ErrorBox, IconButton, Meta, PageHeader, useToast } from '../components/ui'
import { DataTable, type TableColumn } from '../components/DataTable'
import { Select } from '../components/Select'

/** A message sent from the website's Contact page. */
interface Msg { name: string; email: string; topic?: string; message: string; createdAt: number }

const replyHref = (m: Msg) => `mailto:${m.email}?subject=${encodeURIComponent(`Re: ${m.topic || 'Your message to Ze Bella'}`)}`

export default function MessagesPage() {
  const { data, loading, error } = useList<Msg>('/api/admin/messages', { limit: 1000 })
  const [topic, setTopic] = useState('all')
  const nav = useNavigate()
  const topics = [...new Set(data.map((m) => m.topic).filter(Boolean))] as string[]
  // Hand the row to the view page so it opens instantly, without a second request.
  const open = (m: Doc<Msg>) => nav(`/messages/${m.id}`, { state: { message: m } })

  const cols: TableColumn<Doc<Msg>>[] = [
    { id: 'when', name: 'Received', sortable: true, selector: (m) => m.createdAt, minWidth: '160px', cell: (m) => <span className="whitespace-nowrap text-taupe-deep">{fmtDate(m.createdAt)}</span> },
    { name: 'From', sortable: true, selector: (m) => m.name, grow: 1.4, minWidth: '180px', cell: (m) => <span className="min-w-0"><span className="block truncate font-medium text-espresso">{m.name}</span><span className="block truncate text-xs text-taupe-deep">{m.email}</span></span> },
    { name: 'Topic', sortable: true, selector: (m) => m.topic ?? '', minWidth: '150px', cell: (m) => (m.topic ? <Badge tone="brand">{m.topic}</Badge> : <span className="text-taupe">—</span>) },
    { name: 'Message', grow: 2.4, minWidth: '200px', cell: (m) => <span className="line-clamp-2 text-sm text-taupe-deep">{m.message}</span> },
    { id: 'actions', name: 'Actions', right: true, width: '110px', cell: (m) => <IconButton label="View message" tone="brand" onClick={() => open(m)}><Eye size={15} /></IconButton> },
  ]

  return (
    <div>
      <PageHeader title="Messages" subtitle="Everything sent from the Contact page on your website, newest first." />
      {error && <ErrorBox message={error} />}
      <DataTable
        columns={cols}
        data={topic === 'all' ? data : data.filter((m) => m.topic === topic)}
        loading={loading}
        searchText={(m) => `${m.name} ${m.email} ${m.topic ?? ''} ${m.message}`}
        searchPlaceholder="Search name, email or message"
        filters={topics.length > 1 && <Select width="14rem" label="Filter by topic" value={topic} onChange={setTopic} options={[{ value: 'all', label: 'All topics' }, ...topics.map((x) => ({ value: x, label: x }))]} />}
        defaultSortFieldId="when"
        defaultSortAsc={false}
        perPage={25}
        onRowClicked={open}
        empty="No messages yet. Messages sent from the website's Contact page will appear here."
      />
    </div>
  )
}

export function MessageDetailPage() {
  const { id } = useParams()
  const fromList = (useLocation().state as { message?: Doc<Msg> } | null)?.message
  const [m, setM] = useState<Doc<Msg> | null | undefined>(fromList && String(fromList.id) === id ? fromList : undefined)
  const [err, setErr] = useState<string | null>(null)
  const toast = useToast()

  // Opened directly (bookmark or refresh): find it in the message list.
  useEffect(() => {
    if (m !== undefined) return
    apiList<Doc<Msg>>('/api/admin/messages', { limit: 1000 })
      .then((r) => setM(r.results.find((x) => String(x.id) === id) ?? null))
      .catch((e) => setErr(errMsg(e)))
  }, [id, m])

  const back = <Link to="/messages" className="link inline-flex items-center gap-1 text-sm"><ArrowLeft size={14} />All messages</Link>
  const copy = async (text: string, what: string) => {
    try { await navigator.clipboard.writeText(text); toast(`${what} copied`) } catch { toast('Could not copy', 'error') }
  }

  if (err) return <div><PageHeader title="Message" back={back} /><ErrorBox message={err} /></div>
  if (m === undefined) return <div><PageHeader title="Message" back={back} /><p className="py-10 text-center text-sm text-taupe-deep">Loading…</p></div>
  if (m === null) return <div><PageHeader title="Message" back={back} /><section className="card py-12 text-center"><p className="font-serif text-2xl">Message not found</p><p className="mt-2 text-sm text-taupe-deep">It may have been removed.</p></section></div>

  return (
    <div>
      <PageHeader title="Message" back={back} />

      <section className="order-hero mb-6">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div className="flex min-w-0 items-center gap-4">
            <div className="avatar h-16 w-16 text-2xl">{(m.name || m.email || '?')[0].toUpperCase()}</div>
            <div className="min-w-0">
              <p className="truncate font-serif text-2xl text-white">{m.name || '—'}</p>
              <p className="truncate text-sm text-ivory/70">{m.email}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {m.topic && <Badge tone="brand">{m.topic}</Badge>}
                <Badge>{fmtDate(m.createdAt)}</Badge>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <a className="btn btn-sm btn-glass" href={replyHref(m)}><Reply size={14} />Reply by email</a>
            <button type="button" className="btn btn-sm btn-glass" onClick={() => void copy(m.email, 'Email')}><Copy size={14} />Copy email</button>
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <section className="card h-fit">
          <p className="eyebrow mb-1 !text-[0.6rem]">Details</p>
          <Meta items={[
            ['Received', fmtDate(m.createdAt)],
            ['Topic', m.topic || '—'],
            ['From', m.name || '—'],
            ['Email', <a key="e" href={`mailto:${m.email}`} className="link">{m.email}</a>],
          ]} />
        </section>

        <section className="card min-w-0">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-2 font-serif text-xl text-espresso"><MessageSquare size={18} className="text-gold-deep" />Message</p>
            <button type="button" className="btn btn-sm" onClick={() => void copy(m.message, 'Message')}><Copy size={14} />Copy text</button>
          </div>
          <p className="whitespace-pre-wrap break-words rounded-xl bg-[#faf5f1] p-5 text-[0.95rem] leading-relaxed text-ink">{m.message}</p>
          <div className="mt-6 flex flex-wrap gap-2 border-t border-line pt-5">
            <a className="btn btn-solid" href={replyHref(m)}><Reply size={15} />Reply by email</a>
          </div>
        </section>
      </div>
    </div>
  )
}
