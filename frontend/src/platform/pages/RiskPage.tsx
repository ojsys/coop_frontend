import { useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader } from '@/ui/PageHeader'
import { Card } from '@/ui/Card'
import { Badge, type Tone } from '@/ui/Badge'
import { Button } from '@/ui/Button'
import { Modal } from '@/ui/Modal'
import { QueryState } from '@/ui/QueryState'
import { Table, type Column } from '@/ui/Table'
import { useToast } from '@/ui/toast'
import { apiErrorMessage } from '@/lib/apiError'
import { dateTime, naira } from '@/lib/format'
import { useDecideRiskAlert, useRiskAlerts, type RiskAlert } from '@/api/risk'

/**
 * Fraud review.
 *
 * Money leaving a society is screened as it goes. Anything suspicious lands
 * here and is emailed to platform admins; a high-risk payment that had not left
 * yet is held, and nothing is sent until someone here releases it. Blocking it
 * returns the money to where it came from (and rejects a loan it was paying).
 */

const FILTERS = [
  { key: 'held', label: 'Held — money waiting' },
  { key: 'open', label: 'Flagged' },
  { key: 'released,blocked,dismissed', label: 'Decided' },
  { key: '', label: 'All' },
]

const SEVERITY: Record<string, Tone> = { high: 'danger', medium: 'gold', low: 'neutral' }
const STATUS: Record<string, Tone> = {
  held: 'danger',
  open: 'gold',
  released: 'green',
  blocked: 'neutral',
  dismissed: 'neutral',
}
const STATUS_LABEL: Record<string, string> = {
  held: 'Held',
  open: 'Flagged',
  released: 'Released',
  blocked: 'Blocked',
  dismissed: 'Dismissed',
}

