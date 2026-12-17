"use client"

import { Cell, Empty, card } from "./ui"

export type Row = {
  id: string
  label: React.ReactNode
  cells: React.ReactNode[]
  /** rows tucked underneath, such as the topics a rule applies to */
  sub?: { id: string; label: React.ReactNode }[]
}

export type SortOption = { value: string; label: string }

/** The sortable topic table on the left of most pages. */
export function ListTable({
  headers, rows, selectedId, onSelect, sort, sortOptions, onSort, empty = "Nothing here yet.", labelHeader = "",
}: {
  headers: string[]
  rows: Row[]
  selectedId?: string | null
  onSelect?: (id: string) => void
  sort?: string
  sortOptions?: SortOption[]
  onSort?: (v: string) => void
  empty?: string
  labelHeader?: string
}) {
  const cols = `minmax(0,1.6fr) repeat(${headers.length}, minmax(0,1fr))`
  return (
    <div className={`${card} overflow-hidden`}>
      {sortOptions && onSort && (
        <div className="flex items-center justify-center gap-2 border-b-2 border-tomato-200 px-4 py-3">
          <label htmlFor="sort" className="font-bold">Sort:</label>
          <select id="sort" value={sort} onChange={(e) => onSort(e.target.value)} className="py-1 font-semibold">
            {sortOptions.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </div>
      )}
      <div className="grid items-end gap-2 border-b-2 border-tomato-200 bg-tomato-50 px-4 py-2 text-center text-sm font-bold" style={{ gridTemplateColumns: cols }}>
        <span className="text-left">{labelHeader}</span>
        {headers.map((h, i) => <span key={i}>{h}</span>)}
      </div>
      {rows.length === 0 ? (
        <div className="p-4"><Empty>{empty}</Empty></div>
      ) : (
        rows.map((r) => {
          const active = r.id === selectedId
          return (
            <div key={r.id} className="border-b-2 border-tomato-100 last:border-b-0">
              <div
                className={`grid items-center gap-2 px-4 py-3 ${active ? "bg-tomato-100" : ""}`}
                style={{ gridTemplateColumns: cols }}
              >
                {onSelect ? (
                  <button type="button" onClick={() => onSelect(r.id)} className="text-left font-bold underline decoration-tomato-300 decoration-2 underline-offset-2 hover:text-tomato-500" aria-pressed={active}>
                    {r.label}
                  </button>
                ) : (
                  <span className="font-bold">{r.label}</span>
                )}
                {r.cells.map((c, i) => <Cell key={i}>{c}</Cell>)}
              </div>
              {r.sub && r.sub.length > 0 && (
                <ul className="mb-2 ml-8 mr-4 overflow-hidden rounded-xl border-2 border-tomato-200">
                  {r.sub.map((s) => (
                    <li key={s.id} className="border-b-2 border-tomato-100 px-3 py-2 text-sm font-semibold underline decoration-tomato-200 decoration-2 underline-offset-2 last:border-b-0">
                      {s.label}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )
        })
      )}
    </div>
  )
}
