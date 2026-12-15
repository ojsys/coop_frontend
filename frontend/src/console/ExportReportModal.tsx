import { useState } from 'react'
import { Modal } from '@/ui/Modal'
import { Button } from '@/ui/Button'
import { Field } from '@/ui/Field'
import { useToast } from '@/ui/toast'
import { apiErrorMessage } from '@/lib/apiError'
import { downloadFile } from '@/lib/download'

/**
 * Export the society's activity report for a period, as a PDF.
 *
 * The report covers contributions, loans, withdrawals, overdue repayments, the
 * largest payments out, income and expenditure, membership changes, meetings
 * and dividends, and the controls an exco answers for (approvals, bank-account
 * changes, fraud-check holds). One year at most per report.
 */

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

function presets(today = new Date()) {
  const y = today.getFullYear()
  const m = today.getMonth()
  const q = Math.floor(m / 3) * 3
  return [
    { key: 'this-month', label: 'This month', start: new Date(y, m, 1), end: today },
    { key: 'last-month', label: 'Last month', start: new Date(y, m - 1, 1), end: new Date(y, m, 0) },
    { key: 'quarter', label: 'This quarter', start: new Date(y, q, 1), end: today },
    { key: 'year', label: 'This year', start: new Date(y, 0, 1), end: today },
    { key: 'last-year', label: 'Last year', start: new Date(y - 1, 0, 1), end: new Date(y - 1, 11, 31) },
  ].map((p) => ({ ...p, start: iso(p.start), end: iso(p.end) }))
}

export function ExportReportModal({
  initial,
  onClose,
}: {
  initial: { start: string; end: string }
  onClose: () => void
}) {
  const toast = useToast()
  const options = presets()
  const [start, setStart] = useState(initial.start)
  const [end, setEnd] = useState(initial.end)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const tooLong = (new Date(end).getTime() - new Date(start).getTime()) / 86_400_000 > 366
  const invalid = !start || !end || start > end || tooLong

  async function download() {
    setBusy(true)
    setError(null)
    try {
      await downloadFile('/reports/activity-report-pdf/', `activity-report-${start}-to-${end}.pdf`, { start, end })
      toast('Report downloaded')
      onClose()
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not build the report'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open onClose={onClose} title="Export activity report" subtitle="A PDF of the society's activity over a period">
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {options.map((p) => {
            const active = p.start === start && p.end === end
            return (
              <button
                key={p.key}
                type="button"
                onClick={() => { setStart(p.start); setEnd(p.end) }}
                className={`rounded-full px-3 py-1.5 text-[13px] font-medium transition ${
                  active ? 'bg-green text-paper' : 'bg-sand-deep text-ink-soft hover:bg-sand'
                }`}
              >
                {p.label}
              </button>
            )
          })}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="From">
            <input type="date" value={start} max={end} onChange={(e) => setStart(e.target.value)} className="input" />
          </Field>
          <Field label="To">
            <input type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} className="input" />
          </Field>
        </div>
        {tooLong && <p className="text-[13px] text-danger">A report covers at most one year.</p>}

        <div className="rounded-lg bg-sand/60 px-3 py-2.5 text-[12px] leading-relaxed text-ink-soft">
          Includes: a summary of the period, contributions by type, loans disbursed and overdue repayments,
          savings withdrawals, the largest payments out, income and expenditure, membership changes,
          meetings, resolutions and dividends, and controls (approvals, bank-account changes and payments
          held by fraud checks).
        </div>

        {error && (
          <p className="rounded-lg border border-danger/30 bg-danger/5 px-3.5 py-2.5 text-[13px] text-danger">{error}</p>
        )}

        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button icon="download" loading={busy} disabled={invalid} onClick={download}>
            Download PDF
          </Button>
        </div>
      </div>
    </Modal>
  )
}
