import { useMemo, useState } from 'react'
import { flexRender, getCoreRowModel, getFilteredRowModel, getPaginationRowModel, getSortedRowModel, useReactTable } from '@tanstack/react-table'
import { Empty } from './ui'

/** Searchable, sortable, paginated table (TanStack Table). `columns` are TanStack column defs. */
export default function DataTable({ data, columns, searchPlaceholder = 'Search…', empty = 'Nothing here yet.', toolbar, pageSize = 10, initialSearch = '', paginate = true, onRowClick }) {
  const [filter, setFilter] = useState(initialSearch)
  const [sorting, setSorting] = useState([])
  const memoCols = useMemo(() => columns, [columns])
  const table = useReactTable({
    data, columns: memoCols, state: { globalFilter: filter, sorting },
    onGlobalFilterChange: setFilter, onSortingChange: setSorting,
    globalFilterFn: (row, _id, value) => JSON.stringify(Object.values(row.original)).toLowerCase().includes(String(value).toLowerCase()),
    getCoreRowModel: getCoreRowModel(), getFilteredRowModel: getFilteredRowModel(), getSortedRowModel: getSortedRowModel(), ...(paginate ? { getPaginationRowModel: getPaginationRowModel() } : {}),
    initialState: { pagination: { pageSize } },
  })
  const rows = table.getRowModel().rows
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <input type="search" aria-label="Search table" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={searchPlaceholder} className="w-full max-w-xs rounded-md border border-line bg-warm px-3 py-2 text-sm focus:border-gold focus:outline-none focus:ring-2 focus:ring-gold/30" />
        <div className="flex gap-2">{toolbar}</div>
      </div>
      {data.length === 0 ? <Empty>{empty}</Empty> : (
        <div className="overflow-x-auto rounded-xl border border-line bg-warm">
          <table className="w-full text-left text-sm">
            <thead className="bg-sage/50 text-xs uppercase tracking-wide text-forest/70">
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id}>{hg.headers.map((h) => (
                  <th key={h.id} className="whitespace-nowrap px-3 py-2.5 font-semibold" aria-sort={{ asc: 'ascending', desc: 'descending' }[h.column.getIsSorted()]}>
                    {h.column.getCanSort() ? <button type="button" onClick={h.column.getToggleSortingHandler()} className="inline-flex items-center gap-1 uppercase hover:text-forest">{flexRender(h.column.columnDef.header, h.getContext())}<span aria-hidden="true">{{ asc: '↑', desc: '↓' }[h.column.getIsSorted()] ?? ''}</span></button> : flexRender(h.column.columnDef.header, h.getContext())}
                  </th>))}</tr>))}
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => <tr key={r.id} className={onRowClick ? 'cursor-pointer hover:bg-ivory/70' : 'hover:bg-ivory/70'}
                {...(onRowClick ? { onClick: (e) => { if (!e.target.closest('a,button,input,select,textarea,label')) onRowClick(r.original) } } : {})}>{r.getVisibleCells().map((c) => <td key={c.id} className="px-3 py-2.5 align-middle text-forest">{flexRender(c.column.columnDef.cell, c.getContext())}</td>)}</tr>)}
              {rows.length === 0 && <tr><td colSpan={columns.length} className="px-3 py-8 text-center text-forest/60">No matches for &ldquo;{filter}&rdquo;.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      {paginate && table.getPageCount() > 1 && (
        <div className="mt-3 flex items-center justify-between text-sm text-forest/70">
          <span>Page {table.getState().pagination.pageIndex + 1} of {table.getPageCount()} · {table.getFilteredRowModel().rows.length} rows</span>
          <div className="flex gap-2">
            <button type="button" disabled={!table.getCanPreviousPage()} onClick={() => table.previousPage()} className="rounded-md border border-line px-3 py-1.5 disabled:opacity-40">Previous</button>
            <button type="button" disabled={!table.getCanNextPage()} onClick={() => table.nextPage()} className="rounded-md border border-line px-3 py-1.5 disabled:opacity-40">Next</button>
          </div>
        </div>
      )}
    </div>
  )
}
