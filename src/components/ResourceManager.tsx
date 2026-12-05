import { Select } from './Select'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useList, type Doc } from '../lib/hooks'
import { api } from '../lib/api'
import { errMsg, fmtDate, slugify, toPaise, toRupees } from '../lib/util'
import { useAuth } from '../lib/auth'
import type { Permission } from '../lib/permissions'
import { ArrowLeft, FileText, Image as ImageIcon, Pencil, Plus, Save, SlidersHorizontal, Trash2 } from 'lucide-react'
import { Badge, Empty, ErrorBox, Field, IconButton, PageHeader, Section, Spinner, Switch, useToast } from './ui'
import { DataTable, type TableColumn } from './DataTable'
import { SingleImage } from './ImageUploader'

type Rec = Record<string, unknown>

export type FieldDef =
  | { key: string; label: string; type: 'text' | 'textarea' | 'number' | 'money' | 'bool' | 'datetime' | 'idlist'; hint?: string; required?: boolean; upper?: boolean }
  | { key: string; label: string; type: 'select'; options: [string, string][]; hint?: string; required?: boolean }
  | { key: string; label: string; type: 'image'; folder: string }

export interface ResourceConfig {
  /** API path of the list, e.g. '/api/admin/categories'. */
  endpoint: string
  /** Route of the list page, e.g. '/categories' (the editor lives at `<path>/new` and `<path>/:id`). */
  path: string
  title: string
  singular: string
  permission: Permission
  fields: FieldDef[]
  /** Fields shown in the table */
  columns: { key: string; label: string; render?(v: unknown, row: Rec): ReactNode }[]
  /** Auto-fill `slug` from this field's value while creating. */
  slugFrom?: string
  defaults: Rec
  description?: string
  /** Adjust the stored document just before saving (e.g. unit conversion). */
  beforeSave?(body: Rec): Rec
  /** Adjust the editable form right after loading a document. */
  afterLoad?(form: Rec, row: Rec): Rec
}

/** The browser's local clock time, as a datetime-local input expects. */
const localInput = (ms: number) => new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 16)

const toForm = (cfg: ResourceConfig, row: Rec): Rec => {
  const out: Rec = {}
  for (const f of cfg.fields) {
    const v = row[f.key]
    if (f.type === 'money') out[f.key] = toRupees(v as number | null)
    else if (f.type === 'datetime') out[f.key] = v ? localInput(v as number) : ''
    else if (f.type === 'idlist') out[f.key] = Array.isArray(v) ? (v as string[]).join(', ') : ''
    else out[f.key] = v ?? (f.type === 'bool' ? false : '')
  }
  return cfg.afterLoad ? cfg.afterLoad(out, row) : out
}

function fromForm(cfg: ResourceConfig, form: Rec): Rec {
  const out: Rec = {}
  for (const f of cfg.fields) {
    const v = form[f.key]
    if (f.type === 'money') out[f.key] = v === '' || v == null ? null : toPaise(v as string)
    else if (f.type === 'number') out[f.key] = v === '' || v == null ? null : Number(v)
    else if (f.type === 'datetime') out[f.key] = v ? new Date(v as string).getTime() : null
    else if (f.type === 'idlist') out[f.key] = String(v ?? '').split(',').map((s) => s.trim()).filter(Boolean)
    else if (f.type === 'text' && f.upper) out[f.key] = String(v ?? '').trim().toUpperCase()
    else if (f.type === 'text' || f.type === 'textarea') out[f.key] = String(v ?? '').trim()
    else out[f.key] = v
  }
  return out
}

