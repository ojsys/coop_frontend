import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  PHASE_LABEL,
  type FeaturedPlacement,
  type QuotedPackage,
  useFeaturedOverview,
  usePurchaseFeatured,
  useVerifyFeatured,
} from '@/api/featured'
import { useCooperative } from '@/api/hooks'
import { useAuth } from '@/auth/AuthContext'
import { PageHeader } from '@/ui/PageHeader'
import { Card, CardHeader } from '@/ui/Card'
import { Badge, type Tone } from '@/ui/Badge'
import { Button } from '@/ui/Button'
import { Icon } from '@/ui/Icon'
import { QueryState } from '@/ui/QueryState'
import { Table, type Column } from '@/ui/Table'
import { useToast } from '@/ui/toast'
import { apiErrorMessage } from '@/lib/apiError'
import { longDate, naira, num } from '@/lib/format'
import { openPaystackCheckout } from '@/lib/paystack'

/**
 * Get featured: pay to sit at the top of Find a cooperative (/cooperatives).
 *
 * Paid places come first in the top list, a few at a time; the rest is earned
 * by activity. Each package shows when it would start — straight away, or when
 * a place frees up if all are taken — before anyone pays.
 */

const PHASE_TONE: Record<FeaturedPlacement['phase'], Tone> = {
  pending: 'gold',
  scheduled: 'blue',
  live: 'green',
  ended: 'neutral',
  cancelled: 'neutral',
}

