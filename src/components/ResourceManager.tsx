import { Select } from './Select'
import { DatePicker } from './DatePicker'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useList, type Doc } from '../lib/hooks'
import { api } from '../lib/api'
import { errMsg, fmtDate, slugify, toPaise, toRupees } from '../lib/util'
import { useAuth } from '../lib/auth'
import type { Permission } from '../lib/permissions'
import { ArrowLeft, FileText, Image as ImageIcon, Pencil, Plus, Save, Search, SlidersHorizontal, Trash2 } from 'lucide-react'
import { Badge, Empty, ErrorBox, Field, IconButton, Meta, PageHeader, Section, Spinner, StatStrip, StatusToggle, Switch, useConfirm, useToast, type Stat } from './ui'
import { DataTable, type TableColumn } from './DataTable'
import { SingleImage } from './ImageUploader'
import { PickList } from './PickList'

type Rec = Record<string, unknown>

export type FieldDef =
  | { key: string; label: string; type: 'text' | 'textarea' | 'number' | 'money' | 'bool' | 'datetime' | 'idlist'; hint?: string; required?: boolean; upper?: boolean }
  | { key: string; label: string; type: 'select'; options: [string, string][]; hint?: string; required?: boolean }
  | { key: string; label: string; type: 'image'; folder: string; hint?: string }
  /** Choose records of another resource by name; holds their ids. */
  | { key: string; label: string; type: 'picklist'; endpoint: string; hint?: string; showIf?(form: Rec): boolean }

/** Values a status column switches between, e.g. `{ on: 'published', off: 'draft', onLabel: 'Published', offLabel: 'Draft' }`. */
export interface ToggleDef { on: unknown; off: unknown; onLabel: string; offLabel: string }

