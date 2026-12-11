import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useDirectory, useDirectoryTop, type DirectorySociety, type DirectorySort } from '@/api/signup'
import { PublicFrame } from './PublicFrame'
import { Icon } from '@/ui/Icon'
import { Pagination } from '@/ui/Table'
import { readableOn } from '@/lib/color'
import { num } from '@/lib/format'

/**
 * Find a cooperative, /cooperatives: browse the societies that chose to be
 * listed, ranked by how many of their members are paying in, and open one's
 * public page to read more or ask to join.
 *
 * The filters live in the URL so a filtered list can be shared.
 */

const SORTS: { value: DirectorySort; label: string }[] = [
  { value: 'active', label: 'Most active' },
  { value: 'largest', label: 'Most members' },
  { value: 'newest', label: 'Newest' },
  { value: 'name', label: 'A–Z' },
]

export function DirectoryPage() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const state = params.get('state') ?? ''
  const type = params.get('type') ?? ''
  const sortParam = params.get('sort') as DirectorySort | null
  const sort: DirectorySort = SORTS.some((s) => s.value === sortParam) ? sortParam! : 'active'
  const page = Math.max(1, Number(params.get('page')) || 1)

  // Typed into straight away; sent to the server once typing pauses.
  const [draft, setDraft] = useState(q)
  useEffect(() => setDraft(q), [q])
  useEffect(() => {
    if (draft === q) return
    const t = setTimeout(() => update({ q: draft }), 300)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft])

  useEffect(() => {
    document.title = 'Find a cooperative'
  }, [])

  function update(change: Record<string, string>, keepPage = false) {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(change)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    if (!keepPage) next.delete('page')
    setParams(next, { replace: !('page' in change) })
  }

  const { data, isLoading, isError, isFetching } = useDirectory({ q, state, type, sort, page })
  const filtered = Boolean(q || state || type)
  // The top list leads the page until someone starts narrowing things down.
  const showTop = !filtered && page === 1
  const top = useDirectoryTop(showTop)

  return (
    <PublicFrame note="Each cooperative writes its own page.">
      <section className="border-b border-line bg-green text-paper">
        <div className="mx-auto max-w-5xl px-5 py-12 sm:py-16">
          <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">Find a cooperative</h1>
          <p className="mt-2 max-w-2xl text-[16px] leading-relaxed text-green-100">
            Browse cooperatives near you, see how active they are, and read who
            can join. When you find the right one, send a request — an officer
            reviews it.
          </p>
          <label className="mt-6 flex max-w-2xl items-center gap-2.5 rounded-xl bg-paper px-4 py-3 shadow-soft">
            <Icon name="search" size={20} className="text-muted-2" />
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Search by name"
              className="min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-muted-2"
              aria-label="Search cooperatives by name"
            />
            {draft && (
              <button type="button" onClick={() => setDraft('')} className="text-muted-2 hover:text-ink" aria-label="Clear search">
                <Icon name="close" size={18} />
              </button>
            )}
          </label>
        </div>
      </section>

      <div className="mx-auto max-w-5xl px-5 py-8">
        {showTop && (top.data?.length ?? 0) > 0 && (
          <section className="mb-10">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="font-display text-xl font-semibold text-ink">Top cooperatives</h2>
                <p className="text-[13px] text-muted">
                  The most active cooperatives right now
                  {top.data!.some((s) => s.featured) && ', with featured cooperatives first'}.
                </p>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {top.data!.map((s, i) => (
                <SocietyCard key={s.id} society={s} rank={s.featured ? null : i + 1} />
              ))}
            </div>
          </section>
        )}

        {showTop && (top.data?.length ?? 0) > 0 && (
          <h2 className="mb-3 font-display text-xl font-semibold text-ink">All cooperatives</h2>
        )}
        <div className="mb-5 flex flex-wrap items-center gap-2.5">
          <FilterSelect
            label="State"
            value={state}
            onChange={(v) => update({ state: v })}
            options={data?.facets.states ?? []}
            all="All states"
          />
          <FilterSelect
            label="Type"
            value={type}
            onChange={(v) => update({ type: v })}
            options={data?.facets.types ?? []}
            all="All types"
            capitalize
          />
          <div className="ml-auto flex items-center gap-2 text-[13px] text-muted">
            <span>Sort</span>
            <select
              value={sort}
              onChange={(e) => update({ sort: e.target.value === 'active' ? '' : e.target.value })}
              className="input h-9 w-auto py-1 text-[13px]"
            >
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          </div>
        </div>

        {data && (
          <p className="mb-4 text-[13px] text-muted">
            {data.count === 0
              ? 'No cooperatives match.'
              : `${num(data.count)} cooperative${data.count === 1 ? '' : 's'}${filtered ? ' match' : ''}`}
            {filtered && (
              <button type="button" onClick={() => setParams(new URLSearchParams())} className="ml-2 font-medium text-green hover:underline">
                Clear filters
              </button>
            )}
          </p>
        )}

        {isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-56 animate-pulse rounded-card border border-line bg-card" />
            ))}
          </div>
        ) : isError ? (
          <p className="rounded-card border border-line bg-card p-6 text-sm text-muted">
            Couldn’t load the list. Please refresh the page.
          </p>
        ) : data && data.results.length > 0 ? (
          <div className={`grid gap-4 transition-opacity sm:grid-cols-2 lg:grid-cols-3 ${isFetching ? 'opacity-60' : ''}`}>
            {data.results.map((s) => (
              <SocietyCard key={s.id} society={s} rank={null} />
            ))}
          </div>
        ) : (
          <Empty filtered={filtered} />
        )}

        {data && data.count > data.page_size && (
          <div className="mt-6">
            <Pagination
              page={page}
              pageSize={data.page_size}
              total={data.count}
              onPage={(p) => {
                update({ page: p > 1 ? String(p) : '' }, true)
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }}
            />
          </div>
        )}

        <div className="mt-10 grid gap-4 sm:grid-cols-2">
          <div className="rounded-card border border-line bg-card p-5">
            <div className="font-display text-[15px] font-semibold text-ink">Can’t see yours?</div>
            <p className="mt-1 text-[13px] leading-relaxed text-ink-soft">
              Some cooperatives aren’t listed here. If you know its name, you
              can still find it and ask to join.
            </p>
            <Link to="/signup?as=member" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-green hover:underline">
              Search the join form <Icon name="arrow_forward" size={16} />
            </Link>
          </div>
          <div className="rounded-card border border-line bg-card p-5">
            <div className="font-display text-[15px] font-semibold text-ink">Run a cooperative?</div>
            <p className="mt-1 text-[13px] leading-relaxed text-ink-soft">
              Keep your books, members, savings and loans in one place — and
              get your own page here for new members to find you. Already on
              the platform? Officers can get featured at the top of this page
              from the console.
            </p>
            <Link to="/signup" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-green hover:underline">
              Get started <Icon name="arrow_forward" size={16} />
            </Link>
          </div>
        </div>
      </div>
    </PublicFrame>
  )
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
  all,
  capitalize,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  options: string[]
  all: string
  capitalize?: boolean
}) {
  // Keep a value chosen from a shared link even if it has no listing now.
  const choices = value && !options.some((o) => o.toLowerCase() === value.toLowerCase()) ? [value, ...options] : options
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="input h-9 w-auto py-1 text-[13px]"
    >
      <option value="">{all}</option>
      {choices.map((o) => (
        <option key={o} value={o}>{capitalize ? o.charAt(0).toUpperCase() + o.slice(1) : o}</option>
      ))}
    </select>
  )
}

