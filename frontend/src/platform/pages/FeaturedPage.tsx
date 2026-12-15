import { useState } from 'react'
import {
  PHASE_LABEL,
  type FeaturedPackage,
  type FeaturedPhase,
  type FeaturedPlacement,
  useDeleteFeaturedPackage,
  useFeaturedPackages,
  useFeaturedPlacements,
  useFeaturedSettings,
  useGrantFeatured,
  usePlacementAction,
  useSaveFeaturedPackage,
  useUpdateFeaturedSettings,
} from '@/api/featured'
import { PageHeader } from '@/ui/PageHeader'
import { Card, CardHeader } from '@/ui/Card'
import { StatTile } from '@/ui/StatTile'
import { Badge, type Tone } from '@/ui/Badge'
import { Button } from '@/ui/Button'
import { Field } from '@/ui/Field'
import { Icon } from '@/ui/Icon'
import { Modal } from '@/ui/Modal'
import { QueryState } from '@/ui/QueryState'
import { Table, type Column } from '@/ui/Table'
import { CooperativeSearchSelect } from '@/ui/CooperativeSearchSelect'
import { useToast } from '@/ui/toast'
import { apiErrorMessage } from '@/lib/apiError'
import { longDate, naira, num } from '@/lib/format'

/**
 * Featured placement on Find a cooperative: how many paid places the top list
 * holds, what they cost, and every placement sold or granted.
 */

const PHASE_TONE: Record<FeaturedPhase, Tone> = {
  pending: 'gold',
  scheduled: 'blue',
  live: 'green',
  ended: 'neutral',
  cancelled: 'neutral',
}

const FILTERS: { key: FeaturedPhase | 'all'; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'live', label: 'Live' },
  { key: 'scheduled', label: 'Scheduled' },
  { key: 'ended', label: 'Ended' },
  { key: 'cancelled', label: 'Cancelled' },
  { key: 'pending', label: 'Unpaid checkouts' },
]

export function FeaturedPage() {
  const settings = useFeaturedSettings()
  const [granting, setGranting] = useState(false)
  const s = settings.data

  return (
    <div>
      <PageHeader
        title="Featured"
        subtitle="Paid places at the top of Find a cooperative. The rest of the top list is earned by activity."
        actions={
          <div className="flex gap-2">
            <a href="/cooperatives" target="_blank" rel="noreferrer">
              <Button variant="secondary" icon="open_in_new">View directory</Button>
            </a>
            <Button icon="redeem" onClick={() => setGranting(true)}>Grant a place</Button>
          </div>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="Featured now" icon="star" value={s ? `${s.live} of ${s.featured_slots}` : '—'} />
        <StatTile label="Scheduled" icon="schedule" iconTone="neutral" value={s ? num(s.scheduled) : '—'} />
        <StatTile label="Revenue, last 30 days" icon="payments" iconTone="gold" value={s ? naira(s.revenue_30d) : '—'} />
        <StatTile label="Revenue, all time" icon="savings" iconTone="gold" value={s ? naira(s.revenue_total) : '—'} />
      </div>

      <div className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_1.4fr]">
        <SettingsCard />
        <PackagesCard />
      </div>

      <PlacementsCard />

      {granting && <GrantModal onClose={() => setGranting(false)} />}
    </div>
  )
}

function SettingsCard() {
  const toast = useToast()
  const { data, isLoading, isError } = useFeaturedSettings()
  const update = useUpdateFeaturedSettings()
  const [form, setForm] = useState<{ top: string; slots: string } | null>(null)
  const values = form ?? (data ? { top: String(data.directory_top_size), slots: String(data.featured_slots) } : null)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!values) return
    try {
      await update.mutateAsync({ directory_top_size: Number(values.top), featured_slots: Number(values.slots) })
      setForm(null)
      toast('Saved')
    } catch (err) {
      toast(apiErrorMessage(err, 'Could not save'), 'error')
    }
  }

  return (
    <Card>
      <CardHeader title="Top list" subtitle="What Find a cooperative shows first" />
      <QueryState isLoading={isLoading} isError={isError} minHeight={120}>
        {values && (
          <form onSubmit={save} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Places in the top list">
                <input type="number" min={3} max={50} value={values.top}
                  onChange={(e) => setForm({ ...values, top: e.target.value })} className="input" />
              </Field>
              <Field label="Of which paid, at most">
                <input type="number" min={0} max={50} value={values.slots}
                  onChange={(e) => setForm({ ...values, slots: e.target.value })} className="input" />
              </Field>
            </div>
            <p className="text-[12px] text-muted">
              With {values.slots || 0} paid of {values.top || 0}, at least{' '}
              {Math.max(0, Number(values.top) - Number(values.slots))} places are earned by activity. When every paid
              place is taken, new purchases start as soon as one frees up. 0 stops sales.
            </p>
            <div className="flex justify-end">
              <Button type="submit" size="sm" disabled={!form} loading={update.isPending}>Save</Button>
            </div>
          </form>
        )}
      </QueryState>
    </Card>
  )
}

