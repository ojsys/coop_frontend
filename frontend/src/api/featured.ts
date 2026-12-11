import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import { useAuth } from '@/auth/AuthContext'

/**
 * Featured placement on Find a cooperative: a society pays to sit at the top
 * of the directory's top list. Officers buy from the console (/featured/);
 * the platform prices, grants and cancels (/featured-packages/,
 * /featured-placements/, /featured-settings/).
 */

export type FeaturedPhase = 'pending' | 'scheduled' | 'live' | 'ended' | 'cancelled'

export interface FeaturedPlacement {
  id: number
  cooperative: number
  cooperative_name: string
  cooperative_slug: string
  package_name: string | null
  days: number
  amount: string
  currency: string
  status: 'pending' | 'paid' | 'cancelled'
  source: 'purchase' | 'complimentary'
  phase: FeaturedPhase
  starts_at: string | null
  ends_at: string | null
  paid_at: string | null
  page_views: number
  join_requests: number
  note: string
  created_by_name: string | null
  created_at: string
}

export interface FeaturedPackage {
  id: number
  name: string
  days: number
  price: string
  active: boolean
}

export interface QuotedPackage extends FeaturedPackage {
  starts_at: string
  ends_at: string
  /** All slots are taken: it starts when one frees up. */
  waits: boolean
}

export interface FeaturedOverview {
  ineligible_reason: string | null
  featured_now: boolean
  slots: number
  slots_taken: number
  top_size: number
  packages: QuotedPackage[]
  placements: FeaturedPlacement[]
}

export interface FeaturedCheckout {
  placement: number
  reference: string
  amount: string
  currency: string
  payer_email: string
  paystack_public_key: string | null
  simulated: boolean
  authorization_url: string | null
  payment_error?: string
}

// ── Console ────────────────────────────────────────────────────────────────
export function useFeaturedOverview() {
  const { activeCooperativeId } = useAuth()
  return useQuery({
    queryKey: ['featured', activeCooperativeId],
    queryFn: async () => (await api.get<FeaturedOverview>('/featured/')).data,
    enabled: activeCooperativeId != null,
  })
}

function useInvalidateFeatured() {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: ['featured'] })
    qc.invalidateQueries({ queryKey: ['featured-platform'] })
  }
}

export function usePurchaseFeatured() {
  return useMutation({
    mutationFn: async (pkg: number) =>
      (await api.post<FeaturedCheckout>('/featured/purchase/', { package: pkg })).data,
  })
}

export function useVerifyFeatured() {
  const invalidate = useInvalidateFeatured()
  return useMutation({
    mutationFn: async (reference: string) =>
      (await api.post<{ paid: boolean; placement: FeaturedPlacement }>(
        '/featured/verify/', { reference },
      )).data,
    onSuccess: invalidate,
  })
}

// ── Platform ───────────────────────────────────────────────────────────────
export interface FeaturedSettings {
  directory_top_size: number
  featured_slots: number
  live: number
  scheduled: number
  revenue_30d: string
  revenue_total: string
  currency: string
}

export function useFeaturedSettings() {
  return useQuery({
    queryKey: ['featured-platform', 'settings'],
    queryFn: async () => (await api.get<FeaturedSettings>('/featured-settings/')).data,
  })
}

export function useUpdateFeaturedSettings() {
  const invalidate = useInvalidateFeatured()
  return useMutation({
    mutationFn: async (input: Partial<Pick<FeaturedSettings, 'directory_top_size' | 'featured_slots'>>) =>
      (await api.patch<FeaturedSettings>('/featured-settings/', input)).data,
    onSuccess: invalidate,
  })
}

export function useFeaturedPackages() {
  return useQuery({
    queryKey: ['featured-platform', 'packages'],
    queryFn: async () => (await api.get<FeaturedPackage[]>('/featured-packages/')).data,
  })
}

export function useSaveFeaturedPackage() {
  const invalidate = useInvalidateFeatured()
  return useMutation({
    mutationFn: async ({ id, ...input }: Partial<FeaturedPackage>) =>
      id
        ? (await api.patch<FeaturedPackage>(`/featured-packages/${id}/`, input)).data
        : (await api.post<FeaturedPackage>('/featured-packages/', input)).data,
    onSuccess: invalidate,
  })
}

export function useDeleteFeaturedPackage() {
  const invalidate = useInvalidateFeatured()
  return useMutation({
    mutationFn: async (id: number) => api.delete(`/featured-packages/${id}/`),
    onSuccess: invalidate,
  })
}

export function useFeaturedPlacements(includePending = false) {
  return useQuery({
    queryKey: ['featured-platform', 'placements', includePending],
    queryFn: async () =>
      (await api.get<FeaturedPlacement[]>('/featured-placements/', {
        params: includePending ? { include_pending: 1 } : {},
      })).data,
  })
}

export function useGrantFeatured() {
  const invalidate = useInvalidateFeatured()
  return useMutation({
    mutationFn: async (input: { cooperative: number; days: number; note: string }) =>
      (await api.post<FeaturedPlacement>('/featured-placements/grant/', input)).data,
    onSuccess: invalidate,
  })
}

export function usePlacementAction() {
  const invalidate = useInvalidateFeatured()
  return useMutation({
    mutationFn: async ({ id, action }: { id: number; action: 'cancel' | 'recheck' }) =>
      (await api.post<FeaturedPlacement>(`/featured-placements/${id}/${action}/`, {})).data,
    onSuccess: invalidate,
  })
}

export const PHASE_LABEL: Record<FeaturedPhase, string> = {
  pending: 'Awaiting payment',
  scheduled: 'Scheduled',
  live: 'Live',
  ended: 'Ended',
  cancelled: 'Cancelled',
}
