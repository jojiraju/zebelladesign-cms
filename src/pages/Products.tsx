import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useList, type Doc } from '../lib/hooks'
import { useAuth } from '../lib/auth'
import { api } from '../lib/api'
import { errMsg, formatINR, slugify, toPaise, toRupees } from '../lib/util'
import { Archive, ArrowLeft, Clapperboard, Eye, FileText, FolderTree, Image as ImageIcon, LayoutGrid, Layers, List, Pencil, Plus, Save, Search, Tag, Trash2 } from 'lucide-react'
import { Badge, Empty, ErrorBox, Field, IconButton, PageHeader, Section, Spinner, StatStrip, StatusToggle, Switch, Tabs, useConfirm, useToast } from '../components/ui'
import { DataTable, type TableColumn } from '../components/DataTable'
import { RichField } from '../components/RichText'
import { Tip } from '../components/Tip'
import { Select } from '../components/Select'
import { GalleryEditor, VideoField, type Img } from '../components/ImageUploader'

interface Variant { id: string; sku: string; size?: string; color?: string; colorHex?: string; stock: number; reserved: number }
interface Product {
  name: string; slug: string; sku: string; description: string; fabric?: string; care?: string; sizeGuide?: string
  categoryId: string; categorySlug: string; collectionIds: string[]; images: Img[]; videoUrl?: string
  price: number; salePrice?: number | null; variants: Variant[]; lowStockThreshold: number
  status: 'draft' | 'published' | 'archived'; featured: boolean; newArrival: boolean; bestSeller: boolean; soldCount: number
  seo?: { title?: string; description?: string }; isDemo?: boolean; createdAt?: number
}

const totalStock = (p: Pick<Product, 'variants'>) => (p.variants ?? []).reduce((n, v) => n + (v.stock - v.reserved), 0)