function PackagesCard() {
  const toast = useToast()
  const { data = [], isLoading, isError } = useFeaturedPackages()
  const save = useSaveFeaturedPackage()
  const remove = useDeleteFeaturedPackage()
  const [editing, setEditing] = useState<Partial<FeaturedPackage> | null>(null)

  async function toggle(p: FeaturedPackage) {
    try {
      await save.mutateAsync({ id: p.id, active: !p.active })
    } catch (err) {
      toast(apiErrorMessage(err, 'Could not update'), 'error')
    }
  }

  const columns: Column<FeaturedPackage>[] = [
    { key: 'name', header: 'Package', render: (p) => <span className="font-medium text-ink">{p.name}</span> },
    { key: 'days', header: 'Days', render: (p) => <span className="tnum">{p.days}</span> },
    {
      key: 'price',
      header: 'Price',
      render: (p) => (
        <span className="tnum">
          {naira(p.price)} <span className="text-[12px] text-muted">· {naira(Number(p.price) / p.days)}/day</span>
        </span>
      ),
    },
    {
      key: 'active',
      header: 'On sale',
      render: (p) => (
        <button type="button" onClick={() => toggle(p)}>
          <Badge tone={p.active ? 'green' : 'neutral'} dot>{p.active ? 'On sale' : 'Off'}</Badge>
        </button>
      ),
    },
    {
      key: 'edit',
      header: '',
      render: (p) => (
        <button type="button" onClick={() => setEditing(p)} className="rounded p-1 text-muted-2 hover:text-ink" title="Edit">
          <Icon name="edit" size={16} />
        </button>
      ),
    },
  ]

  return (
    <Card padded={false}>
      <div className="px-5 pt-5">
        <CardHeader
          title="Packages"
          subtitle="What cooperatives can buy"
          action={<Button size="sm" variant="secondary" icon="add" onClick={() => setEditing({ active: true })}>Add</Button>}
        />
      </div>
      <QueryState isLoading={isLoading} isError={isError} minHeight={120}>
        <Table columns={columns} rows={data} rowKey={(p) => p.id}
          empty={<span className="text-sm text-muted">No packages. Add one to start selling.</span>} />
      </QueryState>
      {editing && (
        <PackageModal
          pkg={editing}
          onClose={() => setEditing(null)}
          onSave={async (input) => {
            try {
              await save.mutateAsync(input)
              toast('Package saved')
              setEditing(null)
            } catch (err) {
              toast(apiErrorMessage(err, 'Could not save the package'), 'error')
            }
          }}
          onDelete={
            editing.id
              ? async () => {
                  try {
                    await remove.mutateAsync(editing.id!)
                    toast('Package deleted')
                    setEditing(null)
                  } catch (err) {
                    toast(apiErrorMessage(err, 'Could not delete'), 'error')
                  }
                }
              : undefined
          }
          busy={save.isPending || remove.isPending}
        />
      )}
    </Card>
  )
}

function PackageModal({
  pkg,
  onClose,
  onSave,
  onDelete,
  busy,
}: {
  pkg: Partial<FeaturedPackage>
  onClose: () => void
  onSave: (p: Partial<FeaturedPackage>) => void
  onDelete?: () => void
  busy: boolean
}) {
  const [form, setForm] = useState({
    name: pkg.name ?? '',
    days: pkg.days ? String(pkg.days) : '',
    price: pkg.price ? String(Number(pkg.price)) : '',
  })
  return (
    <Modal open onClose={onClose} title={pkg.id ? `Edit ${pkg.name}` : 'New package'}
      subtitle="Price changes apply to new purchases only">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          onSave({ id: pkg.id, name: form.name, days: Number(form.days), price: form.price })
        }}
        className="space-y-3"
      >
        <Field label="Name">
          <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="input" placeholder="1 month" />
        </Field>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Days">
            <input required type="number" min={1} max={366} value={form.days} onChange={(e) => setForm({ ...form, days: e.target.value })} className="input" />
          </Field>
          <Field label="Price (₦)">
            <input required type="number" min={1} step="0.01" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} className="input" />
          </Field>
        </div>
        <div className="flex items-center justify-between pt-2">
          {onDelete ? (
            <Button type="button" variant="ghost" size="sm" icon="delete" onClick={onDelete}>Delete</Button>
          ) : <span />}
          <div className="flex gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={onClose}>Cancel</Button>
            <Button type="submit" size="sm" loading={busy}>Save</Button>
          </div>
        </div>
      </form>
    </Modal>
  )
}

