import { Badge } from '../components/ui'
import { ResourceEditor, ResourceManager, dateCol, type ResourceConfig, type ToggleDef } from '../components/ResourceManager'
import { formatINR } from '../lib/util'

const visibility: ToggleDef = { on: true, off: false, onLabel: 'Visible', offLabel: 'Hidden' }
const status: ToggleDef = { on: 'published', off: 'draft', onLabel: 'Published', offLabel: 'Draft' }
const active: ToggleDef = { on: true, off: false, onLabel: 'Active', offLabel: 'Inactive' }

// `order` is stored counting from 0 (the storefront sorts by it); the panel shows and edits it counting from 1.
const orderOneBased: Pick<ResourceConfig, 'afterLoad' | 'beforeSave'> = {
  afterLoad: (f) => ({ ...f, order: f.order === '' || f.order == null ? 1 : Number(f.order) + 1 }),
  beforeSave: (b) => ({ ...b, order: b.order == null ? 0 : Math.max(0, Number(b.order) - 1) }),
}
const orderCol: ResourceConfig['columns'][number] = { key: 'order', label: '#', render: (v) => Number(v ?? 0) + 1 }

const category: ResourceConfig = {
  endpoint: '/api/admin/categories', path: '/categories', title: 'Categories', singular: 'Category', permission: 'catalog:write',
  description: 'Shown in the storefront navigation and category pages.',
  defaults: { name: '', slug: '', description: '', imageUrl: '', order: 0, visible: true, seoTitle: '', seoDescription: '' },
  slugFrom: 'name',
  ...orderOneBased,
  fields: [
    { key: 'name', label: 'Name', type: 'text', required: true },
    { key: 'slug', label: 'URL slug', type: 'text', required: true, hint: 'Lower-case, used in /categories/<slug>. Cannot change after creation.' },
    { key: 'description', label: 'Description', type: 'textarea' },
    { key: 'imageUrl', label: 'Image (1200 × 1500 px, portrait 4 : 5)', type: 'image', folder: 'categories',
      hint: 'Shown portrait on mobile, as a square on the homepage, and wide beside the title on desktop. The website trims the edges to fit, starting from the top, so keep the face and outfit in the upper middle.' },
    { key: 'order', label: 'Display order', type: 'number', hint: '1 shows first, then 2, 3…' },
    { key: 'visible', label: 'Visible on storefront', type: 'bool' },
    { key: 'seoTitle', label: 'SEO title', type: 'text' },
    { key: 'seoDescription', label: 'SEO description', type: 'textarea' },
  ],
  columns: [orderCol, { key: 'name', label: 'Name' }, { key: 'slug', label: 'Slug' }, { key: 'visible', label: 'Status', toggle: visibility }],
}

const collectionCfg: ResourceConfig = {
  ...category, endpoint: '/api/admin/collections', path: '/collections', title: 'Collections', singular: 'Collection',
  description: 'Curated groupings (e.g. Festive Wear). Assign products to collections in the product editor.',
  fields: [...category.fields.slice(0, 5), { key: 'featured', label: 'Featured', type: 'bool' }, ...category.fields.slice(5)],
  defaults: { ...category.defaults, featured: false },
}

const advertisements: ResourceConfig = {
  endpoint: '/api/admin/advertisements', path: '/advertisements', title: 'Advertisements', singular: 'Advertisement', permission: 'content:write',
  description: 'Offer pictures in the homepage advertisement carousel. Put the offer text in the image itself. Only published ads inside their dates are shown; with none, the carousel is hidden.',
  defaults: { title: '', desktopImage: '', mobileImage: '', href: '', status: 'draft', startsAt: '', endsAt: '', order: 0 },
  ...orderOneBased,
  fields: [
    { key: 'title', label: 'Title', type: 'text', required: true, hint: 'Describes the picture for screen readers, e.g. “Style more, spend less — up to 50% off”. Not shown on the page.' },
    { key: 'href', label: 'Link', type: 'text', hint: 'Where a tap goes, e.g. /shop or /collections/festive-wear. Leave empty for no link.' },
    { key: 'desktopImage', label: 'Desktop image (2170 × 725 px, 3 : 1)', type: 'image', folder: 'content/ads',
      hint: 'Shown whole on tablets and computers, so the offer text can go anywhere. Keep about 40 px clear at the edges for the rounded corners.' },
    { key: 'mobileImage', label: 'Mobile image (1080 × 1350 px, 4 : 5)', type: 'image', folder: 'content/ads',
      hint: 'Shown whole on phones. Without one, phones show the desktop image, which is small to read.' },
    { key: 'status', label: 'Status', type: 'select', options: [['draft', 'Draft'], ['published', 'Published']] },
    { key: 'order', label: 'Order', type: 'number', hint: '1 shows first, then 2, 3…' },
    { key: 'startsAt', label: 'Starts', type: 'datetime' },
    { key: 'endsAt', label: 'Ends', type: 'datetime' },
  ],
  columns: [orderCol, { key: 'title', label: 'Title' }, { key: 'href', label: 'Link' }, { key: 'status', label: 'Status', toggle: status }, { key: 'startsAt', label: 'Starts', render: dateCol }, { key: 'endsAt', label: 'Ends', render: dateCol }],
}