function SocietyCard({ society, rank }: { society: DirectorySociety; rank: number | null }) {
  const color = society.brand_color || '#0b4f3a'
  const light = readableOn(color) === 'light'
  const where = [society.lga, society.state].filter(Boolean).join(', ')
  return (
    <article className="flex flex-col overflow-hidden rounded-card border border-line bg-card shadow-soft transition hover:-translate-y-0.5 hover:shadow-md">
      <Link to={`/c/${society.slug}`} className="flex flex-1 flex-col">
        <div className="relative h-16" style={{ background: color }}>
          {society.featured ? (
            <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-gold px-2 py-0.5 text-[11px] font-semibold text-ink shadow-soft">
              <Icon name="star" size={13} fill />
              Featured
            </span>
          ) : rank != null ? (
            <span
              className={`absolute right-3 top-3 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                light ? 'bg-paper/15 text-paper' : 'bg-ink/10 text-ink'
              }`}
            >
              <Icon name="trending_up" size={13} />
              #{rank}
            </span>
          ) : null}
          <div className="absolute -bottom-6 left-4 flex size-12 items-center justify-center overflow-hidden rounded-xl border border-line bg-paper shadow-soft">
            {society.logo ? (
              <img src={society.logo} alt="" className="size-full object-contain p-1" />
            ) : (
              <span className="font-display text-lg font-semibold" style={{ color }}>
                {society.name.trim().charAt(0).toUpperCase()}
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-1 flex-col px-4 pb-4 pt-8">
          <h2 className="flex items-start gap-1.5 font-display text-[16px] font-semibold leading-snug text-ink">
            <span className="min-w-0">{society.name}</span>
            {society.verified && (
              <span title="Verified" className="mt-0.5 shrink-0">
                <Icon name="verified" size={17} className="text-green" />
              </span>
            )}
          </h2>
          <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-ink-soft">{society.summary}</p>
          <div className="mt-auto flex flex-wrap gap-1.5 pt-3 text-[12px]">
            {society.activity && (
              <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2 py-0.5 font-medium text-green">
                <Icon name="bolt" size={13} />
                {society.activity}
              </span>
            )}
            {society.member_count != null && (
              <span className="inline-flex items-center gap-1 rounded-full bg-sand-deep px-2 py-0.5 text-ink-soft">
                <Icon name="group" size={13} />
                {num(society.member_count)} members
              </span>
            )}
            {where && (
              <span className="inline-flex items-center gap-1 rounded-full bg-sand-deep px-2 py-0.5 text-ink-soft">
                <Icon name="location_on" size={13} />
                {where}
              </span>
            )}
            {society.coop_type && (
              <span className="rounded-full bg-sand-deep px-2 py-0.5 capitalize text-ink-soft">{society.coop_type}</span>
            )}
          </div>
        </div>
      </Link>
      <div className="flex border-t border-line text-[13px] font-semibold">
        <Link to={`/c/${society.slug}`} className="flex-1 px-4 py-2.5 text-center text-ink-soft hover:bg-sand/60">
          View details
        </Link>
        <Link
          to={`/signup?society=${encodeURIComponent(society.slug)}`}
          className="flex-1 border-l border-line px-4 py-2.5 text-center text-green hover:bg-green-50"
        >
          Ask to join
        </Link>
      </div>
    </article>
  )
}

function Empty({ filtered }: { filtered: boolean }) {
  return (
    <div className="rounded-card border border-dashed border-line bg-card px-6 py-12 text-center">
      <Icon name="travel_explore" size={36} className="text-muted-2" />
      <p className="mt-3 text-[15px] font-medium text-ink">
        {filtered ? 'No cooperatives match those filters.' : 'No cooperatives are listed yet.'}
      </p>
      <p className="mt-1 text-[13px] text-muted">
        {filtered ? 'Try another state or type, or clear the search.' : 'Check back soon.'}
      </p>
    </div>
  )
}