export function FeaturedPage() {
  const toast = useToast()
  const { activeMembership, activeCooperativeId } = useAuth()
  const canBuy = activeMembership?.is_privileged ?? false
  const coop = useCooperative(activeCooperativeId ?? undefined)
  const { data, isLoading, isError } = useFeaturedOverview()
  const purchase = usePurchaseFeatured()
  const verify = useVerifyFeatured()
  const [buying, setBuying] = useState<number | null>(null)

  // Back from Paystack's hosted checkout with ?reference=… — confirm it.
  const [params, setParams] = useSearchParams()
  const returned = params.get('reference') || params.get('trxref')
  const confirming = useRef(false)
  useEffect(() => {
    if (!returned || confirming.current) return
    confirming.current = true
    confirm(returned).finally(() => setParams({}, { replace: true }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [returned])

  async function confirm(reference: string) {
    try {
      const result = await verify.mutateAsync(reference)
      toast(
        result.paid
          ? result.placement.phase === 'live'
            ? 'Payment received — you are featured now.'
            : `Payment received — you are featured from ${longDate(result.placement.starts_at)}.`
          : 'Paystack has not confirmed this payment yet. Refresh in a minute.',
        result.paid ? undefined : 'error',
      )
    } catch (err) {
      toast(apiErrorMessage(err, 'Could not confirm the payment.'), 'error')
    }
  }

  async function buy(pkg: QuotedPackage) {
    setBuying(pkg.id)
    try {
      const started = await purchase.mutateAsync(pkg.id)
      if (started.payment_error) {
        toast(started.payment_error, 'error')
        return
      }
      if (started.authorization_url) {
        window.location.assign(started.authorization_url)
        return
      }
      if (started.paystack_public_key && !started.simulated) {
        await openPaystackCheckout({
          publicKey: started.paystack_public_key,
          email: started.payer_email,
          amountKobo: Math.round(Number(started.amount) * 100),
          reference: started.reference,
          // No subaccount: this is the platform's charge, not the society's.
          onSuccess: (reference) => void confirm(reference),
          onClose: () => toast('Payment was cancelled.'),
        })
        return
      }
      if (started.simulated) {
        // No live Paystack key (development): settle as the gateway would.
        await confirm(started.reference)
        return
      }
      toast('Online payment is not available yet. Contact support to be featured.', 'error')
    } catch (err) {
      toast(apiErrorMessage(err, 'Could not start the payment.'), 'error')
    } finally {
      setBuying(null)
    }
  }

  const placements = data?.placements ?? []
  const current = placements.find((p) => p.phase === 'live')
  const next = placements
    .filter((p) => p.phase === 'scheduled')
    .sort((a, b) => (a.starts_at ?? '').localeCompare(b.starts_at ?? ''))[0]
  const totals = placements
    .filter((p) => p.phase !== 'cancelled')
    .reduce((t, p) => ({ views: t.views + p.page_views, joins: t.joins + p.join_requests }), { views: 0, joins: 0 })

  const columns: Column<FeaturedPlacement>[] = [
    {
      key: 'period',
      header: 'Period',
      render: (p) => (
        <div>
          <div className="font-medium text-ink">
            {p.package_name ?? `${p.days} days`}
            {p.source === 'complimentary' && <span className="ml-1.5 text-[12px] text-muted">(complimentary)</span>}
          </div>
          <div className="text-[12px] text-muted">
            {p.starts_at ? `${longDate(p.starts_at)} – ${longDate(p.ends_at)}` : '—'}
          </div>
        </div>
      ),
    },
    { key: 'phase', header: 'Status', render: (p) => <Badge tone={PHASE_TONE[p.phase]} dot>{PHASE_LABEL[p.phase]}</Badge> },
    { key: 'views', header: 'Page visits', render: (p) => <span className="tnum">{num(p.page_views)}</span> },
    { key: 'joins', header: 'Join requests', render: (p) => <span className="tnum">{num(p.join_requests)}</span> },
    { key: 'amount', header: 'Paid', render: (p) => <span className="tnum">{Number(p.amount) ? naira(p.amount) : '—'}</span> },
  ]

  return (
    <div>
      <PageHeader
        title="Get featured"
        subtitle="Put your cooperative at the top of Find a cooperative, where people choose which society to join."
        actions={
          coop.data?.slug ? (
            <a href="/cooperatives" target="_blank" rel="noreferrer">
              <Button variant="secondary" size="sm" icon="open_in_new">See the directory</Button>
            </a>
          ) : undefined
        }
      />

      <QueryState isLoading={isLoading} isError={isError} minHeight={240}>
        {data && (
          <div className="space-y-4">
            <Status
              current={current}
              next={next}
              ineligible={data.ineligible_reason}
              slots={data.slots}
              taken={data.slots_taken}
              topSize={data.top_size}
            />

            <Card>
              <CardHeader
                title="Choose a package"
                subtitle={`Featured cooperatives appear first in the top ${data.top_size}, with a Featured badge. Buying again extends your time.`}
              />
              {data.packages.length === 0 ? (
                <p className="py-2 text-sm text-muted">No packages are on sale at the moment.</p>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {data.packages.map((p, i) => (
                    <div
                      key={p.id}
                      className={`flex flex-col rounded-xl border p-4 ${
                        i === 1 ? 'border-green bg-green-50/60' : 'border-line bg-paper'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-display text-[15px] font-semibold text-ink">{p.name}</span>
                        {i === 1 && <Badge tone="green">Popular</Badge>}
                      </div>
                      <div className="mt-2 font-display text-2xl font-semibold text-ink tnum">{naira(p.price)}</div>
                      <div className="text-[12px] text-muted">
                        {p.days} days · {naira(Number(p.price) / p.days)} a day
                      </div>
                      <div className="mt-3 flex items-start gap-1.5 text-[12px] text-ink-soft">
                        <Icon name={p.waits ? 'schedule' : 'bolt'} size={15} className={p.waits ? 'text-gold' : 'text-green'} />
                        <span>
                          {p.waits
                            ? `All places are taken — starts ${longDate(p.starts_at)}`
                            : 'Starts as soon as you pay'}
                          , ends {longDate(p.ends_at)}
                        </span>
                      </div>
                      <Button
                        className="mt-4"
                        size="sm"
                        icon="star"
                        disabled={!canBuy || Boolean(data.ineligible_reason) || buying != null}
                        loading={buying === p.id}
                        onClick={() => buy(p)}
                      >
                        {current || next ? 'Extend' : 'Get featured'}
                      </Button>
                    </div>
                  ))}
                </div>
              )}
              {!canBuy && (
                <p className="mt-3 text-[13px] text-muted">Only the society’s exco can buy a featured place.</p>
              )}
            </Card>

            <Card padded={false}>
              <div className="px-5 pt-5">
                <CardHeader
                  title="Your featured history"
                  subtitle={
                    placements.length
                      ? `${num(totals.views)} page visits and ${num(totals.joins)} join requests while featured`
                      : 'Results appear here once you have been featured.'
                  }
                />
              </div>
              <Table
                columns={columns}
                rows={placements}
                rowKey={(p) => p.id}
                empty={<span className="text-sm text-muted">Not featured yet.</span>}
              />
            </Card>

            <p className="text-[12px] text-muted-2">
              Make your page worth the visit: a clear “About” and “Who can join” under{' '}
              <Link to="/console/settings" className="text-green hover:underline">Settings → Public page</Link>{' '}
              turn visits into requests.
            </p>
          </div>
        )}
      </QueryState>
    </div>
  )
}

function Status({
  current,
  next,
  ineligible,
  slots,
  taken,
  topSize,
}: {
  current?: FeaturedPlacement
  next?: FeaturedPlacement
  ineligible: string | null
  slots: number
  taken: number
  topSize: number
}) {
  if (ineligible) {
    return (
      <div className="flex items-start gap-3 rounded-card border border-gold/40 bg-gold-50 px-5 py-4">
        <Icon name="info" size={20} className="mt-0.5 text-gold-deep" />
        <div className="text-[14px] text-ink-soft">{ineligible}</div>
      </div>
    )
  }
  if (current) {
    return (
      <div className="flex flex-wrap items-center gap-4 rounded-card bg-green px-5 py-4 text-paper">
        <Icon name="star" size={26} className="text-gold" />
        <div className="min-w-0 flex-1">
          <div className="font-display text-[17px] font-semibold">You are featured until {longDate(current.ends_at)}</div>
          <div className="text-[13px] text-green-100">
            {num(current.page_views)} page visits and {num(current.join_requests)} join requests so far
            {next && ` · next period starts ${longDate(next.starts_at)}`}
          </div>
        </div>
      </div>
    )
  }
  if (next) {
    return (
      <div className="flex items-center gap-3 rounded-card border border-line bg-card px-5 py-4">
        <Icon name="schedule" size={22} className="text-green" />
        <div className="text-[14px] text-ink-soft">
          Paid — you will be featured from <strong className="text-ink">{longDate(next.starts_at)}</strong>, when a place frees up.
        </div>
      </div>
    )
  }
  return (
    <div className="flex items-center gap-3 rounded-card border border-line bg-card px-5 py-4">
      <Icon name="star_outline" size={22} className="text-muted-2" />
      <div className="text-[14px] text-ink-soft">
        Not featured. {taken} of {slots} featured places in the top {topSize} are taken right now.
      </div>
    </div>
  )
}