const testimonials: ResourceConfig = {
  endpoint: '/api/admin/testimonials', path: '/testimonials', title: 'Testimonials', singular: 'Testimonial', permission: 'content:write',
  description: 'Only add genuine reviews from real customers. Unverified testimonials are never shown on the storefront.',
  defaults: { name: '', location: '', quote: '', verified: false, status: 'draft' },
  fields: [
    { key: 'name', label: 'Customer name', type: 'text', required: true },
    { key: 'location', label: 'City (optional)', type: 'text' },
    { key: 'quote', label: 'Review', type: 'textarea', required: true },
    { key: 'verified', label: 'I have verified this is from a real purchasing customer', type: 'bool' },
    { key: 'status', label: 'Status', type: 'select', options: [['draft', 'Draft'], ['published', 'Published']] },
  ],
  columns: [{ key: 'name', label: 'Customer' }, { key: 'verified', label: 'Verified', render: (v) => (v ? <Badge tone="ok">Verified</Badge> : <Badge tone="warn">Unverified</Badge>) }, { key: 'status', label: 'Status', toggle: status }],
}

const countOf = (v: unknown, one: string, many: string) => {
  const n = Array.isArray(v) ? v.length : 0
  return n ? [`${n} ${n === 1 ? one : many}`] : []
}
const worksOn = (r: Record<string, unknown>) => [...countOf(r.categoryIds, 'category', 'categories'), ...countOf(r.collectionIds, 'collection', 'collections'), ...countOf(r.productIds, 'product', 'products')].join(', ')

const onlyChosen = (f: Record<string, unknown>) => f.scope !== 'all'

const coupons: ResourceConfig = {
  endpoint: '/api/admin/coupons', path: '/coupons', title: 'Coupons', singular: 'Coupon', permission: 'coupons:write',
  description: 'All validation and discount maths happens on the server at checkout.',
  defaults: { code: '', type: 'percent', value: '', minOrder: '', maxDiscount: '', startsAt: '', endsAt: '', usageLimit: '', perUserLimit: '', scope: 'chosen', categoryIds: [], collectionIds: [], productIds: [], active: true },
  // The form edits fixed discounts in rupees; the server engine stores/reads paise.
  beforeSave: (b) => {
    const v = Number(b.value) || 0
    if (b.type === 'percent' && (v <= 0 || v > 100)) throw new Error('Percentage must be between 1 and 100.')
    if (b.type === 'fixed' && v <= 0) throw new Error('Enter a fixed discount above zero.')
    const { scope, ...body } = b
    if (scope === 'all') Object.assign(body, { categoryIds: [], collectionIds: [], productIds: [] })
    else if (!worksOn(body)) throw new Error('Choose at least one category, collection or product, or set “Works on” to the whole shop.')
    return { ...body, value: b.type === 'fixed' ? Math.round(v * 100) : v }
  },
  // `scope` exists only in this form: the server treats a coupon with nothing chosen as a whole-shop one.
  afterLoad: (f, row) => ({ ...f, scope: row.id && !worksOn(row) ? 'all' : 'chosen', ...(row.type === 'fixed' ? { value: Number(row.value) / 100 } : {}) }),
  fields: [
    { key: 'code', label: 'Code', type: 'text', required: true, upper: true },
    { key: 'type', label: 'Type', type: 'select', options: [['percent', 'Percentage (%)'], ['fixed', 'Fixed amount (₹)']] },
    { key: 'value', label: 'Value (% or ₹)', type: 'number', required: true, hint: 'For fixed coupons enter rupees; it is stored in paise.' },
    { key: 'minOrder', label: 'Minimum order (₹)', type: 'money' },
    { key: 'maxDiscount', label: 'Maximum discount (₹)', type: 'money' },
    { key: 'startsAt', label: 'Starts', type: 'datetime' },
    { key: 'endsAt', label: 'Ends', type: 'datetime' },
    { key: 'usageLimit', label: 'Total usage limit', type: 'number' },
    { key: 'perUserLimit', label: 'Per-customer limit', type: 'number' },
    { key: 'scope', label: 'Works on', type: 'select', options: [['chosen', 'Only what I tick below'], ['all', 'The whole shop']], hint: 'Other items in the bag stay at their normal price.' },
    { key: 'categoryIds', label: 'Categories', type: 'picklist', endpoint: '/api/admin/categories', showIf: onlyChosen, hint: 'The coupon works on every product in a ticked category, including ones added later.' },
    { key: 'collectionIds', label: 'Collections', type: 'picklist', endpoint: '/api/admin/collections', showIf: onlyChosen, hint: 'The coupon also works on every product in a ticked collection.' },
    { key: 'productIds', label: 'Products', type: 'picklist', endpoint: '/api/admin/products', showIf: onlyChosen, hint: 'Tick single products to add them.' },
    { key: 'active', label: 'Active', type: 'bool' },
  ],
  columns: [
    { key: 'code', label: 'Code' },
    { key: 'value', label: 'Discount', render: (v, r) => (r.type === 'percent' ? `${v}%` : formatINR(Number(v))) },
    { key: 'categoryIds', label: 'Works on', render: (_, r) => worksOn(r) || 'Whole shop' },
    { key: 'usedCount', label: 'Used' }, { key: 'endsAt', label: 'Ends', render: dateCol },
    { key: 'active', label: 'Status', toggle: active },
  ],
}

