import { useState } from 'react'
import { useDashboard, useLoans, useWallet } from '@/api/hooks'
import { ExportReportModal } from '@/console/ExportReportModal'
import { WalletShortBanner } from '@/console/FundWalletPrompt'
import { VerificationBanner } from '@/console/VerificationBanner'
import { RenewPanel } from '@/console/RenewSubscription'
import { useSubscriptionState } from '@/console/subscription'
import { useAuth } from '@/auth/AuthContext'
import { PageHeader } from '@/ui/PageHeader'
import { StatTile } from '@/ui/StatTile'
import { Card, CardHeader } from '@/ui/Card'
import { TrendArea } from '@/ui/Charts'
import { Button } from '@/ui/Button'
import { Icon } from '@/ui/Icon'
import { Spinner } from '@/ui/Spinner'
import { ErrorState } from '@/ui/EmptyState'
import { naira, num } from '@/lib/format'

/** The last twelve months, newest first, as `YYYY-MM`. */
function recentMonths(count = 12) {
  const now = new Date()
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  })
}

/** A `YYYY-MM` month as the export's start/end dates, ending today at most. */
function monthPeriod(period: string) {
  const [y, m] = period.split('-').map(Number)
  const today = new Date()
  const last = new Date(y, m, 0)
  const end = last > today ? today : last
  const iso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  return { start: iso(new Date(y, m - 1, 1)), end: iso(end) }
}

function monthYearLabel(period: string) {
  const [y, m] = period.split('-').map(Number)
  return new Date(y, (m || 1) - 1, 1).toLocaleDateString('en-NG', { month: 'long', year: 'numeric' })
}

function monthLabel(period: string) {
  const [y, m] = period.split('-').map(Number)
  return new Date(y, (m || 1) - 1, 1).toLocaleDateString('en-NG', { month: 'short' })
}

export function DashboardPage() {
  const { user, activeMembership } = useAuth()
  // The month the figures are for. The trend chart always shows the last six
  // months; the tiles follow this.
  const months = recentMonths()
  const [period, setPeriod] = useState(months[0])
  const [year, month] = period.split('-').map(Number)
  const { data, isLoading, isError } = useDashboard({ year, month })
  const [exporting, setExporting] = useState(false)
  const isCurrentMonth = period === months[0]
  // Approved loans waiting on an empty wallet are the one thing here that
  // stops a member being paid, so it is said on arrival, not only on Loans.
  const { data: loans = [] } = useLoans()
  const wallet = useWallet()

  const firstName = user?.full_name?.split(' ')[0] ?? 'there'
  const { lapsed } = useSubscriptionState()

  if (lapsed) {
    return (
      <div className="max-w-3xl">
        <PageHeader title="Society Dashboard" subtitle={<span>Welcome back, {firstName}</span>} />
        <RenewPanel />
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        title="Society Dashboard"
        subtitle={<span>Welcome back, {firstName}</span>}
        actions={
          <>
            <label className="relative inline-flex items-center">
              <span className="sr-only">Month shown</span>
              <Icon name="calendar_month" size={18} className="pointer-events-none absolute left-2.5 text-ink-soft" />
              <select
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
                className="h-8 cursor-pointer appearance-none rounded-md border border-line bg-card pl-8 pr-7 text-[13px] font-semibold text-ink-soft hover:bg-sand-deep"
              >
                {months.map((p) => (
                  <option key={p} value={p}>{monthYearLabel(p)}</option>
                ))}
              </select>
              <Icon name="expand_more" size={18} className="pointer-events-none absolute right-1.5 text-muted-2" />
            </label>
            {activeMembership?.is_officer && (
              <Button variant="secondary" icon="download" size="sm" onClick={() => setExporting(true)}>
                Export report
              </Button>
            )}
          </>
        }
      />

      <RenewPanel />
      <VerificationBanner />

      {exporting && (
        <ExportReportModal initial={monthPeriod(period)} onClose={() => setExporting(false)} />
      )}

      {wallet.data && (
        <WalletShortBanner
          loans={loans}
          walletBalance={Number(wallet.data.balance)}
          canManage={activeMembership?.is_privileged ?? false}
        />
      )}

      {isLoading && (
        <div className="flex justify-center py-20">
          <Spinner className="size-7" />
        </div>
      )}
      {isError && <ErrorState />}

      {data && (
        <>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-2 xl:grid-cols-4">
            <StatTile
              label={`Contributions · ${isCurrentMonth ? 'this month' : monthYearLabel(period)}`}
              value={naira(data.contributions_this_period)}
              icon="payments"
              iconTone="green"
            />
            <StatTile
              label="Total savings"
              value={naira(data.total_savings)}
              icon="savings"
              iconTone="gold"
            />
            <StatTile
              label="Arrears outstanding"
              value={naira(data.arrears_outstanding)}
              icon="error"
              iconTone="danger"
              foot={`${data.members_in_arrears} members behind`}
            />
            <StatTile
              label="Active members"
              value={num(data.active_members)}
              icon="group"
              iconTone="green"
              foot={`of ${num(data.total_members)} · ${data.participation_rate}% participation`}
            />
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[1.6fr_1fr]">
            <Card>
              <CardHeader
                title="Contributions trend"
                subtitle="Monthly collected · last 6 months"
              />
              <TrendArea
                data={data.contributions_trend.map((p) => ({
                  month: monthLabel(p.period),
                  total: Number(p.total),
                }))}
                xKey="month"
                yKey="total"
                height={240}
              />
            </Card>

            <Card>
              <CardHeader title="Reconciliation" subtitle="Settlement cycle" />
              <div className="flex items-end gap-2">
                <span className="font-display text-4xl font-semibold text-green tnum">
                  {data.reconciliation.match_accuracy}%
                </span>
                <span className="pb-1.5 text-sm text-muted">matched</span>
              </div>
              <div className="mt-4 space-y-2.5 text-sm">
                <ReconRow label="Ingested" value={data.reconciliation.ingested} icon="download" tone="text-muted" />
                <ReconRow label="Matched" value={data.reconciliation.matched} icon="check_circle" tone="text-green-bright" />
                <ReconRow label="Exceptions" value={data.reconciliation.exceptions} icon="error" tone="text-danger" />
              </div>
              {data.reconciliation.exceptions > 0 && (
                <button className="mt-4 flex w-full items-center justify-between rounded-md bg-sand px-3 py-2.5 text-sm font-medium text-ink-soft transition hover:bg-sand-deep">
                  Resolve {data.reconciliation.exceptions} exceptions
                  <Icon name="arrow_forward" size={18} />
                </button>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  )
}

function ReconRow({
  label,
  value,
  icon,
  tone,
}: {
  label: string
  value: number
  icon: string
  tone: string
}) {
  return (
    <div className="flex items-center justify-between">
      <span className="flex items-center gap-2 text-muted">
        <Icon name={icon} size={17} className={tone} />
        {label}
      </span>
      <span className="font-mono font-medium text-ink tnum">{num(value)}</span>
    </div>
  )
}