export interface ResourceConfig {
  /** API path of the list, e.g. '/api/admin/categories'. */
  endpoint: string
  /** Route of the list page, e.g. '/categories' (the editor lives at `<path>/new` and `<path>/:id`). */
  path: string
  title: string
  singular: string
  permission: Permission
  fields: FieldDef[]
  /** Fields shown in the table. A column with `toggle` shows an on/off switch (for editors) that saves straight away. */
  columns: { key: string; label: string; render?(v: unknown, row: Rec): ReactNode; toggle?: ToggleDef }[]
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
    if (f.type === 'money') out[f.key] = toRupees((v as number) || null) // empty stays empty, never 0
    else if (f.type === 'datetime') out[f.key] = v ? localInput(v as number) : ''
    else if (f.type === 'idlist') out[f.key] = Array.isArray(v) ? (v as string[]).join(', ') : ''
    else if (f.type === 'picklist') out[f.key] = Array.isArray(v) ? v : []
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


/** The field that names a record (not a sort number). */
const titleKeyOf = (cfg: ResourceConfig) => ['name', 'title', 'heading', 'code', 'author'].find((k) => cfg.fields.some((f) => f.key === k)) ?? cfg.fields[0].key

/** Headline counts for a resource list, from the common flags its rows carry. */
function resourceStats(cfg: ResourceConfig, rows: Rec[]): Stat[] {
  const now = Date.now()
  const has = (k: string) => cfg.fields.some((f) => f.key === k)
  const out: Stat[] = [{ label: `All ${cfg.title.toLowerCase()}`, value: rows.length, tone: 'brand' }]
  if (has('visible')) out.push({ label: 'Visible', value: rows.filter((r) => r.visible).length, hint: `${rows.filter((r) => !r.visible).length} hidden`, tone: 'ok' })
  if (has('featured')) out.push({ label: 'Featured', value: rows.filter((r) => r.featured).length, tone: 'warn' })
  if (has('status')) out.push({ label: 'Published', value: rows.filter((r) => r.status === 'published').length, hint: `${rows.filter((r) => r.status !== 'published').length} drafts`, tone: 'ok' })
  if (has('verified')) out.push({ label: 'Verified', value: rows.filter((r) => r.verified).length, tone: 'warn' })
  if (has('active')) out.push({ label: 'Active', value: rows.filter((r) => r.active).length, hint: `${rows.filter((r) => !r.active).length} inactive`, tone: 'ok' })
  if (has('endsAt')) out.push({ label: 'Running now', value: rows.filter((r) => (!r.startsAt || Number(r.startsAt) <= now) && (!r.endsAt || Number(r.endsAt) > now) && (r.active ?? r.status === 'published')).length, hint: 'Inside their dates' })
  if (rows.some((r) => typeof r.usedCount === 'number')) out.push({ label: 'Times used', value: rows.reduce((n, r) => n + (Number(r.usedCount) || 0), 0) })
  return out
}

export function ResourceManager({ cfg }: { cfg: ResourceConfig }) {
  const { can } = useAuth()
  const toast = useToast()
  const confirm = useConfirm()
  const nav = useNavigate()
  const { data, loading, error, reload } = useList<Rec>(cfg.endpoint)
  const writable = can(cfg.permission)

  async function remove(row: Doc<Rec>) {
    const name = String(row[titleCol.key] ?? '').trim()
    const ok = await confirm({
      title: `Delete ${cfg.singular.toLowerCase()}`,
      message: <>Are you sure you want to delete {name ? <b className="text-espresso">“{name}”</b> : `this ${cfg.singular.toLowerCase()}`}? This cannot be undone.</>,
      confirmLabel: 'Yes, delete it', icon: Trash2,
    })
    if (!ok) return
    try {
      await api(`${cfg.endpoint}/${row.id}`, { method: 'DELETE' })
      toast(`${cfg.singular} deleted`)
      reload()
    } catch (e) { toast(errMsg(e), 'error') }
  }

  // The column that names a row (not a sort number), and the first image to show beside it.
  const titleCol = cfg.columns.find((c) => c.key === titleKeyOf(cfg)) ?? cfg.columns.find((c) => c.key !== 'order') ?? cfg.columns[0]
  const imgKey = cfg.fields.find((f) => f.type === 'image')?.key
  const thumb = (r: Rec, cls: string) => imgKey ? (r[imgKey] ? <img src={String(r[imgKey])} alt="" className={`shrink-0 rounded-lg object-cover ${cls}`} /> : <div className={`shrink-0 rounded-lg bg-cream ${cls}`} />) : null
  // Saves one field straight from the list. The switch flips at once and flips back if the server refuses.
  async function setField(row: Doc<Rec>, key: string, value: unknown, label: string) {
    try {
      await api(`${cfg.endpoint}/${row.id}`, { method: 'PATCH', body: JSON.stringify({ [key]: value }) })
      toast(`${cfg.singular} ${label.toLowerCase()}`)
      reload()
    } catch (e) { toast(errMsg(e), 'error'); throw e }
  }
  const show = (c: ResourceConfig['columns'][number], r: Rec): ReactNode => {
    if (c.toggle) {
      const t = c.toggle, on = r[c.key] === t.on || (t.on === true && !!r[c.key])
      return writable
        ? <StatusToggle checked={on} onLabel={t.onLabel} offLabel={t.offLabel} onChange={(v) => setField(r as Doc<Rec>, c.key, v ? t.on : t.off, v ? t.onLabel : t.offLabel)} />
        : <Badge tone={on ? 'ok' : 'neutral'}>{on ? t.onLabel : t.offLabel}</Badge>
    }
    return c.render ? c.render(r[c.key], r) : String(r[c.key] ?? '—')
  }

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
        : (c.toggle || c.render ? show(c, r) : <span className={i === 0 ? 'font-medium' : ''}>{String(r[c.key] ?? '—')}</span>),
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
      {!loading && data.length > 0 && <StatStrip stats={resourceStats(cfg, data)} />}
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
  const [meta, setMeta] = useState<Rec | null>(null)
  const writable = can(cfg.permission)

  useEffect(() => {
    if (isNew) return
    api<Rec>(`${cfg.endpoint}/${id}`).then((row) => { setForm(toForm(cfg, row)); setMeta(row) }).catch((e) => setLoadErr(errMsg(e)))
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

  const isPublishing = (f: FieldDef) => f.type === 'bool' || f.type === 'datetime' || f.key === 'status' || f.key === 'order'
  const mainFields = cfg.fields.filter((f) => f.type !== 'image' && !isPublishing(f) && !f.key.startsWith('seo'))
  const seoFields = cfg.fields.filter((f) => f.key.startsWith('seo'))
  const imageFields = cfg.fields.filter((f): f is Extract<FieldDef, { type: 'image' }> => f.type === 'image')
  const boolFields = cfg.fields.filter((f) => f.type === 'bool')
  const sideFields = cfg.fields.filter((f) => f.type !== 'bool' && isPublishing(f))

  const input = (f: FieldDef, wideCls = 'sm:col-span-2') => {
    const v = form[f.key]
    if (f.type === 'picklist' && f.showIf && !f.showIf(form)) return null
    if (f.type === 'picklist') return <div key={f.key} className={`min-w-0 ${wideCls}`}><PickList label={f.label} hint={f.hint} endpoint={f.endpoint} value={v as string[]} onChange={(ids) => set(f.key, ids)} /></div>
    const wide = f.type === 'textarea' || f.type === 'idlist'
    return (
      <Field key={f.key} label={f.label} hint={'hint' in f ? f.hint : undefined} className={wide ? wideCls : ''}>
        {f.type === 'textarea' ? <textarea rows={f.key.startsWith('seo') ? 3 : 5} className="field" value={String(v ?? '')} onChange={(e) => set(f.key, e.target.value)} />
          : f.type === 'datetime' ? <DatePicker withTime ariaLabel={f.label} value={String(v ?? '')} onChange={(x) => set(f.key, x)} />
          : f.type === 'select' ? <Select label={f.label} value={String(v ?? '')} onChange={(x) => set(f.key, x)} options={f.options.map(([value, label]) => ({ value, label }))} />
          : <input className="field" type={f.type === 'number' || f.type === 'money' ? 'number' : 'text'} step={f.type === 'money' ? '0.01' : undefined} min={f.type === 'money' || f.type === 'number' ? 0 : undefined}
              value={String(v ?? '')} onChange={(e) => {
                set(f.key, e.target.value)
                if (isNew && cfg.slugFrom === f.key && 'slug' in form) set('slug', slugify(e.target.value))
              }} disabled={!isNew && f.key === 'slug'} />}
      </Field>
    )
  }

  // Preview: what the record will look like, from whatever the form holds right now.
  const titleKey = titleKeyOf(cfg)
  const cover = imageFields.map((f) => form[f.key]).find(Boolean) as string | undefined
  const blurb = String(form.description ?? form.quote ?? '').trim()
  const live = form.status ? form.status === 'published' : form.active ?? form.visible
  const coupon = 'type' in form && 'value' in form ? (form.type === 'percent' ? `${form.value || 0}% off` : `₹${form.value || 0} off`) : null

  return (
    <form onSubmit={(e) => { e.preventDefault(); void save() }}>
      <PageHeader sticky title={isNew ? `New ${cfg.singular.toLowerCase()}` : String(form[titleKey] || `Edit ${cfg.singular.toLowerCase()}`)} subtitle={isNew ? cfg.description : `Editing ${cfg.singular.toLowerCase()}`} back={back}
        actions={<>
          <Link to={cfg.path} className="btn">Cancel</Link>
          {writable && <button className="btn btn-solid" disabled={busy}><Save size={15} />{busy ? 'Saving…' : `Save ${cfg.singular.toLowerCase()}`}</button>}
        </>} />
      {!writable && <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">Read only for your role.</p>}
      <fieldset disabled={!writable} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] 2xl:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="min-w-0 space-y-6">
          <Section title="Details" hint={isNew ? undefined : cfg.description} icon={FileText} tone="rose" className="grid gap-4 sm:grid-cols-2">
            {mainFields.map((f) => input(f))}
          </Section>
          {imageFields.length > 0 && (
            <Section title={imageFields.length > 1 ? 'Artwork' : 'Image'} hint={imageFields.length > 1 ? 'Upload a version for each screen size.' : 'Shown on the storefront wherever this appears.'} icon={ImageIcon} tone="violet" className={`grid gap-4 ${imageFields.length > 1 ? 'sm:grid-cols-2' : ''}`}>
              {imageFields.map((f) => <SingleImage key={f.key} label={f.label} hint={f.hint} value={form[f.key] as string} folder={f.folder} onChange={(u) => set(f.key, u)} />)}
            </Section>
          )}
          {seoFields.length > 0 && (
            <Section title="Search appearance" hint="How this page looks in Google results." icon={Search} tone="sky" className="space-y-4">
              {seoFields.map((f) => input(f, ''))}
              <div className="rounded-xl border border-line bg-white p-3.5">
                <p className="truncate text-[0.95rem] text-[#1a0dab]">{String(form.seoTitle || form[titleKey] || 'Page title')}</p>
                <p className="truncate text-xs text-[#006621]">zebelladesigns.com{cfg.path}/{String(form.slug || 'slug')}</p>
                <p className="mt-0.5 line-clamp-2 text-xs text-taupe-deep">{String(form.seoDescription || blurb || 'A short description shows here.')}</p>
              </div>
            </Section>
          )}
        </div>

        <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
          <section className="card overflow-hidden !p-0">
            {imageFields.length > 0 && (
              // The whole picture at its own shape (categories are portrait, ads are wide), so nothing is cut off.
              <div className="relative bg-cream">
                {cover ? <img src={cover} alt="" className="mx-auto block h-auto max-h-[32rem] w-full object-contain" /> : <div className="grid aspect-[4/3] place-items-center text-sm text-taupe-deep">No image yet</div>}
              </div>
            )}
            <div className="p-4">
              <div className="flex items-center justify-between gap-2"><p className="eyebrow !text-[0.6rem]">Preview</p>{live !== undefined && <Badge tone={live ? 'ok' : 'neutral'}>{live ? 'Live' : 'Not live'}</Badge>}</div>
              <p className="mt-1.5 break-words font-serif text-xl leading-snug text-espresso">{String(form[titleKey] || `Untitled ${cfg.singular.toLowerCase()}`)}</p>
              {coupon && <p className="mt-1 text-lg font-semibold text-gold-deep">{coupon}</p>}
              {'slug' in form && <p className="mt-0.5 truncate text-xs text-taupe-deep">/{String(form.slug || '')}</p>}
              {blurb && <p className="mt-2 line-clamp-4 text-sm text-taupe-deep">“{blurb}”</p>}
            </div>
          </section>
          {(boolFields.length > 0 || sideFields.length > 0) && (
            <Section title="Publishing" icon={SlidersHorizontal} tone="emerald" className="space-y-3">
              {boolFields.map((f) => <Switch key={f.key} checked={!!form[f.key]} onChange={(x) => set(f.key, x)} label={f.label} />)}
              {sideFields.length > 0 && <div className="grid gap-3 pt-1">{sideFields.map((f) => input(f, ''))}</div>}
            </Section>
          )}
          {!isNew && meta && (
            <section className="card">
              <p className="eyebrow mb-1 !text-[0.6rem]">Record</p>
              <Meta items={[
                ...(meta.createdAt ? [['Created', fmtDate(Number(meta.createdAt))] as [string, ReactNode]] : []),
                ...(meta.updatedAt ? [['Last saved', fmtDate(Number(meta.updatedAt))] as [string, ReactNode]] : []),
                ['ID', <code key="id" className="text-xs">{String(id)}</code>],
              ]} />
            </section>
          )}
        </aside>
      </fieldset>
    </form>
  )
}

export const dateCol = (v: unknown) => (typeof v === 'number' ? fmtDate(v) : '—')