function PlacementsCard() {
  const toast = useToast()
  const [filter, setFilter] = useState<FeaturedPhase | 'all'>('all')
  const { data = [], isLoading, isError } = useFeaturedPlacements(filter === 'pending')
  const act = usePlacementAction()
  const [cancelling, setCancelling] = useState<FeaturedPlacement | null>(null)
  const rows = filter === 'all' ? data : data.filter((p) => p.phase === filter)

  async function recheck(p: FeaturedPlacement) {
    try {
      const res = await act.mutateAsync({ id: p.id, action: 'recheck' })
      toast(res.status === 'paid' ? 'Paystack confirmed it — now paid' : 'Still not paid at Paystack')
    } catch (err) {
      toast(apiErrorMessage(err, 'Could not check'), 'error')
    }
  }

  const columns: Column<FeaturedPlacement>[] = [
    {
      key: 'coop',
      header: 'Cooperative',
      render: (p) => (
        <div>
          <a href={`/c/${p.cooperative_slug}`} target="_blank" rel="noreferrer" className="font-medium text-ink hover:underline">
            {p.cooperative_name}
          </a>
          <div className="text-[12px] text-muted">
            {p.source === 'complimentary' ? `Granted${p.created_by_name ? ` by ${p.created_by_name}` : ''}` : p.package_name ?? `${p.days} days`}
            {p.note && ` · ${p.note}`}
          </div>
        </div>
      ),
    },
    {
      key: 'when',
      header: 'Period',
      render: (p) => (
        <span className="text-[13px]">
          {p.starts_at ? `${longDate(p.starts_at)} – ${longDate(p.ends_at)}` : `${p.days} days, not scheduled`}
        </span>
      ),
    },
    { key: 'phase', header: 'Status', render: (p) => <Badge tone={PHASE_TONE[p.phase]} dot>{PHASE_LABEL[p.phase]}</Badge> },
    {
      key: 'results',
      header: 'Results',
      render: (p) => (
        <span className="text-[13px] tnum">
          {num(p.page_views)} visits · {num(p.join_requests)} requests
        </span>
      ),
    },
    { key: 'amount', header: 'Amount', render: (p) => <span className="tnum">{Number(p.amount) ? naira(p.amount) : '—'}</span> },
    {
      key: 'actions',
      header: '',
      render: (p) =>
        p.phase === 'pending' ? (
          <Button size="sm" variant="secondary" onClick={() => recheck(p)} loading={act.isPending}>Check Paystack</Button>
        ) : p.phase === 'live' || p.phase === 'scheduled' ? (
          <Button size="sm" variant="ghost" onClick={() => setCancelling(p)}>Cancel</Button>
        ) : null,
    },
  ]

  return (
    <Card padded={false}>
      <div className="px-5 pt-5">
        <CardHeader title="Placements" subtitle="Every featured period sold or granted" />
        <div className="mb-3 flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              className={`rounded-full px-3 py-1 text-[12px] font-medium transition ${
                filter === f.key ? 'bg-green text-paper' : 'bg-sand-deep text-ink-soft hover:bg-sand'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>
      <QueryState isLoading={isLoading} isError={isError} minHeight={160}>
        <Table columns={columns} rows={rows} rowKey={(p) => p.id}
          empty={<span className="text-sm text-muted">Nothing here yet.</span>} />
      </QueryState>
      {cancelling && (
        <Modal open onClose={() => setCancelling(null)} title={`Cancel ${cancelling.cooperative_name}’s placement?`}
          subtitle="It stops showing at once. Any refund is arranged outside the platform.">
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" size="sm" onClick={() => setCancelling(null)}>Keep it</Button>
            <Button
              size="sm"
              loading={act.isPending}
              onClick={async () => {
                try {
                  await act.mutateAsync({ id: cancelling.id, action: 'cancel' })
                  toast('Placement cancelled')
                  setCancelling(null)
                } catch (err) {
                  toast(apiErrorMessage(err, 'Could not cancel'), 'error')
                }
              }}
            >
              Cancel placement
            </Button>
          </div>
        </Modal>
      )}
    </Card>
  )
}

function GrantModal({ onClose }: { onClose: () => void }) {
  const toast = useToast()
  const grant = useGrantFeatured()
  const [coop, setCoop] = useState<number | null>(null)
  const [days, setDays] = useState('14')
  const [note, setNote] = useState('')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (coop == null) return
    try {
      const p = await grant.mutateAsync({ cooperative: coop, days: Number(days), note })
      toast(p.phase === 'live' ? `${p.cooperative_name} is featured now` : `${p.cooperative_name} is featured from ${longDate(p.starts_at)}`)
      onClose()
    } catch (err) {
      toast(apiErrorMessage(err, 'Could not grant the place'), 'error')
    }
  }

  return (
    <Modal open onClose={onClose} title="Grant a featured place" subtitle="Free of charge — a launch offer or a make-good. Uses a slot like a purchase.">
      <form onSubmit={submit} className="space-y-3">
        <Field label="Cooperative">
          <CooperativeSearchSelect value={coop} onChange={setCoop} placeholder="Search cooperatives…" />
        </Field>
        <Field label="Days">
          <input type="number" min={1} max={366} required value={days} onChange={(e) => setDays(e.target.value)} className="input" />
        </Field>
        <Field label="Note" hint="Shown to the platform team only.">
          <input value={note} maxLength={255} onChange={(e) => setNote(e.target.value)} className="input" placeholder="Launch offer" />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>Cancel</Button>
          <Button type="submit" size="sm" disabled={coop == null} loading={grant.isPending}>Grant</Button>
        </div>
      </form>
    </Modal>
  )
}
