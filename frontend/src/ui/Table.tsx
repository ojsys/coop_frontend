import type { ReactNode } from 'react'
import { useIsPhone } from '@/lib/useMediaQuery'

export interface Column<T> {
  key: string
  header: ReactNode
  render: (row: T) => ReactNode
  align?: 'left' | 'right' | 'center'
  className?: string
  /** Leave this column out of the phone card view (it repeats the title, or
   *  is decoration such as a chevron). */
  hideOnPhone?: boolean
}

export function Table<T>({
  columns,
  rows,
  rowKey,
  onRowClick,
  empty,
}: {
  columns: Column<T>[]
  rows: T[]
  rowKey: (row: T, i: number) => string | number
  onRowClick?: (row: T) => void
  empty?: ReactNode
}) {
  const alignCls = (a?: string) =>
    a === 'right' ? 'text-right' : a === 'center' ? 'text-center' : 'text-left'

  // A wide table on a phone means scrolling sideways to find a figure. Below
  // md each row becomes a card: the first column is its title, the other
  // labelled columns are lines under it, and unlabelled ones (actions) sit
  // in the card's corner.
  const isPhone = useIsPhone()
  if (isPhone) {
    const [first, ...others] = columns.filter((c) => !c.hideOnPhone)
    const labelled = others.filter((c) => hasHeader(c.header))
    const corner = others.filter((c) => !hasHeader(c.header))
    if (rows.length === 0) {
      return (
        <div className="px-4 py-10 text-center">
          {empty ?? <span className="text-sm text-muted">No records.</span>}
        </div>
      )
    }
    return (
      <ul className="divide-y divide-line/60">
        {rows.map((row, i) => (
          <li
            key={rowKey(row, i)}
            onClick={onRowClick ? () => onRowClick(row) : undefined}
            className={`px-4 py-3 text-sm ${onRowClick ? 'cursor-pointer active:bg-sand/60' : ''}`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1 break-words text-ink-soft">{first && first.render(row)}</div>
              {corner.length > 0 && (
                <div className="flex shrink-0 items-center gap-1" onClick={(e) => e.stopPropagation()}>
                  {corner.map((c) => (
                    <span key={c.key}>{c.render(row)}</span>
                  ))}
                </div>
              )}
            </div>
            {labelled.length > 0 && (
              <dl className="mt-2 space-y-1">
                {labelled.map((c) => (
                  <div key={c.key} className="flex items-baseline justify-between gap-3">
                    <dt className="shrink-0 text-[11px] font-semibold uppercase tracking-wide text-muted-2">
                      {c.header}
                    </dt>
                    <dd className="min-w-0 text-right text-ink-soft [overflow-wrap:anywhere]">{c.render(row)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </li>
        ))}
      </ul>
    )
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-line">
            {columns.map((c) => (
              <th
                key={c.key}
                className={`px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-muted-2 ${alignCls(c.align)}`}
              >
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-4 py-10 text-center">
                {empty ?? <span className="text-sm text-muted">No records.</span>}
              </td>
            </tr>
          ) : (
            rows.map((row, i) => (
              <tr
                key={rowKey(row, i)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={`border-b border-line/60 last:border-0 ${onRowClick ? 'cursor-pointer transition hover:bg-sand/60' : ''}`}
              >
                {columns.map((c) => (
                  <td
                    key={c.key}
                    className={`px-4 py-3 text-ink-soft ${alignCls(c.align)} ${c.className ?? ''}`}
                  >
                    {c.render(row)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}

function hasHeader(h: ReactNode): boolean {
  return h !== '' && h !== null && h !== undefined && h !== false
}

export function Pagination({
  page,
  pageSize,
  total,
  onPage,
}: {
  page: number
  pageSize: number
  total: number
  onPage: (p: number) => void
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1
  const to = Math.min(page * pageSize, total)
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3 text-[13px] text-muted">
      <span>
        Showing {from}–{to} of {total.toLocaleString()}
      </span>
      <div className="flex items-center gap-1">
        <button
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
          className="flex size-7 items-center justify-center rounded-md border border-line bg-card disabled:opacity-40 hover:bg-sand"
        >
          ‹
        </button>
        <span className="px-2 font-mono text-xs">
          {page} / {pages}
        </span>
        <button
          disabled={page >= pages}
          onClick={() => onPage(page + 1)}
          className="flex size-7 items-center justify-center rounded-md border border-line bg-card disabled:opacity-40 hover:bg-sand"
        >
          ›
        </button>
      </div>
    </div>
  )
}
