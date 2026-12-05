import { useMemo, useState, type ReactNode } from 'react'
import RDT, { type TableColumn, type TableStyles } from 'react-data-table-component'
import { ChevronRight, Search } from 'lucide-react'
import { Spinner } from './ui'
import { useIsPhone } from '../lib/media'

export type { TableColumn }

const styles: TableStyles = {
  table: { style: { backgroundColor: 'transparent' } },
  headRow: { style: { minHeight: '46px', backgroundColor: '#faf5f1', borderBottom: '1px solid #ebe2e4' } },
  headCells: { style: { fontSize: '.66rem', fontWeight: 600, color: '#6b5c62', textTransform: 'uppercase', letterSpacing: '.16em', paddingLeft: '18px', paddingRight: '16px' } },
  rows: {
    style: { minHeight: '64px', fontSize: '.86rem', color: '#2b2124', backgroundColor: 'transparent', borderBottomColor: '#f1e9eb' },
    highlightOnHoverStyle: { backgroundColor: '#fcf7f4', outline: 'none', transitionDuration: '0.1s', borderBottomColor: '#f1e9eb' },
  },
  cells: { style: { paddingLeft: '18px', paddingRight: '16px', paddingTop: '10px', paddingBottom: '10px' } },
  pagination: { style: { borderTop: '1px solid #ebe2e4', fontSize: '.8rem', minHeight: '54px', color: '#6b5c62', backgroundColor: '#fff' } },
}

interface Props<T> {
  columns: TableColumn<T>[]
  data: T[]
  loading?: boolean
  /** Text used by the built-in search box. Omit to hide search. */
  searchText?(row: T): string
  searchPlaceholder?: string
  /** Extra controls (selects, toggles) shown beside the search box. */
  filters?: ReactNode
  /** Shown when there are no rows. */
  empty?: ReactNode
  onRowClicked?(row: T): void
  perPage?: number
  /** Set false for short, fixed lists (e.g. dashboard panels). */
  paginate?: boolean
  defaultSortFieldId?: string
  defaultSortAsc?: boolean
  /** Phone layout for one row. Defaults to a card built from the columns (first column as the title). */
  mobileCard?(row: T): ReactNode
  /** Replaces the table on wider screens too (e.g. a lookbook grid). Receives the filtered rows. */
  view?(rows: T[]): ReactNode
}

const cellOf = <T,>(c: TableColumn<T>, row: T, i: number): ReactNode =>
  c.cell ? c.cell(row, i, c, String(c.id ?? i)) : c.format ? c.format(row, i) : c.selector ? String(c.selector(row, i) ?? '—') : null

/** Card built from the table's own columns: first column on top, the rest as label / value pairs, actions at the bottom. */
function AutoCard<T>({ row, index, columns }: { row: T; index: number; columns: TableColumn<T>[] }) {
  const [first, ...rest] = columns.filter((c) => !c.omit)
  const named = rest.filter((c) => c.name)
  const actions = rest.filter((c) => !c.name)
  return (
    <>
      <div className="min-w-0 text-[0.95rem]">{first && cellOf(first, row, index)}</div>
      {named.length > 0 && (
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-line/70 pt-3">
          {named.map((c, i) => (
            <div key={String(c.id ?? i)} className="min-w-0">
              <dt className="text-[0.6rem] font-semibold uppercase tracking-[0.18em] text-taupe">{c.name}</dt>
              <dd className="mt-0.5 min-w-0 truncate text-[0.84rem]">{cellOf(c, row, index)}</dd>
            </div>
          ))}
        </dl>
      )}
      {actions.map((c, i) => <div key={i} className="mt-3 flex justify-end" onClick={(e) => e.stopPropagation()}>{cellOf(c, row, index)}</div>)}
    </>
  )
}

/** Themed react-data-table-component with search, sorting and pagination built in; a card list on phones. */
export function DataTable<T>({ columns, data, loading, searchText, searchPlaceholder = 'Search…', filters, empty, onRowClicked, perPage = 10, paginate = true, defaultSortFieldId, defaultSortAsc = true, mobileCard, view }: Props<T>) {
  const phone = useIsPhone()
  const [q, setQ] = useState('')
  const [shown, setShown] = useState(perPage)
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return needle && searchText ? data.filter((r) => searchText(r).toLowerCase().includes(needle)) : data
  }, [data, q, searchText])

  // The table sorts itself; the card list applies the default sort here.
  const sorted = useMemo(() => {
    const col = columns.find((c) => c.id === defaultSortFieldId)
    if (!col?.selector) return rows
    const sel = col.selector
    return [...rows].sort((a, b) => {
      const x = sel(a, 0), y = sel(b, 0)
      const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? ''))
      return defaultSortAsc ? r : -r
    })
  }, [rows, columns, defaultSortFieldId, defaultSortAsc])

  // Unnamed columns hold row buttons: give them an "Actions" header, right-aligned over the buttons.
  const tableColumns = useMemo(() => columns.map((c) => (c.name ? c : { ...c, name: 'Actions', right: true, style: { justifyContent: 'flex-end' } })), [columns])

  const nothing = <div className="px-4 py-14 text-center text-sm text-taupe-deep">{empty ?? 'Nothing to show.'}</div>
  const visible = paginate ? sorted.slice(0, shown) : sorted

  return (
    <div>
      {(searchText || filters) && (
        <div className="toolbar">
          {searchText && (
            <div className="relative w-full sm:w-80">
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-taupe" />
              <input className="field !pl-9" type="search" placeholder={searchPlaceholder} aria-label={searchPlaceholder} value={q} onChange={(e) => { setQ(e.target.value); setShown(perPage) }} />
            </div>
          )}
          {filters && <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto [&>*]:flex-1 sm:[&>*]:flex-none">{filters}</div>}
          <span className="ml-auto text-xs text-taupe-deep">{rows.length} {rows.length === 1 ? 'result' : 'results'}</span>
        </div>
      )}
      {loading ? <div className="dt-wrap"><Spinner /></div>
        : view && !phone ? (rows.length ? view(sorted) : <div className="dt-wrap">{nothing}</div>)
        : phone ? (
          rows.length ? (
            <>
              <ul className="space-y-3">
                {visible.map((r, i) => (
                  <li key={i} className={`m-card ${onRowClicked ? 'cursor-pointer' : ''}`} style={{ '--i': Math.min(i, 8) } as React.CSSProperties}
                    onClick={onRowClicked ? () => onRowClicked(r) : undefined}>
                    {mobileCard ? mobileCard(r) : <AutoCard row={r} index={i} columns={columns} />}
                    {onRowClicked && !mobileCard && <ChevronRight size={16} className="absolute right-3 top-4 text-taupe" aria-hidden />}
                  </li>
                ))}
              </ul>
              {paginate && shown < sorted.length && (
                <div className="mt-4 text-center">
                  <button type="button" className="btn w-full" onClick={() => setShown((n) => n + perPage)}>Show more · {sorted.length - shown} left</button>
                </div>
              )}
            </>
          ) : <div className="dt-wrap">{nothing}</div>
        ) : (
          <div className="dt-wrap">
            <RDT<T>
              columns={tableColumns} data={rows} customStyles={styles}
              pagination={paginate} paginationPerPage={perPage} paginationRowsPerPageOptions={[10, 25, 50, 100]}
              highlightOnHover pointerOnHover={!!onRowClicked} onRowClicked={onRowClicked}
              defaultSortFieldId={defaultSortFieldId} defaultSortAsc={defaultSortAsc}
              noDataComponent={nothing}
            />
          </div>
        )}
    </div>
  )
}