const offers: ResourceConfig = {
  endpoint: '/api/admin/offers', path: '/offers', title: 'Offers', singular: 'Offer', permission: 'coupons:write',
  description: 'Lower the price of whole categories, collections or chosen products. No code needed: the website shows the new price with the old one crossed out. If two offers cover a product, the lowest price is used.',
  defaults: { name: '', type: 'percent', value: '', categoryIds: [], collectionIds: [], productIds: [], startsAt: '', endsAt: '', active: true },
  // The form edits fixed amounts in rupees; the server stores paise.
  beforeSave: (b) => {
    const v = Number(b.value) || 0
    if (b.type === 'percent' && (v < 1 || v > 99)) throw new Error('Percentage must be between 1 and 99.')
    if (b.type === 'fixed' && v < 1) throw new Error('Enter an amount off above zero.')
    if (![b.categoryIds, b.collectionIds, b.productIds].some((x) => Array.isArray(x) && x.length)) throw new Error('Choose at least one category, collection or product.')
    return { ...b, value: b.type === 'fixed' ? Math.round(v * 100) : v }
  },
  afterLoad: (f, row) => (row.type === 'fixed' ? { ...f, value: Number(row.value) / 100 } : f),
  fields: [
    { key: 'name', label: 'Name', type: 'text', required: true, hint: 'For your own list, e.g. Christmas Sale. Customers see the new price, not this name.' },
    { key: 'type', label: 'Type', type: 'select', options: [['percent', 'Percentage (%)'], ['fixed', 'Fixed amount (₹)']] },
    { key: 'value', label: 'Discount (% or ₹)', type: 'number', required: true, hint: 'A fixed amount is taken off each piece. Percentages come out of the regular price.' },
    { key: 'categoryIds', label: 'Categories', type: 'picklist', endpoint: '/api/admin/categories', hint: 'Every product in a ticked category gets the offer, including ones added later.' },
    { key: 'collectionIds', label: 'Collections', type: 'picklist', endpoint: '/api/admin/collections', hint: 'Every product in a ticked collection gets the offer, including ones added later.' },
    { key: 'productIds', label: 'Products', type: 'picklist', endpoint: '/api/admin/products', hint: 'Tick single products to add them to the offer.' },
    { key: 'active', label: 'Active', type: 'bool' },
    { key: 'startsAt', label: 'Starts', type: 'datetime', hint: 'Leave empty to start now.' },
    { key: 'endsAt', label: 'Ends', type: 'datetime', hint: 'Leave empty to run until you switch it off.' },
  ],
  columns: [
    { key: 'name', label: 'Name' },
    { key: 'value', label: 'Discount', render: (v, r) => (r.type === 'percent' ? `${v}%` : formatINR(Number(v))) },
    { key: 'categoryIds', label: 'Applies to', render: (_, r) => worksOn(r) || '—' },
    { key: 'startsAt', label: 'Starts', render: dateCol }, { key: 'endsAt', label: 'Ends', render: dateCol },
    { key: 'active', label: 'Status', toggle: active },
  ],
}

export const CategoriesPage = () => <ResourceManager cfg={category} />
export const CollectionsPage = () => <ResourceManager cfg={collectionCfg} />
export const AdvertisementsPage = () => <ResourceManager cfg={advertisements} />
export const TestimonialsPage = () => <ResourceManager cfg={testimonials} />
export const CouponsPage = () => <ResourceManager cfg={coupons} />
export const OffersPage = () => <ResourceManager cfg={offers} />
export const CategoryEditPage = () => <ResourceEditor cfg={category} />
export const CollectionEditPage = () => <ResourceEditor cfg={collectionCfg} />
export const AdvertisementEditPage = () => <ResourceEditor cfg={advertisements} />
export const TestimonialEditPage = () => <ResourceEditor cfg={testimonials} />
export const CouponEditPage = () => <ResourceEditor cfg={coupons} />
export const OfferEditPage = () => <ResourceEditor cfg={offers} />