export function ResourceManager({ cfg }: { cfg: ResourceConfig }) {
  const { can } = useAuth()
  const toast = useToast()
  const nav = useNavigate()
  const { data, loading, error, reload } = useList<Rec>(cfg.endpoint)
  const writable = can(cfg.permission)

  async function remove(row: Doc<Rec>) {
    if (!window.confirm(`Delete this ${cfg.singular.toLowerCase()}? This cannot be undone.`)) return
    try {
      await api(`${cfg.endpoint}/${row.id}`, { method: 'DELETE' })
      toast(`${cfg.singular} deleted`)
      reload()
    } catch (e) { toast(errMsg(e), 'error') }
  }

  // The column that names a row (not a sort number), and the first image to show beside it.
  const titleCol = cfg.columns.find((c) => ['name', 'title', 'heading', 'code', 'author'].includes(c.key)) ?? cfg.columns.find((c) => c.key !== 'order') ?? cfg.columns[0]
  const imgKey = cfg.fields.find((f) => f.type === 'image')?.key
  const thumb = (r: Rec, cls: string) => imgKey ? (r[imgKey] ? <img src={String(r[imgKey])} alt="" className={`shrink-0 rounded-lg object-cover ${cls}`} /> : <div className={`shrink-0 rounded-lg bg-cream ${cls}`} />) : null
  const show = (c: ResourceConfig['columns'][number], r: Rec) => (c.render ? c.render(r[c.key], r) : String(r[c.key] ?? '—'))

  const mobileCard = (r: Doc<Rec>) => (
    <div>
      <div className="flex items-center gap-3">
        {thumb(r, 'h-14 w-14')}
        <div className="min-w-0 flex-1">
          <p className="truncate font-serif text-[1.05rem] text-espresso">{show(titleCol, r)}</p>
          {cfg.columns.some((c) => c.key === 'slug') && titleCol.key !== 'slug' && <p className="truncate text-xs text-taupe-deep">/{String(r.slug ?? '')}</p>}
        </div>
      </div>
      {cfg.columns.filter((c) => c !== titleCol && c.key !== 'slug').length > 0 && (
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-line/70 pt-3">
          {cfg.columns.filter((c) => c !== titleCol && c.key !== 'slug').map((c) => (
            <div key={c.key} className="min-w-0"><dt className="text-[0.6rem] font-semibold uppercase tracking-[0.18em] text-taupe">{c.label}</dt><dd className="mt-0.5 truncate text-[0.84rem]">{show(c, r)}</dd></div>
          ))}
        </dl>
      )}
      {writable && (
        <div className="mt-3 flex justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
          <IconButton label="Edit" tone="brand" to={`${cfg.path}/${r.id}`}><Pencil size={15} /></IconButton>
          <IconButton label="Delete" tone="danger" onClick={() => remove(r)}><Trash2 size={15} /></IconButton>
        </div>
      )}
    </div>
  )

  const columns: TableColumn<Doc<Rec>>[] = [
    ...cfg.columns.map((c, i): TableColumn<Doc<Rec>> => ({
      id: c.key, name: c.label, sortable: true, selector: (r) => { const v = r[c.key]; return typeof v === 'number' || typeof v === 'string' ? v : v ? 1 : 0 },
      grow: c === titleCol ? 2 : c.key === 'order' ? 0.3 : 1, minWidth: c === titleCol ? '200px' : c.key === 'order' ? '60px' : '110px', wrap: true,
      cell: (r) => c === titleCol
        ? <div className="flex min-w-0 items-center gap-3">{thumb(r, 'h-11 w-11')}<span className="truncate font-medium">{show(c, r)}</span></div>
        : (c.render ? c.render(r[c.key], r) : <span className={i === 0 ? 'font-medium' : ''}>{String(r[c.key] ?? '—')}</span>),
    })),
    { name: '', right: true, minWidth: '110px', cell: (row) => writable ? (
      <div className="flex gap-1.5">
        <IconButton label="Edit" tone="brand" to={`${cfg.path}/${row.id}`}><Pencil size={15} /></IconButton>
        <IconButton label="Delete" tone="danger" onClick={() => remove(row)}><Trash2 size={15} /></IconButton>
      </div>
    ) : <Badge>Read only</Badge> },
  ]

  return (
    <div>
      <PageHeader title={cfg.title} subtitle={cfg.description}
        actions={writable && <Link to={`${cfg.path}/new`} className="btn btn-solid"><Plus size={16} /><span className="hidden sm:inline">New {cfg.singular.toLowerCase()}</span><span className="sm:hidden">New</span></Link>} />
      {error && <ErrorBox message={error} />}
      <DataTable columns={columns} data={data} loading={loading} mobileCard={mobileCard} onRowClicked={writable ? (r) => nav(`${cfg.path}/${r.id}`) : undefined}
        searchText={(r) => cfg.columns.map((c) => String(r[c.key] ?? '')).join(' ')} searchPlaceholder={`Search ${cfg.title.toLowerCase()}`}
        empty={<Empty title={`No ${cfg.title.toLowerCase()} yet`} text={writable ? `Create your first ${cfg.singular.toLowerCase()} to get started.` : undefined}>{writable && <Link to={`${cfg.path}/new`} className="btn btn-solid">New {cfg.singular.toLowerCase()}</Link>}</Empty>} />
    </div>
  )
}