export function RiskPage() {
  const [status, setStatus] = useState('held')
  const { data: alerts = [], isLoading, isError } = useRiskAlerts(status)
  const [open, setOpen] = useState<RiskAlert | null>(null)

  const columns: Column<RiskAlert>[] = [
    {
      key: 'when',
      header: 'When',
      render: (a) => <span className="text-[13px] text-muted">{dateTime(a.created_at)}</span>,
    },
    {
      key: 'coop',
      header: 'Cooperative',
      render: (a) => <span className="font-medium text-ink">{a.cooperative_name}</span>,
    },
    {
      key: 'what',
      header: 'What',
      render: (a) => (
        <div className="max-w-[360px]">
          <div className="truncate text-[13px] text-ink-soft">{a.summary}</div>
          <div className="truncate text-[12px] text-muted">{a.findings[0]?.message}</div>
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      render: (a) => <span className="font-mono text-[13px]">{naira(a.amount)}</span>,
    },
    {
      key: 'severity',
      header: 'Risk',
      render: (a) => (
        <Badge tone={SEVERITY[a.severity]} dot>
          {a.severity === 'high' ? 'High' : a.severity === 'medium' ? 'Medium' : 'Low'}
        </Badge>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (a) => <Badge tone={STATUS[a.status]}>{STATUS_LABEL[a.status]}</Badge>,
    },
  ]

  return (
    <div>
      <PageHeader
        title="Fraud review"
        subtitle="Money leaving cooperatives that the checks found suspicious. Held payments go nowhere until you release them."
      />

      <div className="mb-4 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setStatus(f.key)}
            className={`rounded-full px-3 py-1.5 text-[13px] font-medium transition ${
              status === f.key ? 'bg-green text-paper' : 'bg-sand-deep text-ink-soft hover:bg-sand'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <Card padded={false}>
        <QueryState isLoading={isLoading} isError={isError} minHeight={200}>
          <Table
            columns={columns}
            rows={alerts}
            rowKey={(a) => a.id}
            onRowClick={setOpen}
            empty={<span className="text-sm text-muted">Nothing here.</span>}
          />
        </QueryState>
      </Card>

      {open && <ReviewModal alert={open} onClose={() => setOpen(null)} />}
    </div>
  )
}

function ReviewModal({ alert, onClose }: { alert: RiskAlert; onClose: () => void }) {
  const decide = useDecideRiskAlert()
  const toast = useToast()
  const [note, setNote] = useState('')
  const held = alert.status === 'held'

  async function act(decision: 'release' | 'block' | 'dismiss') {
    try {
      await decide.mutateAsync({ id: alert.id, decision, note })
      toast(
        decision === 'release'
          ? 'Released — it is being paid'
          : decision === 'block'
            ? 'Blocked — the money is back where it came from'
            : 'Dismissed',
      )
      onClose()
    } catch (err) {
      toast(apiErrorMessage(err, 'Could not record the decision'), 'error')
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      width={620}
      title={`${naira(alert.amount)} · ${alert.cooperative_name}`}
      subtitle={`${alert.subject_display} · ${dateTime(alert.created_at)}`}
    >
      <div className="max-h-[65vh] space-y-5 overflow-y-auto">
        <p className="text-[13px] text-ink-soft">{alert.summary}</p>

        <section>
          <h4 className="mb-2 text-[13px] font-semibold text-ink">Why it was flagged</h4>
          <ul className="space-y-2">
            {alert.findings.map((f, i) => (
              <li key={i} className="flex items-start gap-2 rounded-lg border border-line px-3 py-2">
                <Badge tone={SEVERITY[f.severity]}>{f.severity}</Badge>
                <span className="text-[13px] text-ink-soft">{f.message}</span>
              </li>
            ))}
          </ul>
        </section>

        {alert.objections.length > 0 && (
          <section>
            <h4 className="mb-2 text-[13px] font-semibold text-ink">What members said</h4>
            <ul className="space-y-1">
              {alert.objections.map((o, i) => (
                <li key={i} className="rounded-lg bg-sand/60 px-3 py-2 text-[13px] text-ink-soft">
                  “{o.note || 'No note given'}” <span className="text-muted">· {dateTime(o.at)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <dl className="grid grid-cols-2 gap-2 text-[13px]">
          <dt className="text-muted">Set off by</dt>
          <dd className="text-ink-soft">{alert.actor_name ?? 'System'}</dd>
          {alert.reviewed_at && (
            <>
              <dt className="text-muted">Decided</dt>
              <dd className="text-ink-soft">
                {STATUS_LABEL[alert.status]} by {alert.reviewed_by_name} · {dateTime(alert.reviewed_at)}
                {alert.review_note && <div className="text-muted">“{alert.review_note}”</div>}
              </dd>
            </>
          )}
        </dl>

        {(held || alert.status === 'open') && (
          <div className="space-y-2 border-t border-line pt-4">
            <textarea
              rows={2}
              value={note}
              maxLength={255}
              className="input"
              placeholder="What you checked — e.g. “Called the Chairperson; she confirmed the loan.” The officers see this note."
              onChange={(e) => setNote(e.target.value)}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Link
                to={`/platform/cooperatives/${alert.cooperative_id}`}
                className="text-[13px] font-medium text-green hover:underline"
              >
                Open the cooperative
              </Link>
              <div className="flex gap-2">
                {held ? (
                  <>
                    <Button size="sm" variant="secondary" icon="block" loading={decide.isPending}
                      onClick={() => act('block')}>
                      Block
                    </Button>
                    <Button size="sm" icon="check" loading={decide.isPending}
                      onClick={() => act('release')}>
                      Release
                    </Button>
                  </>
                ) : (
                  <Button size="sm" variant="secondary" loading={decide.isPending}
                    onClick={() => act('dismiss')}>
                    Mark reviewed
                  </Button>
                )}
              </div>
            </div>
            {held && (
              <p className="text-[12px] text-muted">
                Release sends the money now. Block stops it for good, returns any money set aside,
                and rejects the loan it was paying.
              </p>
            )}
          </div>
        )}
      </div>
    </Modal>
  )
}
