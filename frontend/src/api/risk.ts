import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import { useAuth } from '@/auth/AuthContext'

/**
 * Fraud checks.
 *
 * Platform side: what the rules flagged, and the queue of payments held until
 * a platform admin releases or blocks them.
 * Member side: large loans and withdrawals this member was picked at random to
 * look over, with a way to say one looks wrong.
 */

export type RiskSeverity = 'low' | 'medium' | 'high'
export type RiskStatus = 'open' | 'held' | 'released' | 'blocked' | 'dismissed'

export interface RiskFinding {
  rule: string
  severity: RiskSeverity
  message: string
}

export interface RiskAlert {
  id: number
  cooperative_id: number
  cooperative_name: string
  subject_kind: string
  subject_display: string
  subject_id: number
  amount: string
  summary: string
  severity: RiskSeverity
  findings: RiskFinding[]
  source: 'rules' | 'witness'
  status: RiskStatus
  actor_name: string | null
  reviewed_by_name: string | null
  reviewed_at: string | null
  review_note: string
  objections: { note: string; at: string }[]
  created_at: string
}

type Paged<T> = T[] | { results: T[] }
const rows = <T,>(data: Paged<T>) => (Array.isArray(data) ? data : data.results)

export function useRiskAlerts(status: string) {
  return useQuery({
    queryKey: ['platform-risk-alerts', status],
    queryFn: async () => {
      const { data } = await api.get<Paged<RiskAlert>>('/platform-risk-alerts/', {
        params: { status: status || undefined, page_size: 200 },
      })
      return rows(data)
    },
  })
}

export function useRiskSummary() {
  return useQuery({
    queryKey: ['platform-risk-alerts', 'summary'],
    queryFn: async () => {
      const { data } = await api.get<{ held: number; open: number }>(
        '/platform-risk-alerts/summary/',
      )
      return data
    },
  })
}

export function useDecideRiskAlert() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      id,
      decision,
      note,
    }: {
      id: number
      decision: 'release' | 'block' | 'dismiss'
      note?: string
    }) => {
      const { data } = await api.post<RiskAlert>(
        `/platform-risk-alerts/${id}/${decision}/`,
        { note: note ?? '' },
      )
      return data
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['platform-risk-alerts'] }),
  })
}

// ── Member witnesses ────────────────────────────────────────────────────────
export interface WitnessCheck {
  id: number
  subject_kind: 'loan' | 'withdrawal'
  subject_display: string
  amount: string
  purpose: string
  beneficiary_label: string
  requested_by_name: string
  window_ends_at: string
  window_open: boolean
  objected_at: string | null
  objection_note: string
  created_at: string
}

export function useWitnessChecks() {
  const { activeCooperativeId } = useAuth()
  return useQuery({
    queryKey: ['me-witness-checks', activeCooperativeId ?? 'none'],
    queryFn: async () => {
      const { data } = await api.get<Paged<WitnessCheck>>('/me/witness-checks/')
      return rows(data)
    },
  })
}

export function useObjectToPayment() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, note }: { id: number; note: string }) => {
      const { data } = await api.post<WitnessCheck>(
        `/me/witness-checks/${id}/object/`,
        { note },
      )
      return data
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['me-witness-checks'] }),
  })
}