/** Full-page create / edit form for a ResourceConfig (route: `<path>/new` and `<path>/:id`). */
export function ResourceEditor({ cfg }: { cfg: ResourceConfig }) {
  const { id } = useParams()
  const isNew = !id
  const { can } = useAuth()
  const toast = useToast()
  const nav = useNavigate()
  const [form, setForm] = useState<Rec | null>(isNew ? toForm(cfg, cfg.defaults) : null)
  const [loadErr, setLoadErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const writable = can(cfg.permission)

  useEffect(() => {
    if (isNew) return
    api<Rec>(`${cfg.endpoint}/${id}`).then((row) => setForm(toForm(cfg, row))).catch((e) => setLoadErr(errMsg(e)))
  }, [cfg, id, isNew])

  const back = <Link to={cfg.path} className="link inline-flex items-center gap-1 text-sm"><ArrowLeft size={14} />All {cfg.title.toLowerCase()}</Link>
  if (loadErr) return <div>{back}<div className="mt-4"><ErrorBox message={loadErr} /></div></div>
  if (!form) return <Spinner />
  const set = (k: string, v: unknown) => setForm((s) => (s ? { ...s, [k]: v } : s))

  async function save() {
    if (!form) return
    for (const f of cfg.fields) {
      if ('required' in f && f.required && !String(form[f.key] ?? '').trim()) return toast(`${f.label} is required.`, 'error')
    }
    setBusy(true)
    try {
      let body: Rec = fromForm(cfg, form)
      if (cfg.beforeSave) body = cfg.beforeSave(body)
      if (cfg.slugFrom && !body.slug) body.slug = slugify(String(body[cfg.slugFrom] ?? ''))
      await api(isNew ? cfg.endpoint : `${cfg.endpoint}/${id}`, { method: isNew ? 'POST' : 'PATCH', body: JSON.stringify(body) })
      toast(`${cfg.singular} saved`)
      nav(cfg.path)
    } catch (e) { toast(errMsg(e), 'error') } finally { setBusy(false) }
  }

  const textFields = cfg.fields.filter((f) => f.type !== 'image' && f.type !== 'bool')
  const imageFields = cfg.fields.filter((f): f is Extract<FieldDef, { type: 'image' }> => f.type === 'image')
  const boolFields = cfg.fields.filter((f) => f.type === 'bool')

  return (
    <form onSubmit={(e) => { e.preventDefault(); void save() }}>
      <PageHeader sticky title={`${isNew ? 'New' : 'Edit'} ${cfg.singular.toLowerCase()}`} subtitle={cfg.description} back={back}
        actions={<>
          <Link to={cfg.path} className="btn">Cancel</Link>
          {writable && <button className="btn btn-solid" disabled={busy}><Save size={15} />{busy ? 'Saving…' : `Save ${cfg.singular.toLowerCase()}`}</button>}
        </>} />
      <fieldset disabled={!writable} className="space-y-6">
        {!writable && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">Read only for your role.</p>}
        <Section title="Details" icon={FileText} tone="rose" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {textFields.map((f) => {
            const v = form[f.key]
            const wide = f.type === 'textarea' || f.type === 'idlist'
            return (
              <Field key={f.key} label={f.label} hint={'hint' in f ? f.hint : undefined} className={wide ? "sm:col-span-2 xl:col-span-3" : ""}>
                {f.type === 'textarea' ? <textarea rows={4} className="field" value={String(v ?? '')} onChange={(e) => set(f.key, e.target.value)} />
                  : f.type === 'select' ? <Select label={f.label} value={String(v ?? '')} onChange={(x) => set(f.key, x)} options={f.options.map(([value, label]) => ({ value, label }))} />
                  : <input className="field" type={f.type === 'datetime' ? 'datetime-local' : f.type === 'number' || f.type === 'money' ? 'number' : 'text'} step={f.type === 'money' ? '0.01' : undefined} min={f.type === 'money' || f.type === 'number' ? 0 : undefined}
                      value={String(v ?? '')} onChange={(e) => {
                        set(f.key, e.target.value)
                        if (isNew && cfg.slugFrom === f.key && 'slug' in form) set('slug', slugify(e.target.value))
                      }} disabled={!isNew && f.key === 'slug'} />}
              </Field>
            )
          })}
        </Section>
        {imageFields.length > 0 && (
          <Section title="Images" icon={ImageIcon} tone="violet" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {imageFields.map((f) => <SingleImage key={f.key} label={f.label} value={form[f.key] as string} folder={f.folder} onChange={(u) => set(f.key, u)} />)}
          </Section>
        )}
        {boolFields.length > 0 && (
          <Section title="Options" icon={SlidersHorizontal} tone="emerald" className="space-y-3">
            {boolFields.map((f) => <Switch key={f.key} checked={!!form[f.key]} onChange={(x) => set(f.key, x)} label={f.label} />)}
          </Section>
        )}
      </fieldset>
    </form>
  )
}

export const dateCol = (v: unknown) => (typeof v === 'number' ? fmtDate(v) : '—')