/* ============================== list ============================== */
export function ProductsPage() {
  const { can } = useAuth()
  const toast = useToast()
  const confirm = useConfirm()
  const { data, loading, error, reload } = useList<Product>('/api/admin/products', { limit: 2000 })
  const [status, setStatus] = useState('all')
  const [layout, setLayoutState] = useState<'grid' | 'list'>(() => { try { return localStorage.getItem('zb.products.layout') === 'list' ? 'list' : 'grid' } catch { return 'grid' } })
  const setLayout = (v: 'grid' | 'list') => { setLayoutState(v); try { localStorage.setItem('zb.products.layout', v) } catch { /* private mode */ } }
  const nav = useNavigate()
  const [focus, setFocus] = useState<'' | 'low' | 'out' | 'reel'>('')
  const isLow = (p: Product) => { const n = totalStock(p); return n > 0 && n <= p.lowStockThreshold }
  const isOut = (p: Product) => totalStock(p) <= 0
  const rows = useMemo(
    () => data
      .filter((p) => status === 'all' || p.status === status)
      .filter((p) => !focus || (focus === 'low' ? isLow(p) : focus === 'out' ? isOut(p) : !!p.videoUrl))
      .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0)),
    [data, status, focus], // eslint-disable-line react-hooks/exhaustive-deps
  )
  const live = data.filter((p) => p.status !== 'archived')
  const toggle = (f: typeof focus) => setFocus((x) => (x === f ? '' : f))
  const writable = can('catalog:write')

  async function setProductStatus(id: string, next: Product['status']) {
    try { await api(`/api/admin/products/${id}`, { method: 'PATCH', body: JSON.stringify({ status: next }) }); toast(next === 'published' ? 'Product published' : next === 'archived' ? 'Product archived' : 'Product moved to draft'); reload() } catch (e) { toast(errMsg(e), 'error'); throw e }
  }

  async function deleteProduct(id: string) {
    try { await api(`/api/admin/products/${id}`, { method: 'DELETE' }); toast('Product deleted'); reload() } catch (e) { toast(errMsg(e), 'error') }
  }

  const columns: TableColumn<Doc<Product>>[] = [
    { id: 'name', name: 'Product', sortable: true, selector: (p) => p.name, grow: 2.4, minWidth: '260px', cell: (p) => (
      <div className="flex min-w-0 items-center gap-3">
        {p.images?.[0] ? <img src={p.images[0].url} alt="" className="h-14 w-11 shrink-0 rounded-lg object-cover" /> : <div className="h-14 w-11 shrink-0 rounded-lg bg-cream" />}
        <div className="min-w-0"><Link className="link block truncate" to={`/products/${p.id}`}>{p.name}</Link><p className="truncate text-xs text-taupe-deep">{p.sku}{p.isDemo && ' · DEMO'}</p></div>
      </div>) },
    { id: 'price', name: 'Price', sortable: true, selector: (p) => p.salePrice && p.salePrice < p.price ? p.salePrice : p.price, minWidth: '120px', cell: (p) => (p.salePrice && p.salePrice < p.price ? <span><b>{formatINR(p.salePrice)}</b> <s className="text-xs text-taupe-deep">{formatINR(p.price)}</s></span> : formatINR(p.price)) },
    { id: 'stock', name: 'Available', sortable: true, selector: (p) => totalStock(p), minWidth: '120px', cell: (p) => { const n = totalStock(p); return n <= 0 ? <Badge tone="bad">Sold out</Badge> : n <= p.lowStockThreshold ? <Badge tone="warn">{n} low</Badge> : <b>{n}</b> } },
    { id: 'status', name: 'Status', sortable: true, selector: (p) => p.status, minWidth: '120px', cell: (p) => p.status === 'archived' || !writable
      ? <Badge tone={p.status === 'published' ? 'ok' : p.status === 'archived' ? 'bad' : 'neutral'}>{p.status}</Badge>
      : <StatusToggle checked={p.status === 'published'} onLabel="Published" offLabel="Draft" onChange={(v) => setProductStatus(p.id, v ? 'published' : 'draft')} /> },
    { name: '', right: true, minWidth: '150px', cell: (p) => !writable ? null : (
      <div className="flex gap-1.5">
        <IconButton label="Edit" to={`/products/${p.id}`} tone="brand"><Pencil size={15} /></IconButton>
        {p.status === 'archived' && <IconButton label="Restore as draft" onClick={() => void setProductStatus(p.id, 'draft').catch(() => undefined)}><Eye size={15} /></IconButton>}
        {/* Ordered products are only ever archived, so order history stays intact. Archived ones that never sold
            can be deleted for good (the API also refuses anything that appears in any order). */}
        {p.status === 'archived' && !p.soldCount && <IconButton label="Delete permanently" tone="danger" onClick={() => void confirm({
          title: 'Delete permanently',
          message: <>Delete <b className="text-espresso">“{p.name}”</b> for good? Its photos and details are removed and this can’t be undone. Products that are in any customer order can’t be deleted.</>,
          confirmLabel: 'Yes, delete it', icon: Trash2,
        }).then((ok) => { if (ok) return deleteProduct(p.id) }).catch(() => undefined)}><Trash2 size={15} /></IconButton>}
        {p.status !== 'archived' && <IconButton label="Archive" tone="danger" onClick={() => void confirm({
          title: 'Archive product',
          message: <>Archive <b className="text-espresso">“{p.name}”</b>? It disappears from the website but keeps its order history. You can restore it later.</>,
          confirmLabel: 'Yes, archive it', icon: Archive,
        }).then((ok) => { if (ok) return setProductStatus(p.id, 'archived') }).catch(() => undefined)}><Archive size={15} /></IconButton>}
      </div>) },
  ]

  const statusBadge = (p: Product) => <Badge tone={p.status === 'published' ? 'ok' : p.status === 'archived' ? 'bad' : 'neutral'}>{p.status}</Badge>
  const priceOf = (p: Product) => (p.salePrice && p.salePrice < p.price
    ? <span className="whitespace-nowrap"><b>{formatINR(p.salePrice)}</b> <s className="text-xs text-taupe-deep">{formatINR(p.price)}</s></span>
    : <b className="whitespace-nowrap">{formatINR(p.price)}</b>)
  const stockOf = (p: Product) => { const n = totalStock(p); return n <= 0 ? <span className="text-danger">Sold out</span> : n <= p.lowStockThreshold ? <span className="text-amber-700">{n} left · low</span> : <span>{n} in stock</span> }
  const actionsOf = (p: Doc<Product>) => columns[columns.length - 1].cell!(p, 0, columns[columns.length - 1], 'actions')

  const mobileCard = (p: Doc<Product>) => (
    <div className="flex gap-3.5">
      {p.images?.[0] ? <img src={p.images[0].url} alt="" className="h-28 w-[5.25rem] shrink-0 rounded-xl object-cover object-top" /> : <div className="h-28 w-[5.25rem] shrink-0 rounded-xl bg-cream" />}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-2"><p className="line-clamp-2 font-serif text-[1.05rem] leading-snug text-espresso">{p.name}</p>{statusBadge(p)}</div>
        <p className="mt-0.5 text-[0.7rem] uppercase tracking-[0.14em] text-taupe">{p.sku}{p.isDemo && ' · demo'}</p>
        <p className="mt-1.5 text-sm">{priceOf(p)}</p>
        <div className="mt-auto flex items-end justify-between gap-2 pt-2"><span className="text-xs text-taupe-deep">{stockOf(p)}</span><div onClick={(e) => e.stopPropagation()}>{actionsOf(p)}</div></div>
      </div>
    </div>
  )

  const lookbook = (list: Doc<Product>[]) => (
    <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
      {list.map((p, i) => (
        <li key={p.id} className="anim-up" style={{ '--i': Math.min(i, 10) } as React.CSSProperties}>
          <div className="look-card cursor-pointer" onClick={() => nav(`/products/${p.id}`)}>
            <div className="relative aspect-[3/4] overflow-hidden bg-cream">
              {p.images?.[0] && <img src={p.images[0].url} alt="" className="h-full w-full object-cover object-top" loading="lazy" />}
              <span className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/45 to-transparent" />
              <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1">{statusBadge(p)}{p.videoUrl && <Badge tone="brand">reel</Badge>}</div>
              {writable && <div className="look-actions absolute right-2.5 top-2.5 rounded-xl bg-white/90 p-1 shadow backdrop-blur" onClick={(e) => e.stopPropagation()}>{actionsOf(p)}</div>}
              <span className="absolute bottom-2.5 left-3 text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-white/90">{stockOf(p)}</span>
            </div>
            <div className="p-3.5">
              <Link to={`/products/${p.id}`} className="line-clamp-1 font-serif text-[1.05rem] text-espresso hover:text-gold-deep" onClick={(e) => e.stopPropagation()}>{p.name}</Link>
              <div className="mt-1 flex items-baseline justify-between gap-2 text-sm"><span className="truncate text-[0.68rem] uppercase tracking-[0.14em] text-taupe">{p.sku}</span>{priceOf(p)}</div>
            </div>
          </div>
        </li>
      ))}
    </ul>
  )

  return (
    <div>
      <PageHeader title="Products" subtitle={`${data.length} pieces in the collection`} actions={writable && <Link to="/products/new" className="btn btn-solid"><Plus size={16} /><span className="hidden sm:inline">New product</span><span className="sm:hidden">New</span></Link>} />
      {error && <ErrorBox message={error} />}
      <StatStrip stats={[
        { label: 'On the storefront', value: data.filter((p) => p.status === 'published').length, hint: `${data.filter((p) => p.status === 'draft').length} drafts waiting`, tone: 'ok' },
        { label: 'Low stock', value: live.filter(isLow).length, hint: 'Tap to show', tone: 'warn', active: focus === 'low', onClick: () => toggle('low') },
        { label: 'Sold out', value: live.filter(isOut).length, hint: 'Tap to show', tone: 'bad', active: focus === 'out', onClick: () => toggle('out') },
        { label: 'With a reel', value: live.filter((p) => p.videoUrl).length, hint: 'Shop From Reels', tone: 'brand', active: focus === 'reel', onClick: () => toggle('reel') },
        { label: 'Units available', value: live.reduce((n, p) => n + Math.max(0, totalStock(p)), 0).toLocaleString('en-IN'), hint: `${live.length} live pieces` },
      ]} />
      <Tabs value={status} onChange={setStatus} items={(['all', 'published', 'draft', 'archived'] as const).map((v) => ({ value: v, label: v === 'all' ? 'All' : v[0].toUpperCase() + v.slice(1), count: v === 'all' ? data.length : data.filter((x) => x.status === v).length }))} />
      <DataTable columns={columns} data={rows} loading={loading} searchText={(p) => `${p.name} ${p.sku}`} searchPlaceholder="Search name or SKU" onRowClicked={(p) => nav(`/products/${p.id}`)}
        mobileCard={mobileCard} view={layout === 'grid' ? lookbook : undefined} perPage={layout === 'grid' ? 1000 : 10}
        filters={<div className="seg !hidden md:!inline-flex" role="group" aria-label="Layout">
          <Tip title="Lookbook grid"><button type="button" aria-pressed={layout === 'grid'} aria-label="Lookbook grid" onClick={() => setLayout('grid')}><LayoutGrid size={16} /></button></Tip>
          <Tip title="Table"><button type="button" aria-pressed={layout === 'list'} aria-label="Table" onClick={() => setLayout('list')}><List size={16} /></button></Tip>
        </div>}
        empty={data.length ? 'No products match.' : <Empty title="No products yet" text="Add your first product to start selling. Upload photography, set sizes and stock, then publish.">{writable && <Link to="/products/new" className="btn btn-solid">Add your first product</Link>}</Empty>} />
    </div>
  )
}


