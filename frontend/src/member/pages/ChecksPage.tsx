import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { MemberHeader } from '../MemberShell'
import { QueryState } from '@/ui/QueryState'
import { Modal } from '@/ui/Modal'
import { Button } from '@/ui/Button'
import { Icon } from '@/ui/Icon'
import { useToast } from '@/ui/toast'
import { apiErrorMessage } from '@/lib/apiError'
import { dateTime, naira } from '@/lib/format'
import { useObjectToPayment, useWitnessChecks, type WitnessCheck } from '@/api/risk'
import { BackLink, Empty } from './LoansPage'

/**
 * Large loans and withdrawals this member was picked at random to look over.
 *
 * Nothing is asked of them if it looks fine. If it does not, one tap sends it
 * to the platform team — not the society's officers — and the money waits.
 */
export function ChecksPage() {
  const navigate = useNavigate()
  const { data: checks = [], isLoading, isError } = useWitnessChecks()
  const [objecting, setObjecting] = useState<WitnessCheck | null>(null)

  return (
    <div>
      <MemberHeader title="Payment checks" back={<BackLink onClick={() => navigate('/app')} />} />

      <div className="px-5 md:px-0">
        <p className="mb-4 text-[13px] text-muted">
          Members are picked at random to look over large loans and withdrawals before they are paid.
          If something looks wrong, tell the platform team. Your officers are not told who raised it.
        </p>
        <QueryState isLoading={isLoading} isError={isError}>
          {checks.length === 0 ? (
            <Empty icon="fact_check" title="Nothing to check" hint="You will be told here if you are picked." />
          ) : (
            <div className="space-y-3">
              {checks.map((c) => (
                <div key={c.id} className="rounded-2xl border border-line bg-card p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-[12px] uppercase tracking-wide text-muted-2">{c.subject_display}</div>
                      <div className="font-display text-2xl font-semibold text-ink tnum">{naira(c.amount)}</div>
                    </div>
                    {c.objected_at ? (
                      <span className="rounded-full bg-gold-50 px-2.5 py-1 text-[12px] font-medium text-gold-deep">
                        Concern sent
                      </span>
                    ) : c.window_open ? (
                      <span className="rounded-full bg-green-50 px-2.5 py-1 text-[12px] font-medium text-green">
                        Open
                      </span>
                    ) : (
                      <span className="rounded-full bg-sand-deep px-2.5 py-1 text-[12px] font-medium text-muted">
                        Closed
                      </span>
                    )}
                  </div>
                  <dl className="mt-3 grid grid-cols-[auto,1fr] gap-x-3 gap-y-1 text-[13px]">
                    <dt className="text-muted">For member</dt>
                    <dd className="text-ink-soft">{c.beneficiary_label}</dd>
                    <dt className="text-muted">Purpose</dt>
                    <dd className="text-ink-soft">{c.purpose || 'Not given'}</dd>
                    <dt className="text-muted">Requested by</dt>
                    <dd className="text-ink-soft">{c.requested_by_name || 'The member'}</dd>
                    <dt className="text-muted">Check until</dt>
                    <dd className="text-ink-soft">{dateTime(c.window_ends_at)}</dd>
                  </dl>
                  {c.objected_at ? (
                    <p className="mt-3 text-[13px] text-muted">
                      You raised a concern {dateTime(c.objected_at)}. The platform team is reviewing it.
                    </p>
                  ) : (
                    <Button
                      size="sm"
                      variant="secondary"
                      icon="report"
                      className="mt-3 w-full"
                      onClick={() => setObjecting(c)}
                    >
                      This looks wrong
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </QueryState>
      </div>

      {objecting && <ObjectModal check={objecting} onClose={() => setObjecting(null)} />}
    </div>
  )
}

function ObjectModal({ check, onClose }: { check: WitnessCheck; onClose: () => void }) {
  const send = useObjectToPayment()
  const toast = useToast()
  const [note, setNote] = useState('')

  async function submit() {
    try {
      await send.mutateAsync({ id: check.id, note })
      toast('Sent to the platform team. Thank you.')
      onClose()
    } catch (err) {
      toast(apiErrorMessage(err, 'Could not send your concern'), 'error')
    }
  }

  return (
    <Modal open onClose={onClose} title="What looks wrong?"
      subtitle={`${check.subject_display} of ${naira(check.amount)} for ${check.beneficiary_label}`}>
      <div className="space-y-3">
        <div className="flex gap-2 rounded-lg bg-sand/60 px-3 py-2 text-[13px] text-ink-soft">
          <Icon name="shield" size={18} className="shrink-0 text-green" />
          The payment will wait while the platform team looks into it. Your officers will not be told it was you.
        </div>
        <textarea
          rows={4}
          autoFocus
          value={note}
          maxLength={500}
          className="input"
          placeholder="For example: I don't know any member with this number, or this person left the society last year."
          onChange={(e) => setNote(e.target.value)}
        />
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button icon="report" loading={send.isPending} onClick={submit}>Send concern</Button>
        </div>
      </div>
    </Modal>
  )
}
