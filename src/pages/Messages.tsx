import { useState } from 'react'
import { Copy, Mail, Reply } from 'lucide-react'
import { useList, type Doc } from '../lib/hooks'
import { fmtDate } from '../lib/util'
import { Badge, ErrorBox, Modal, PageHeader } from '../components/ui'
import { DataTable, type TableColumn } from '../components/DataTable'
import { Select } from '../components/Select'

/** A message sent from the website's Contact page. */
interface Msg { name: string; email: string; topic?: string; message: string; createdAt: number }

const cols: TableColumn<Doc<Msg>>[] = [
  { id: 'when', name: 'Received', sortable: true, selector: (m) => m.createdAt, minWidth: '160px', cell: (m) => <span className="whitespace-nowrap text-taupe-deep">{fmtDate(m.createdAt)}</span> },
  { name: 'From', sortable: true, selector: (m) => m.name, grow: 1.4, minWidth: '180px', cell: (m) => <span className="min-w-0"><span className="block truncate font-medium text-espresso">{m.name}</span><span className="block truncate text-xs text-taupe-deep">{m.email}</span></span> },
  { name: 'Topic', sortable: true, selector: (m) => m.topic ?? '', minWidth: '150px', cell: (m) => (m.topic ? <Badge tone="brand">{m.topic}</Badge> : <span className="text-taupe">—</span>) },
  { name: 'Message', grow: 2.6, minWidth: '220px', cell: (m) => <span className="line-clamp-2 text-sm text-taupe-deep">{m.message}</span> },
]

export default function MessagesPage() {
  const { data, loading, error } = useList<Msg>('/api/admin/messages', { limit: 1000 })
  const [open, setOpen] = useState<Doc<Msg> | null>(null)
  const [copied, setCopied] = useState(false)
  const [topic, setTopic] = useState('all')
  const topics = [...new Set(data.map((m) => m.topic).filter(Boolean))] as string[]
  const reply = (m: Msg) => `mailto:${m.email}?subject=${encodeURIComponent(`Re: ${m.topic || 'Your message to Ze Bella'}`)}`
  const copy = async (text: string) => { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500) }

  return (
    <div>
      <PageHeader title="Messages" subtitle="Everything sent from the Contact page on your website, newest first. Click a message to read it and reply." />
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
        onRowClicked={(m) => setOpen(m)}
        empty="No messages yet. Messages sent from the website's Contact page will appear here."
      />

      {open && (
        <Modal title={open.topic || 'Message'} onClose={() => setOpen(null)}>
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
            <div className="min-w-0">
              <p className="font-semibold text-espresso">{open.name}</p>
              <a href={`mailto:${open.email}`} className="link break-all text-sm">{open.email}</a>
            </div>
            <p className="text-xs text-taupe-deep">{fmtDate(open.createdAt)}</p>
          </div>
          <p className="mt-4 max-h-[50vh] overflow-y-auto whitespace-pre-wrap text-sm leading-relaxed text-ink">{open.message}</p>
          <div className="mt-6 flex flex-wrap gap-2 border-t border-line pt-4">
            <a className="btn btn-solid" href={reply(open)}><Reply size={15} />Reply by email</a>
            <button type="button" className="btn" onClick={() => void copy(open.email)}>{copied ? <Mail size={15} /> : <Copy size={15} />}{copied ? 'Copied' : 'Copy email'}</button>
          </div>
        </Modal>
      )}
    </div>
  )
}