/** Live shopper's-eye card of the product as it is being edited. */
function ProductPreview({ p, price, sale, compact = false }: { p: Product; price: string; sale: string; compact?: boolean }) {
  const now = toPaise(sale) > 0 && toPaise(sale) < toPaise(price) ? toPaise(sale) : toPaise(price)
  const off = now < toPaise(price) ? Math.round((1 - now / toPaise(price)) * 100) : 0
  const cover = p.images[0]?.url
  const stock = totalStock(p)
  const tone = p.status === 'published' ? 'ok' : p.status === 'archived' ? 'bad' : 'neutral'
  if (compact) return (
    <div className="card mb-5 flex items-center gap-3 !p-3 lg:hidden">
      {cover ? <img src={cover} alt="" className="h-16 w-12 shrink-0 rounded-lg object-cover object-top" /> : <div className="h-16 w-12 shrink-0 rounded-lg bg-cream" />}
      <div className="min-w-0 flex-1">
        <p className="truncate font-serif text-base text-espresso">{p.name || 'Untitled piece'}</p>
        <p className="text-sm">{now > 0 ? <b>{formatINR(now)}</b> : <span className="text-taupe-deep">No price yet</span>}{off > 0 && <span className="ml-1.5 text-xs text-gold-deep">{off}% off</span>}</p>
      </div>
      <Badge tone={tone}>{p.status}</Badge>
    </div>
  )
  return (
    <section className="card overflow-hidden !p-0">
      <div className="relative aspect-[5/6] bg-cream">
        {cover ? <img src={cover} alt="" className="h-full w-full object-cover object-top" /> : <div className="grid h-full place-items-center text-sm text-taupe-deep">Add images to see the cover</div>}
        <span className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/50 to-transparent" />
        <div className="absolute left-3 top-3 flex flex-wrap gap-1"><Badge tone={tone}>{p.status}</Badge>{p.newArrival && <Badge tone="brand">new</Badge>}{p.bestSeller && <Badge tone="brand">best seller</Badge>}{p.videoUrl && <Badge tone="brand">reel</Badge>}</div>
        <p className="absolute bottom-3 left-4 text-[0.62rem] font-semibold uppercase tracking-[0.2em] text-white/90">{p.images.length} {p.images.length === 1 ? 'image' : 'images'}</p>
      </div>
      <div className="p-4">
        <p className="eyebrow !text-[0.6rem]">Preview</p>
        <p className="mt-1 font-serif text-xl leading-snug text-espresso">{p.name || 'Untitled piece'}</p>
        <p className="mt-1.5 flex flex-wrap items-baseline gap-2">
          {now > 0 ? <b className="text-lg">{formatINR(now)}</b> : <span className="text-sm text-taupe-deep">Set a price</span>}
          {off > 0 && <><s className="text-sm text-taupe-deep">{formatINR(toPaise(price))}</s><span className="text-xs font-semibold text-gold-deep">{off}% off</span></>}
        </p>
        <p className="mt-2 text-xs text-taupe-deep">{p.variants.length} {p.variants.length === 1 ? 'variant' : 'variants'} · {stock <= 0 ? 'sold out' : `${stock} available`}</p>
      </div>
    </section>
  )
}

