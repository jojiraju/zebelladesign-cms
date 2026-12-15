import { useState } from 'react'
import { Search } from 'lucide-react'
import { useList } from '../lib/hooks'

interface Row { name: string; sku?: string; status?: string; imageUrl?: string; images?: { url: string }[] }

/** Searchable tick list for choosing categories, collections or products by name. */
export function PickList({ label, hint, endpoint, value, onChange }: { label: string; hint?: string; endpoint: string; value: string[]; onChange(ids: string[]): void }) {
  const { data, loading, error } = useList<Row>(endpoint)
  const [q, setQ] = useState('')
  const rows = data.filter((r) => r.status !== 'archived' || value.includes(r.id))
  const needle = q.trim().toLowerCase()
  const shown = needle ? rows.filter((r) => `${r.name} ${r.sku ?? ''}`.toLowerCase().includes(needle)) : rows
  return (
    <div role="group" aria-label={label}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="label">{label}</span>
        {value.length > 0 && (
          <span className="text-xs text-taupe-deep">{value.length} chosen · <button type="button" className="link" onClick={() => onChange([])}>Clear</button></span>
        )}
      </div>
      <div className="overflow-hidden rounded-xl border border-line bg-white">
        {rows.length > 8 && (
          <div className="flex items-center gap-2 border-b border-line px-3">
            <Search size={14} className="shrink-0 text-taupe-deep" aria-hidden />
            <input className="w-full bg-transparent py-2.5 text-sm outline-none" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${label.toLowerCase()}`} aria-label={`Search ${label.toLowerCase()}`}
              onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault() }} />
          </div>
        )}
        <div className="max-h-64 overflow-y-auto p-1.5">
          {shown.map((r) => {
            const img = r.imageUrl || r.images?.[0]?.url
            return (
              <label key={r.id} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm hover:bg-cream">
                <input type="checkbox" className="check" checked={value.includes(r.id)} onChange={(e) => onChange(e.target.checked ? [...value, r.id] : value.filter((x) => x !== r.id))} />
                {img && <img src={img} alt="" loading="lazy" className="h-9 w-9 shrink-0 rounded-md object-cover" />}
                <span className="min-w-0 flex-1 truncate">{r.name}</span>
                {r.sku && <span className="shrink-0 text-xs text-taupe-deep">{r.sku}</span>}
              </label>
            )
          })}
          {shown.length === 0 && <p className="px-2 py-3 text-sm text-taupe-deep">{loading ? 'Loading…' : error ?? (needle ? 'Nothing matches.' : 'None yet.')}</p>}
        </div>
      </div>
      {hint && <span className="mt-1 block text-xs text-taupe-deep">{hint}</span>}
    </div>
  )
}