const variantName = (v: Variant) => [v.size, v.color].filter(Boolean).join(' / ') || 'Default'

/** Stock of a saved variant, with a link to change it on the Update stock page (where changes are logged). */
function StockCell({ v, pid }: { v: Variant; pid: string }) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap pb-2 text-sm sm:pb-0">
      <span><b>{v.stock}</b> <span className="text-xs text-taupe-deep">({v.reserved} held)</span></span>
      <Link to={`/inventory/${pid}/adjust?v=${encodeURIComponent(v.id)}`} className="btn btn-sm">Update</Link>
    </span>
  )
}

/* ============================== editor ============================== */
const blank: Product = {
  name: '', slug: '', sku: '', description: '', fabric: '', care: '', sizeGuide: '', categoryId: '', categorySlug: '', collectionIds: [], images: [],
  videoUrl: '', price: 0, salePrice: null, variants: [], lowStockThreshold: 2, status: 'draft', featured: false, newArrival: false, bestSeller: false, soldCount: 0, seo: {},
}

export function ProductEditorPage() {
  const { id } = useParams()
  const isNew = !id || id === 'new'
  const nav = useNavigate()
  const toast = useToast()
  const { can } = useAuth()
  const [p, setP] = useState<Product | null>(isNew ? blank : null)
  const [price, setPrice] = useState('')
  const [sale, setSale] = useState('')
  const [loadErr, setLoadErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [videoBusy, setVideoBusy] = useState(false) // a video upload is still running
  const [sizesText, setSizesText] = useState('')
  const [colorsText, setColorsText] = useState('')
  const cats = useList<{ name: string; slug: string }>('/api/admin/categories')
  const cols = useList<{ name: string }>('/api/admin/collections')
  const [uploadId] = useState(() => crypto.randomUUID()) // a folder for this product's uploads before it has an ID
  const pid = isNew ? uploadId : id!

  useEffect(() => {
    if (isNew) return
    api<Product>(`/api/admin/products/${id}`).then((d) => {
      setP(d); setPrice(toRupees(d.price)); setSale(toRupees(d.salePrice))
    }).catch((e) => setLoadErr(errMsg(e)))
  }, [id, isNew])

  if (loadErr) return <ErrorBox message={loadErr} />
  if (!p) return <Spinner />
  const writable = can('catalog:write')
  const set = <K extends keyof Product>(k: K, v: Product[K]) => setP((s) => (s ? { ...s, [k]: v } : s))

  function generateVariants() {
    const sizes = sizesText.split(',').map((s) => s.trim()).filter(Boolean)
    const colors = colorsText.split(',').map((s) => s.trim()).filter(Boolean)
    const combos: { size?: string; color?: string }[] = []
    for (const s of sizes.length ? sizes : [undefined]) for (const c of colors.length ? colors : [undefined]) combos.push({ size: s, color: c })
    // Match existing rows by what they show, not their ID: a renamed row keeps its old ID.
    const same = (a?: string, b?: string) => (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase()
    const used = new Set(p!.variants.map((v) => v.id))
    const next: Variant[] = combos.map(({ size, color }) => {
      const found = p!.variants.find((v) => same(v.size, size) && same(v.color, color))
      if (found) return found
      const base = slugify([size, color].filter(Boolean).join('-')) || 'default'
      let vid = base
      for (let n = 2; used.has(vid); n++) vid = `${base}-${n}`
      used.add(vid)
      return { id: vid, sku: [p!.sku, size, color].filter(Boolean).join('-').toUpperCase().replace(/\s+/g, ''), size, color, stock: 0, reserved: 0 }
    })
    set('variants', next)
  }
  const patchVariant = (vid: string, patch: Partial<Variant>) => set('variants', p.variants.map((v) => (v.id === vid ? { ...v, ...patch } : v)))

  async function save() {
    if (!p) return
    if (videoBusy) return toast('Wait for the video to finish uploading.', 'error')
    const errs: string[] = []
    if (!p.name.trim()) errs.push('Name is required.')
    if (!p.sku.trim()) errs.push('SKU is required.')
    if (!p.categoryId) errs.push('Choose a category.')
    if (toPaise(price) <= 0) errs.push('Enter a price above zero.')
    if (sale && toPaise(sale) >= toPaise(price)) errs.push('Sale price must be lower than the regular price (or leave it empty).')
    if (!p.variants.length) errs.push('Add at least one size/colour variant (or generate a single default one).')
    const labels = p.variants.map((v) => `${(v.size ?? '').trim().toLowerCase()}|${(v.color ?? '').trim().toLowerCase()}`)
    const dup = p.variants.find((_, i) => labels.indexOf(labels[i]) !== i)
    if (dup) errs.push(`"${variantName(dup)}" is listed twice. Change the size or colour of one of them.`)
    if (p.status === 'published' && !p.images.length) errs.push('Add at least one image before publishing.')
    if (errs.length) return toast(errs[0], 'error')
    setBusy(true)
    try {
      // The server checks the slug and keeps live stock counts, so a stale form can't overwrite them.
      const body = { ...p, price: toPaise(price), salePrice: sale ? toPaise(sale) : null, videoUrl: p.videoUrl || '' }
      await api(isNew ? '/api/admin/products' : `/api/admin/products/${id}`, { method: isNew ? 'POST' : 'PUT', body: JSON.stringify(body) })
      toast('Product saved')
      nav('/products')
    } catch (e) { toast(errMsg(e), 'error') } finally { setBusy(false) }
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); void save() }}>
      <PageHeader sticky title={isNew ? 'New product' : p.name || 'Edit product'} subtitle={p.isDemo ? 'Demo product (development seed data)' : isNew ? 'Fill in the details, then save. You can publish later.' : `Editing · ${p.sku}`}
        back={<Link to="/products" className="link inline-flex items-center gap-1 text-sm"><ArrowLeft size={14} />All products</Link>}
        actions={<><Link to="/products" className="btn">Cancel</Link>{writable && <button className="btn btn-solid" disabled={busy || videoBusy}><Save size={15} />{busy ? 'Saving…' : videoBusy ? 'Uploading video…' : 'Save product'}</button>}</>} />
      <ProductPreview p={p} price={price} sale={sale} compact />
      <fieldset disabled={!writable} className="grid gap-6 lg:grid-cols-[1fr_22rem] 2xl:grid-cols-[1fr_24rem]">
        <div className="min-w-0 space-y-6">
          <Section title="Basic information" hint="Name, URL and the story behind the piece." icon={FileText} tone="rose" className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" className="sm:col-span-2"><input className="field" value={p.name} onChange={(e) => { set('name', e.target.value); if (isNew) set('slug', slugify(e.target.value)) }} /></Field>
            <Field label="URL slug" hint="/products/<slug>"><input className="field" value={p.slug} onChange={(e) => set('slug', slugify(e.target.value))} /></Field>
            <Field label="SKU"><input className="field" value={p.sku} onChange={(e) => set('sku', e.target.value.toUpperCase())} /></Field>
            <RichField label="Description" className="sm:col-span-2" minHeight="10rem" placeholder="Describe the design, fit and feel…" value={p.description} onChange={(v) => set('description', v)} />
            <RichField label="Fabric details" value={p.fabric ?? ''} onChange={(v) => set('fabric', v)} placeholder="Fabric, lining, embellishment…" minHeight="6rem" />
            <RichField label="Care instructions" value={p.care ?? ''} onChange={(v) => set('care', v)} placeholder="Dry clean only…" minHeight="6rem" />
            <RichField label="Size guide (optional)" className="sm:col-span-2" value={p.sizeGuide ?? ''} onChange={(v) => set('sizeGuide', v)} placeholder="Measurements and fit notes" minHeight="6rem" />
          </Section>

          <Section title="Images" hint="The first image is the cover — hover an image to reorder or remove it." icon={ImageIcon} tone="violet">
            <GalleryEditor images={p.images} onChange={(v) => set('images', v)} folder={`products/${pid}`}
              hint="Recommended 1200 × 1600 px (portrait 3 : 4), the same size for every photo. Used on phones and computers alike. Keep the outfit centred with a little space around it, because the large view on computers trims a bit from the top and bottom." />
          </Section>

          <Section title="Reel" hint="A short video of this piece for Shop From Reels." icon={Clapperboard} tone="rose">
            <ul className="mb-4 list-disc space-y-1 pl-5 text-[0.8rem] text-taupe-deep">
              <li>Plays on the <b>Shop From Reels</b> page (/shop-from-reels) with a buy card for this product, and in the homepage reels strip, which shows the first 12 reels. It also shows in the product page gallery.</li>
              <li>Best as a vertical (9:16) clip of 10–30 seconds. Reels play muted until the shopper turns the sound on.</li>
              <li>No reel? The product still appears in Shop From Reels with its cover photo.</li>
            </ul>
            <VideoField label="Reel video (optional, MP4/WebM up to 50 MB)" value={p.videoUrl} onChange={(url) => set('videoUrl', url)} folder={`products/${pid}`} onBusyChange={setVideoBusy} />
          </Section>

          <Section title="Sizes, colours & stock" hint="Enter comma-separated lists and generate variants. Existing variants keep their stock." icon={Layers} tone="emerald">
            <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
              <Field label="Sizes"><input className="field" placeholder="S, M, L, XL" value={sizesText} onChange={(e) => setSizesText(e.target.value)} /></Field>
              <Field label="Colours"><input className="field" placeholder="Ivory, Wine" value={colorsText} onChange={(e) => setColorsText(e.target.value)} /></Field>
              <button type="button" className="btn" onClick={generateVariants}>Generate</button>
            </div>
            {p.variants.length > 0 && (
              <>
              <ul className="mt-5 space-y-2.5 sm:hidden">
                {p.variants.map((v) => (
                  <li key={v.id} className="rounded-xl border border-line bg-white p-3">
                    <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
                      <label className="block"><span className="label !text-[0.68rem]">Size</span><input className="field" value={v.size ?? ''} placeholder="—" onChange={(e) => patchVariant(v.id, { size: e.target.value || undefined })} /></label>
                      <label className="block"><span className="label !text-[0.68rem]">Colour</span><input className="field" value={v.color ?? ''} placeholder="—" onChange={(e) => patchVariant(v.id, { color: e.target.value || undefined })} /></label>
                      {v.color ? <input type="color" aria-label={`Swatch for ${v.color}`} value={v.colorHex || '#d8cbb8'} onChange={(e) => patchVariant(v.id, { colorHex: e.target.value })} className="mb-1 h-9 w-10 rounded" /> : <span className="w-10" />}
                    </div>
                    <div className="mt-2 grid grid-cols-[1fr_auto] items-end gap-2">
                      <label className="block"><span className="label !text-[0.68rem]">SKU</span><input className="field" value={v.sku} onChange={(e) => patchVariant(v.id, { sku: e.target.value.toUpperCase() })} /></label>
                      {isNew
                        ? <label className="block"><span className="label !text-[0.68rem]">Stock</span><input type="number" min={0} className="field w-24" value={v.stock} onChange={(e) => patchVariant(v.id, { stock: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} /></label>
                        : <StockCell v={v} pid={id!} />}
                    </div>
                  </li>
                ))}
              </ul>
              <div className="mt-5 hidden overflow-x-auto rounded-xl border border-line sm:block">
                <table className="w-full min-w-[40rem] border-collapse">
                  <thead><tr><th className="th">Size</th><th className="th">Colour</th><th className="th">SKU</th><th className="th">Swatch</th><th className="th">Stock</th></tr></thead>
                  <tbody>
                    {p.variants.map((v) => (
                      <tr key={v.id}>
                        <td className="td"><input className="field !min-h-9 w-24" aria-label="Size" value={v.size ?? ''} placeholder="—" onChange={(e) => patchVariant(v.id, { size: e.target.value || undefined })} /></td>
                        <td className="td"><input className="field !min-h-9 w-32" aria-label="Colour" value={v.color ?? ''} placeholder="—" onChange={(e) => patchVariant(v.id, { color: e.target.value || undefined })} /></td>
                        <td className="td"><input className="field !min-h-9" value={v.sku} onChange={(e) => patchVariant(v.id, { sku: e.target.value.toUpperCase() })} /></td>
                        <td className="td">{v.color ? <input type="color" aria-label={`Swatch for ${v.color}`} value={v.colorHex || '#d8cbb8'} onChange={(e) => patchVariant(v.id, { colorHex: e.target.value })} className="h-9 w-14" /> : '—'}</td>
                        <td className="td">
                          {isNew
                            ? <input type="number" min={0} className="field !min-h-9 w-24" value={v.stock} onChange={(e) => patchVariant(v.id, { stock: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} />
                            : <StockCell v={v} pid={id!} />}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!isNew && <p className="mt-2 text-xs text-taupe-deep">Fix a size or colour name by typing over it, then save; its stock stays the same. To change stock, tap <b>Update</b> next to the number, so every change is logged.</p>}
              </>
            )}
          </Section>
        </div>

        <aside className="space-y-6">
          <div className="hidden lg:block"><ProductPreview p={p} price={price} sale={sale} /></div>
          <Section title="Publishing & pricing" icon={Tag} tone="amber" className="space-y-4">
            <div>
              <span className="label">Status</span>
              <div className="grid grid-cols-3 gap-1 rounded-xl border border-line bg-ivory p-1">
                {(['draft', 'published', 'archived'] as const).map((st) => (
                  <button type="button" key={st} onClick={() => set('status', st)} className={`rounded-lg py-2 text-xs font-semibold capitalize tracking-wide transition ${p.status === st ? (st === 'published' ? 'bg-espresso text-[#f3e3c3] shadow' : st === 'archived' ? 'bg-[#fbeeec] text-danger shadow-sm' : 'bg-white text-ink shadow') : 'text-taupe-deep hover:text-ink'}`}>{st}</button>
                ))}
              </div>
            </div>
            <Field label="Regular price (₹)"><input type="number" min={0} step="0.01" className="field" value={price} onChange={(e) => setPrice(e.target.value)} /></Field>
            <Field label="Sale price (₹)" hint="Optional. Only shown as a discount when lower than the regular price."><input type="number" min={0} step="0.01" className="field" value={sale} onChange={(e) => setSale(e.target.value)} /></Field>
            <Field label="Low-stock alert at"><input type="number" min={0} className="field" value={p.lowStockThreshold} onChange={(e) => set('lowStockThreshold', Math.max(0, Number(e.target.value) || 0))} /></Field>
          </Section>
          <Section title="Organisation" icon={FolderTree} tone="sky" className="space-y-4">
            <Field label="Category">
              <Select label="Category" value={p.categoryId} onChange={(v) => set('categoryId', v)} placeholder="Select a category…" options={cats.data.map((c) => ({ value: c.id, label: c.name }))} />
              {!cats.loading && !cats.data.length && <span className="mt-1 block text-xs text-danger">Create a category first.</span>}
            </Field>
            <fieldset><legend className="label">Collections</legend>
              {cols.data.map((c) => (
                <label key={c.id} className="flex items-center gap-2 py-1 text-sm"><input type="checkbox" className="check" checked={p.collectionIds.includes(c.id)} onChange={(e) => set('collectionIds', e.target.checked ? [...p.collectionIds, c.id] : p.collectionIds.filter((x) => x !== c.id))} />{c.name}</label>
              ))}
              {!cols.data.length && <p className="text-xs text-taupe-deep">No collections yet.</p>}
            </fieldset>
            <div className="space-y-2">
              {(['featured', 'newArrival', 'bestSeller'] as const).map((k) => (
                <Switch key={k} checked={p[k]} onChange={(v) => set(k, v)} label={{ featured: 'Featured on homepage', newArrival: 'New arrival badge', bestSeller: 'Best seller badge' }[k]} />
              ))}
            </div>
          </Section>
          <Section title="Search appearance" hint="How this product looks in Google results." icon={Search} tone="violet" className="space-y-4">
            <Field label="Meta title"><input className="field" value={p.seo?.title ?? ''} onChange={(e) => set('seo', { ...p.seo, title: e.target.value })} /></Field>
            <Field label="Meta description"><textarea rows={3} className="field" value={p.seo?.description ?? ''} onChange={(e) => set('seo', { ...p.seo, description: e.target.value })} /></Field>
          </Section>
        </aside>
      </fieldset>
    </form>
  )
}
