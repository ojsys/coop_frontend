import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  useContributionTypes,
  useCooperative,
  useMembers,
  useProviderAccounts,
  useRoles,
  useSavingsProducts,
} from '@/api/hooks'
import {
  useUpdateCooperative,
  useProposeBankDetails,
  useUploadCooperativeBrandAsset,
  useCreateRole,
  useUpdateRole,
  useDeleteRole,
  useProviderAccountsCrud,
  useSavingsProductsCrud,
  useConnectSettlementAccount,
} from '@/api/mutations'
import { useAuth } from '@/auth/AuthContext'
import { useToast } from '@/ui/toast'
import { PageHeader } from '@/ui/PageHeader'
import { Card, CardHeader } from '@/ui/Card'
import { Button } from '@/ui/Button'
import { Icon } from '@/ui/Icon'
import { Badge } from '@/ui/Badge'
import { Modal } from '@/ui/Modal'
import { Field, Select } from '@/ui/Field'
import { BankSelect } from '@/ui/BankSelect'
import { BrandAssetField } from '@/ui/BrandAssetField'
import { useHasFeature } from '@/auth/planFeatures'
import { PlanFeatureNote } from '@/auth/PlanFeatureNote'
import { apiErrorMessage } from '@/lib/apiError'
import { LocationSelect, CoopTypeSelect } from '@/ui/StateLGASelect'
import { naira, longDate } from '@/lib/format'
import { RenewPanel } from '@/console/RenewSubscription'
import type { Cooperative, Role } from '@/api/types'

// Permission catalogue shown in the role editor (mirrors accounts.models.Role).
const PERMISSIONS: { slug: string; label: string; privileged?: boolean }[] = [
  { slug: 'self.view', label: 'View own records' },
  { slug: 'reports.view', label: 'View reports' },
  { slug: 'governance.vote', label: 'Vote in resolutions' },
  { slug: 'governance.approve', label: 'Approve resolutions' },
  { slug: 'governance.manage', label: 'Manage governance', privileged: true },
  { slug: 'members.manage', label: 'Manage members', privileged: true },
  { slug: 'comms.broadcast', label: 'Broadcast announcements' },
  { slug: 'ledger.post', label: 'Post to the ledger', privileged: true },
  { slug: 'ledger.reconcile', label: 'Reconcile payments', privileged: true },
]

// What a role's holders get, by the same rule as Role.is_privileged and
// Role.is_officer on the server.
const MEMBER_PERMISSIONS = new Set(['self.view', 'governance.vote'])

function consoleAccess(perms: string[]): string {
  if (perms.some((s) => PERMISSIONS.find((p) => p.slug === s)?.privileged)) {
    return 'Holders get full access to this console.'
  }
  if (perms.some((s) => !MEMBER_PERMISSIONS.has(s))) {
    return 'Holders can open this console but only look — they cannot change anything.'
  }
  return 'Holders use the member app only; they cannot open this console.'
}

export function SettingsPage() {
  const canBrand = useHasFeature('custom_branding')
  const { activeMembership, activeCooperativeId } = useAuth()
  // The console is open to any office-holder (an Auditor sits on it to look),
  // but roles and the society profile are writable only by a
  // privileged member. Showing those controls to everyone else just hands
  // them a 403.
  const canManage = activeMembership?.is_privileged ?? false
  const coop = useCooperative(activeCooperativeId ?? undefined)
  const types = useContributionTypes()
  const providers = useProviderAccounts()
  const roles = useRoles()
  const members = useMembers()
  const [profileOpen, setProfileOpen] = useState(false)
  const [roleEditing, setRoleEditing] = useState<Role | 'new' | null>(null)
  const [providerOpen, setProviderOpen] = useState(false)
  const brandUpload = useUploadCooperativeBrandAsset()
  const brandToast = useToast()
  const connectAccount = useConnectSettlementAccount()
  const toast = useToast()

  async function onBrandUpload(field: 'logo' | 'favicon', file: File) {
    if (!activeCooperativeId) return
    try {
      await brandUpload.mutateAsync({ id: activeCooperativeId, field, file })
      brandToast(field === 'logo' ? 'Logo updated' : 'Favicon updated')
    } catch (error) {
      brandToast(apiErrorMessage(error, 'Could not upload image'), 'error')
    }
  }

  /**
   * Create the society's settlement subaccount at the payment provider.
   *
   * Idempotent server-side, so a double click returns the existing account
   * rather than splitting settlement across two subaccounts. A society whose
   * bank details predate bank selection has no bank *code*, and the API answers
   * 400 naming what is missing — which is why the error is surfaced verbatim
   * rather than replaced with a generic message.
   */
  async function connectSettlement() {
    const id = coop.data?.id
    if (!id) return
    try {
      const result = await connectAccount.mutateAsync(id)
      toast(result.detail)
    } catch (error) {
      toast(
        apiErrorMessage(error, 'Could not connect the settlement account'),
        'error',
      )
    }
  }

  const roleCounts = (roles.data ?? []).map((r) => ({
    ...r,
    count: (members.data ?? []).filter((m) => m.role_name === r.name).length,
  }))
  const privilegedRoleCount = (roles.data ?? []).filter((r) => r.is_privileged).length
  const connectedProviders = (providers.data ?? []).filter(
    (p: Record<string, unknown>) => p.connected,
  ).length

  return (
    <div>
      <PageHeader
        title="Settings"
        subtitle="Society profile, contribution types, payments, roles & security"
      />
      <RenewPanel />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Society profile"
            action={
              canManage ? (
                <Button size="sm" variant="secondary" icon="edit" onClick={() => setProfileOpen(true)}>
                  Edit
                </Button>
              ) : undefined
            }
          />
          <div className="flex items-center gap-3">
            {coop.data?.logo ? (
              <img
                src={coop.data.logo}
                alt=""
                className="size-12 rounded-lg border border-line bg-paper object-contain"
              />
            ) : (
              <span className="flex size-12 items-center justify-center rounded-lg text-green"
                style={{ background: (coop.data?.brand_color ?? '#0b4f3a') + '18' }}>
                <Icon name="storefront" size={24} />
              </span>
            )}
            <div>
              <div className="font-display text-[15px] font-semibold text-ink">
                {coop.data?.name ?? activeMembership?.cooperative_name}
              </div>
              <div className="text-[13px] text-muted">
                {coop.data ? `${activeMembership?.plan?.name ? `${activeMembership.plan.name} plan` : 'No plan yet'} · ${coop.data.base_currency}` : '—'}
                {coop.data?.state ? ` · ${coop.data.state}` : ''}
              </div>
            </div>
          </div>
        </Card>

        <SubscriptionCard />

        <PublicPageCard coop={coop.data} canManage={canManage} />

        <Card>
          <CardHeader
            title="Branding"
            subtitle="Shown in the member app and on statements"
          />
          {!canBrand ? (
            <PlanFeatureNote feature="custom_branding" />
          ) : coop.data ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <BrandAssetField
                label="Logo"
                hint="Appears in the member app and atop PDF statements."
                url={coop.data.logo}
                field="logo"
                pending={brandUpload.isPending}
                onUpload={onBrandUpload}
              />
              <BrandAssetField
                label="Favicon"
                hint="Square mark for the browser tab and PWA icon."
                url={coop.data.favicon}
                field="favicon"
                pending={brandUpload.isPending}
                onUpload={onBrandUpload}
                round
              />
            </div>
          ) : (
            <p className="py-2 text-sm text-muted">Loading…</p>
          )}
        </Card>

        <Card>
          <CardHeader title="Contribution types" subtitle={`${types.data?.length ?? 0} configured`} />
          <div className="space-y-2">
            {(types.data ?? []).map((t) => (
              <div key={t.id} className="flex items-center justify-between text-sm">
                <span className="text-ink-soft">{t.name}</span>
                <span className="font-mono text-muted tnum">
                  {t.expected_amount ? naira(t.expected_amount) : 'Variable'}
                </span>
              </div>
            ))}
          </div>
        </Card>

        <SavingsProductsCard />

        <Card>
          <CardHeader
            title="Payment providers"
            subtitle="Collections settle to the society's own account. Lending draws on the disbursement wallet below."
            action={
              canManage ? (
                <div className="flex gap-2">
                  {/* The proper path: creates the subaccount at the provider
                      from the society's vetted bank details. "Add" below
                      stores a hand-typed code, which cannot be verified. */}
                  <Button
                    size="sm"
                    icon="link"
                    loading={connectAccount.isPending}
                    onClick={connectSettlement}
                  >
                    Connect
                  </Button>
                  <Button size="sm" variant="secondary" icon="add" onClick={() => setProviderOpen(true)}>Add</Button>
                </div>
              ) : undefined
            }
          />
          <div className="space-y-2.5">
            {(providers.data ?? []).map((p: Record<string, unknown>) => (
              <div key={String(p.id)} className="flex items-center justify-between rounded-lg border border-line bg-paper px-3.5 py-2.5">
                <div className="flex items-center gap-2.5">
                  <Icon name="credit_card" size={20} className="text-muted-2" />
                  <div>
                    <div className="text-sm font-medium capitalize text-ink">{String(p.provider)}</div>
                    <div className="font-mono text-xs text-muted-2">
                      {String(p.subaccount_code)} · {String(p.bank_name)}
                    </div>
                  </div>
                </div>
                <Badge tone={p.connected ? 'green' : 'neutral'} dot>
                  {p.connected ? 'Connected' : 'Not connected'}
                </Badge>
              </div>
            ))}
            {(providers.data ?? []).length === 0 && (
              <p className="py-2 text-sm text-muted">No PSP subaccounts connected.</p>
            )}
          </div>
        </Card>

        {/* The wallet moved to its own page: it is an everyday lending
            operation, not a setting, and officers could not find it here. */}
        <Card>
          <CardHeader
            title="Disbursement wallet"
            subtitle="The float this society lends from, with top-ups and history."
            action={
              <Link to="/console/wallet">
                <Button size="sm" variant="secondary" icon="arrow_forward">
                  Open wallet
                </Button>
              </Link>
            }
          />
        </Card>

        <Card>
          <CardHeader
            title="Roles & permissions"
            subtitle="scoped to this society"
            action={
              canManage ? (
                <Button size="sm" variant="secondary" icon="add" onClick={() => setRoleEditing('new')}>
                  Add role
                </Button>
              ) : undefined
            }
          />
          <div className="space-y-1">
            {roleCounts.map((r) => (
              <div key={r.id} className="flex items-center justify-between rounded-md px-2 py-1.5 text-sm hover:bg-sand/60">
                <span className="flex items-center gap-2 text-ink-soft">
                  {r.name}
                  {r.is_privileged && <Badge tone="gold">2FA</Badge>}
                </span>
                <span className="flex items-center gap-2">
                  <span className="font-mono text-xs text-muted-2">{r.count}</span>
                  {canManage && (
                    <button onClick={() => setRoleEditing(r)} className="rounded p-1 text-muted-2 hover:text-ink" title="Edit role">
                      <Icon name="edit" size={16} />
                    </button>
                  )}
                </span>
              </div>
            ))}
          </div>
        </Card>

        <CollectionAccountCard coop={coop.data} canManage={canManage} />

        <Card className="lg:col-span-2">
          <CardHeader title="Security & compliance" />
          {/* These were three fixed labels — "Enforced", "Configured",
              "Verified" — asserted to every cooperative regardless of its
              actual state, including "Verified" with no payment provider
              connected at all. Only facts this page can actually see are
              shown; the NDPA claim had no signal behind it and is gone. */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Compliance
              icon="verified_user"
              title="Privileged roles (2FA required)"
              status={`${privilegedRoleCount} of ${(roles.data ?? []).length} roles`}
              ok={privilegedRoleCount > 0}
            />
            <Compliance
              icon="shield"
              title="Payment provider"
              status={connectedProviders > 0 ? `${connectedProviders} connected` : 'Not connected'}
              ok={connectedProviders > 0}
            />
          </div>
        </Card>
      </div>

      {coop.data && (
        <ProfileModal open={profileOpen} onClose={() => setProfileOpen(false)} coop={coop.data} />
      )}
      <RoleModal role={roleEditing} onClose={() => setRoleEditing(null)} />
      {providerOpen && <ProviderModal onClose={() => setProviderOpen(false)} />}
    </div>
  )
}

function ProfileModal({ open, onClose, coop }: { open: boolean; onClose: () => void; coop: Cooperative }) {
  const canBrand = useHasFeature('custom_branding')
  const update = useUpdateCooperative()
  const toast = useToast()
  const [form, setForm] = useState({
    name: coop.name,
    coop_type: coop.coop_type ?? '',
    country: coop.country ?? '',
    state: coop.state ?? '',
    lga: coop.lga ?? '',
    base_currency: coop.base_currency,
    brand_color: coop.brand_color,
    contact_email: coop.contact_email ?? '',
    contact_phone: coop.contact_phone ?? '',
    contact_address: coop.contact_address ?? '',
    statement_footer: coop.statement_footer ?? '',
  })

  function set(k: keyof typeof form, v: string) {
    setForm((f) => ({ ...f, [k]: v }))
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    try {
      await update.mutateAsync({
        id: coop.id,
        name: form.name,
        coop_type: form.coop_type,
        country: form.country,
        state: form.state,
        lga: form.lga,
        base_currency: form.base_currency,
        brand_color: form.brand_color,
        contact_email: form.contact_email,
        contact_phone: form.contact_phone,
        contact_address: form.contact_address,
        statement_footer: form.statement_footer,
      })
      toast('Society profile updated')
      onClose()
    } catch (err) {
      toast(apiErrorMessage(err, 'Could not update profile'), 'error')
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Edit society profile" subtitle="Visible to members and on statements">
      <form onSubmit={submit} className="space-y-3.5">
        <Field label="Society name">
          <input required value={form.name} onChange={(e) => set('name', e.target.value)} className="input" />
        </Field>
        <CoopTypeSelect value={form.coop_type} onChange={(v) => set('coop_type', v)} />
        <LocationSelect
          country={form.country}
          state={form.state}
          lga={form.lga}
          onCountry={(v) => set('country', v)}
          onState={(v) => set('state', v)}
          onLga={(v) => set('lga', v)}
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Currency">
            <input value={form.base_currency} onChange={(e) => set('base_currency', e.target.value)} className="input" maxLength={3} />
          </Field>
          <Field label="Brand colour" hint={canBrand ? undefined : 'Not in your plan'}>
            <input type="color" disabled={!canBrand} value={form.brand_color} onChange={(e) => set('brand_color', e.target.value)} className="input h-[38px] p-1 disabled:opacity-50" />
          </Field>
        </div>
        <div className="rounded-xl border border-line bg-sand/50 p-3">
          <div className="mb-2 text-[13px] font-semibold text-ink">Contact details</div>
          <p className="mb-3 text-xs text-muted-2">Shown to members and printed at the foot of statements.</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Email">
              <input type="email" value={form.contact_email} onChange={(e) => set('contact_email', e.target.value)} className="input" placeholder="hello@society.coop" />
            </Field>
            <Field label="Phone">
              <input value={form.contact_phone} onChange={(e) => set('contact_phone', e.target.value)} className="input" placeholder="0803 000 0000" />
            </Field>
          </div>
          <Field label="Address">
            <input value={form.contact_address} onChange={(e) => set('contact_address', e.target.value)} className="input" placeholder="12 Awolowo Road, Ikoyi, Lagos" />
          </Field>
          <Field label="Statement footer" hint="Replaces the default line at the foot of generated statements.">
            <input value={form.statement_footer} onChange={(e) => set('statement_footer', e.target.value)} className="input" placeholder="Ìmọ̀lè MCS — RC 12345" />
          </Field>
        </div>

        {/* The collection account is not edited here. It is the one field where
            one officer could redirect every future payment, so it needs a
            second officer's approval — see the Collection account card. Leaving
            the inputs here would post values the server now discards, which
            looks like saving and is not. */}
        <div className="rounded-xl border border-line bg-sand/50 px-3.5 py-3 text-[13px] text-ink-soft">
          <Icon name="lock" size={15} className="mr-1.5 inline text-muted-2" />
          Bank details are changed under <strong className="font-medium">Collection
          account</strong>, where another officer approves them.
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" size="sm" loading={update.isPending}>
            Save profile
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function RoleModal({ role, onClose }: { role: Role | 'new' | null; onClose: () => void }) {
  if (role === null) return null
  return <RoleForm key={role === 'new' ? 'new' : role.id} role={role} onClose={onClose} />
}

function slugify(name: string) {
  return name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
}

function RoleForm({ role, onClose }: { role: Role | 'new'; onClose: () => void }) {
  const isNew = role === 'new'
  const create = useCreateRole()
  const update = useUpdateRole()
  const del = useDeleteRole()
  const toast = useToast()
  const [name, setName] = useState(isNew ? '' : role.name)
  const [perms, setPerms] = useState<string[]>(isNew ? ['self.view'] : role.permissions)
  // Unticking a privileged permission can demote every holder at once; the
  // server refuses that and says what to do instead. Keep the explanation on
  // screen next to the tickbox that caused it.
  const [error, setError] = useState<string | null>(null)

  function toggle(slug: string) {
    setPerms((p) => (p.includes(slug) ? p.filter((x) => x !== slug) : [...p, slug]))
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    try {
      if (isNew) {
        await create.mutateAsync({ name, slug: slugify(name), permissions: perms })
        toast('Role created')
      } else {
        await update.mutateAsync({ id: role.id, name, permissions: perms })
        toast('Role updated')
      }
      onClose()
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not save role'))
    }
  }

  async function remove() {
    if (isNew) return
    setError(null)
    try {
      await del.mutateAsync(role.id)
      toast('Role deleted')
      onClose()
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not delete role'))
    }
  }

  return (
    <Modal open onClose={onClose} title={isNew ? 'Add role' : `Edit ${role.name}`} subtitle="A named bundle of permissions">
      <form onSubmit={submit} className="space-y-3.5">
        <Field label="Role name">
          <input required value={name} onChange={(e) => setName(e.target.value)} className="input" placeholder="Auditor" />
        </Field>
        <div>
          <span className="mb-1.5 block text-[13px] font-medium text-ink-soft">Permissions</span>
          <p className="mb-2 text-xs text-muted-2">
            Any <Badge tone="gold">2FA</Badge> permission gives full console access, as the Chairperson,
            Secretary and Treasurer have — tick one for every exco role you add.
          </p>
          <div className="space-y-1.5">
            {PERMISSIONS.map((p) => (
              <label key={p.slug} className="flex items-center gap-2.5 rounded-md border border-line px-3 py-2 text-[13px]">
                <input type="checkbox" checked={perms.includes(p.slug)} onChange={() => toggle(p.slug)} className="accent-green" />
                <span className="flex-1 text-ink-soft">{p.label}</span>
                {p.privileged && <Badge tone="gold">2FA</Badge>}
              </label>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted">
            <Icon name="info" size={14} className="mr-1 align-[-2px]" />
            {consoleAccess(perms)}
          </p>
        </div>
        {error && (
          <p className="rounded-lg border border-danger/30 bg-danger/5 px-3.5 py-2.5 text-[13px] text-danger">
            {error}
          </p>
        )}

        <div className="flex items-center justify-between pt-2">
          {!isNew ? (
            <Button type="button" variant="danger" size="sm" icon="delete" onClick={remove} loading={del.isPending}>
              Delete
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={create.isPending || update.isPending}>
              {isNew ? 'Create role' : 'Save changes'}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  )
}

function SavingsProductsCard() {
  // Existing products stay listed on every plan — members' goals hang off
  // them — but adding or removing them follows the plan.
  const canManage = useHasFeature('savings_plans')
  const { data: products = [] } = useSavingsProducts()
  const { data: types = [] } = useContributionTypes()
  const { create, remove } = useSavingsProductsCrud()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ name: '', description: '', interest_rate: '0', contribution_type: '' })

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    try {
      await create.mutateAsync({ name: form.name, description: form.description, interest_rate: form.interest_rate, contribution_type: form.contribution_type ? Number(form.contribution_type) : null, active: true })
      toast('Savings product added'); setOpen(false); setForm({ name: '', description: '', interest_rate: '0', contribution_type: '' })
    } catch (err) { toast(apiErrorMessage(err, 'Could not add product'), 'error') }
  }

  return (
    <Card>
      <CardHeader title="Savings products" subtitle="Named savings plans (Ajo, target savings…)" action={canManage ? <Button size="sm" variant="secondary" icon="add" onClick={() => setOpen(true)}>Add</Button> : undefined} />
      {!canManage && <PlanFeatureNote feature="savings_plans" className="mb-3" />}
      <div className="space-y-2">
        {products.length === 0 && <p className="text-[13px] text-muted">No savings products yet.</p>}
        {products.map((p) => (
          <div key={p.id} className="flex items-center justify-between text-sm">
            <span className="text-ink-soft">{p.name} <span className="text-muted-2">· {p.goal_count} goals</span></span>
            <span className="flex items-center gap-2">
              <span className="font-mono text-xs text-muted-2">{p.interest_rate}%</span>
              {canManage && <button onClick={() => remove.mutate(p.id)} className="text-muted-2 hover:text-danger"><Icon name="delete" size={16} /></button>}
            </span>
          </div>
        ))}
      </div>
      {open && (
        <Modal open onClose={() => setOpen(false)} title="New savings product">
          <form onSubmit={submit} className="space-y-3.5">
            <Field label="Name"><input required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} className="input" placeholder="Target Savings (Ajo)" /></Field>
            <Field label="Description"><input value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} className="input" /></Field>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Interest rate (%)"><input type="number" min="0" step="0.1" value={form.interest_rate} onChange={(e) => setForm((f) => ({ ...f, interest_rate: e.target.value }))} className="input" /></Field>
              <Field label="Counts contributions of" hint="Optional">
                <Select value={form.contribution_type} onChange={(e) => setForm((f) => ({ ...f, contribution_type: e.target.value }))} options={[{ value: '', label: 'Total savings' }, ...types.map((t) => ({ value: String(t.id), label: t.name }))]} />
              </Field>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" size="sm" loading={create.isPending}>Add product</Button>
            </div>
          </form>
        </Modal>
      )}
    </Card>
  )
}

function ProviderModal({ onClose }: { onClose: () => void }) {
  const { create } = useProviderAccountsCrud()
  const toast = useToast()
  const [form, setForm] = useState({ provider: 'paystack', subaccount_code: '', bank_name: '' })
  function set(k: keyof typeof form, v: string) { setForm((f) => ({ ...f, [k]: v })) }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    try {
      await create.mutateAsync({ ...form, connected: true })
      toast('Payment provider added')
      onClose()
    } catch (err) { toast(apiErrorMessage(err, 'Could not add provider'), 'error') }
  }

  return (
    <Modal open onClose={onClose} title="Add payment provider" subtitle="Collections settle to the society's own subaccount">
      <form onSubmit={submit} className="space-y-3.5">
        <Field label="Provider">
          <Select value={form.provider} onChange={(e) => set('provider', e.target.value)} options={[
            { value: 'paystack', label: 'Paystack' }, { value: 'flutterwave', label: 'Flutterwave' },
          ]} />
        </Field>
        <Field label="Subaccount code" hint="From the PSP dashboard">
          <input required value={form.subaccount_code} onChange={(e) => set('subaccount_code', e.target.value)} className="input font-mono" placeholder="ACCT_xxxxxx" />
        </Field>
        <Field label="Bank name">
          <input value={form.bank_name} onChange={(e) => set('bank_name', e.target.value)} className="input" placeholder="GTBank" />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>Cancel</Button>
          <Button type="submit" size="sm" loading={create.isPending}>Add provider</Button>
        </div>
      </form>
    </Modal>
  )
}

/** `ok` false renders neutrally — a green "Verified" badge for something that
 *  is not set up reads as a guarantee the platform has not earned. */
function Compliance({
  icon,
  title,
  status,
  ok = true,
}: {
  icon: string
  title: string
  status: string
  ok?: boolean
}) {
  return (
    <div
      className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-3 ${
        ok ? 'border-green-100 bg-green-50' : 'border-line bg-paper'
      }`}
    >
      <Icon name={icon} size={20} className={`mt-0.5 ${ok ? 'text-green' : 'text-muted-2'}`} />
      <div>
        <div className="text-[13px] font-medium text-ink">{title}</div>
        <div className={`mt-0.5 text-xs font-semibold ${ok ? 'text-green' : 'text-muted'}`}>
          {status}
        </div>
      </div>
    </div>
  )
}

/**
 * The cooperative's collection account — proposed here, approved elsewhere.
 *
 * Deliberately not part of the profile form. A bank account is the one field
 * where a single mistaken or compromised officer could redirect every future
 * payment, so the server refuses it on the profile endpoint: a change proposed
 * here takes effect only once a *different* privileged officer approves it
 * under Approvals.
 */

function CollectionAccountCard({
  coop,
  canManage,
}: {
  coop?: Cooperative
  canManage: boolean
}) {
  const propose = useProposeBankDetails()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({
    bank_name: '',
    bank_code: '',
    bank_account_name: '',
    bank_account_no: '',
    note: '',
  })

  function set(k: keyof typeof form, v: string) {
    setForm((f) => ({ ...f, [k]: v }))
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!coop) return
    try {
      const result = await propose.mutateAsync({ id: coop.id, ...form })
      toast(result.detail)
      setOpen(false)
      setForm({ bank_name: '', bank_code: '', bank_account_name: '', bank_account_no: '', note: '' })
    } catch (err) {
      toast(apiErrorMessage(err, 'Could not send it for approval'), 'error')
    }
  }

  const unset = !coop?.bank_account_no

  return (
    <Card>
      <CardHeader
        title="Collection account"
        subtitle="Where members' direct transfers are paid in"
        action={
          canManage ? (
            <Button size="sm" variant="secondary" icon="edit" onClick={() => setOpen(true)}>
              Propose change
            </Button>
          ) : undefined
        }
      />

      {unset ? (
        <p className="py-2 text-[13px] text-muted">
          No account set. Members have nowhere to transfer to until one is added
          and approved.
        </p>
      ) : (
        <div className="space-y-2 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-muted">Bank</span>
            <span className="text-ink">{coop?.bank_name || '—'}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted">Account number</span>
            <span className="font-mono text-ink">{coop?.bank_account_no}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted">Account name</span>
            <span className="truncate text-ink">{coop?.bank_account_name || '—'}</span>
          </div>
        </div>
      )}

      <p className="mt-3 flex items-start gap-1.5 rounded-lg bg-sand px-3 py-2 text-xs text-muted">
        <Icon name="verified_user" size={14} className="mt-0.5 shrink-0" />
        Changes need a second officer's approval before they take effect — whoever
        proposes one cannot approve it.
      </p>

      {open && (
        <Modal
          open
          onClose={() => setOpen(false)}
          title="Propose a new collection account"
          subtitle="Another officer must approve it before anything changes"
        >
          <form onSubmit={submit} className="space-y-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <BankSelect
                label="Bank name"
                required
                name={form.bank_name}
                code={form.bank_code}
                onChange={(next) => setForm((f) => ({ ...f, ...next }))}
              />
              <Field label="Account number">
                <input required inputMode="numeric" value={form.bank_account_no} onChange={(e) => set('bank_account_no', e.target.value)} className="input font-mono" placeholder="0123456789" />
              </Field>
            </div>
            <Field label="Account name">
              <input required value={form.bank_account_name} onChange={(e) => set('bank_account_name', e.target.value)} className="input" placeholder={coop?.name} />
            </Field>
            <Field label="Note for the approver" hint="Optional — why it is changing.">
              <input value={form.note} onChange={(e) => set('note', e.target.value)} className="input" />
            </Field>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" loading={propose.isPending}>
                Send for approval
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </Card>
  )
}

/**
 * The society's subscription, as billing sees it. Replaces the size label and
 * the "member cap" the society used to set for itself, neither of which billing
 * used: the plan follows the member band, counting every active person on the
 * register — members and non-members.
 */
function SubscriptionCard() {
  const { activeMembership } = useAuth()
  const plan = activeMembership?.plan
  if (!plan) return null
  const per = plan.billing_cycle === 'annual' ? 'year' : 'month'
  const top = plan.max_members ?? 0
  const used = plan.members_counted ?? 0

  return (
    <Card>
      <CardHeader title="Subscription" subtitle="Your plan follows the number of active people on your register" />
      {plan.name ? (
        <div className="space-y-2 text-sm">
          <Row label="Plan" value={`${plan.name}${plan.band_label ? ` · ${plan.band_label}` : ''}`} />
          {plan.cycle_amount && <Row label="Price" value={`${naira(plan.cycle_amount)} per ${per}`} />}
          <Row
            label="People on your register"
            value={top > 0 ? `${used.toLocaleString()} of ${top.toLocaleString()}` : used.toLocaleString()}
            tone={top > 0 && used > top ? 'text-danger' : undefined}
          />
          {plan.renews_on && <Row label={plan.status === 'trial' ? 'Free trial ends' : 'Renews'} value={longDate(plan.renews_on)} />}
          {plan.grace_until && <Row label="Every feature included until" value={longDate(plan.grace_until)} />}
          <p className="pt-1 text-xs text-muted-2">
            Counts members and non-members alike.{' '}
            <a href="/#pricing" className="text-green hover:underline">See plans and prices</a>
          </p>
        </div>
      ) : (
        <p className="text-sm text-muted">Not on a plan yet — the platform team assigns one when your society goes live.</p>
      )}
    </Card>
  )
}

function Row({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-muted">{label}</span>
      <span className={`font-medium ${tone ?? 'text-ink'}`}>{value}</span>
    </div>
  )
}

// ── Public page ─────────────────────────────────────────────────────────────
/**
 * The society's public page, /c/<slug>: what a would-be member reads before
 * asking to join. Everything written here is public.
 */
function PublicPageCard({ coop, canManage }: { coop?: Cooperative; canManage: boolean }) {
  const toast = useToast()
  const [editing, setEditing] = useState(false)
  if (!coop) {
    return (
      <Card>
        <CardHeader title="Public page" />
        <p className="py-2 text-sm text-muted">Loading…</p>
      </Card>
    )
  }
  const url = `${window.location.origin}/c/${coop.slug}`
  const hiddenBecause =
    coop.status !== 'active'
      ? 'The society is not live, so the page is hidden.'
      : coop.publicly_listed === false
        ? 'The platform has unlisted this society, so the page is hidden.'
        : coop.public_page_enabled === false
          ? 'Switched off. Turn it on under Edit.'
          : null
  const missing = [
    !coop.about?.trim() && 'an about section',
    !coop.eligibility?.trim() && 'who can join',
    !coop.tagline?.trim() && 'a one-line tagline',
  ].filter(Boolean) as string[]

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      toast('Link copied')
    } catch {
      toast('Could not copy — select the link instead', 'error')
    }
  }

  return (
    <Card>
      <CardHeader
        title="Public page"
        subtitle="What people see before they ask to join"
        action={
          canManage ? (
            <Button size="sm" variant="secondary" icon="edit" onClick={() => setEditing(true)}>
              Edit
            </Button>
          ) : undefined
        }
      />
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Badge tone={hiddenBecause ? 'neutral' : 'green'} dot>
            {hiddenBecause ? 'Hidden' : 'Live'}
          </Badge>
          {hiddenBecause && <span className="text-[13px] text-muted">{hiddenBecause}</span>}
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-line bg-paper px-3 py-2">
          <Icon name="public" size={17} className="shrink-0 text-muted-2" />
          <span className="min-w-0 flex-1 truncate font-mono text-[12px] text-ink-soft">{url}</span>
          <button type="button" onClick={copy} className="rounded p-1 text-muted-2 hover:text-ink" title="Copy link">
            <Icon name="content_copy" size={16} />
          </button>
          {!hiddenBecause && (
            <a href={url} target="_blank" rel="noopener noreferrer" className="rounded p-1 text-muted-2 hover:text-ink" title="Open the page">
              <Icon name="open_in_new" size={16} />
            </a>
          )}
        </div>
        {missing.length > 0 ? (
          <p className="text-[13px] text-ink-soft">
            <Icon name="tips_and_updates" size={15} className="mr-1 inline text-gold" />
            Add {missing.join(', ').replace(/, ([^,]*)$/, ' and $1')} so people know whether to join.
          </p>
        ) : (
          <p className="text-[13px] text-muted">Share the link on WhatsApp, flyers or your noticeboard.</p>
        )}
        <Link to="/console/featured" className="inline-flex items-center gap-1 text-[13px] font-medium text-green hover:underline">
          <Icon name="star" size={15} />
          Get featured at the top of Find a cooperative
        </Link>
      </div>
      {editing && <PublicPageModal coop={coop} onClose={() => setEditing(false)} />}
    </Card>
  )
}

function PublicPageModal({ coop, onClose }: { coop: Cooperative; onClose: () => void }) {
  const update = useUpdateCooperative()
  const toast = useToast()
  const [form, setForm] = useState({
    public_page_enabled: coop.public_page_enabled ?? true,
    tagline: coop.tagline ?? '',
    about: coop.about ?? '',
    eligibility: coop.eligibility ?? '',
    member_benefits: coop.member_benefits ?? '',
    founded_year: coop.founded_year ? String(coop.founded_year) : '',
    website: coop.website ?? '',
    registration_no: coop.registration_no ?? '',
    public_show_member_count: coop.public_show_member_count ?? false,
    public_show_products: coop.public_show_products ?? true,
    public_directory: coop.public_directory ?? true,
  })
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [k]: v }))

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    let website = form.website.trim()
    if (website && !/^https?:\/\//i.test(website)) website = `https://${website}`
    try {
      await update.mutateAsync({
        id: coop.id,
        ...form,
        website,
        founded_year: form.founded_year.trim() ? Number(form.founded_year) : null,
      })
      toast('Public page saved')
      onClose()
    } catch (err) {
      toast(apiErrorMessage(err, 'Could not save the public page'), 'error')
    }
  }

  return (
    <Modal open onClose={onClose} title="Edit public page" subtitle="Everything here can be read by anyone with the link" width={680}>
      <form onSubmit={submit} className="space-y-3.5">
        <div className="max-h-[64vh] space-y-3.5 overflow-y-auto pr-1">
          <label className="flex items-start gap-2.5 rounded-lg border border-line bg-sand/50 px-3.5 py-3 text-[13px] text-ink-soft">
            <input
              type="checkbox"
              checked={form.public_page_enabled}
              onChange={(e) => set('public_page_enabled', e.target.checked)}
              className="mt-0.5 accent-green"
            />
            <span>
              <span className="font-medium text-ink">Show our public page</span>
              <span className="block text-muted">Off hides it; your invite link and member app keep working.</span>
            </span>
          </label>
          <Field label="Tagline" hint="One line under your name.">
            <input value={form.tagline} maxLength={160} onChange={(e) => set('tagline', e.target.value)} className="input"
              placeholder="Savings and low-interest loans for market traders in Ibadan" />
          </Field>
          <Field label="About the society" hint="Who you are, what you do, how long you have been doing it. A blank line starts a new paragraph.">
            <textarea rows={5} maxLength={3000} value={form.about} onChange={(e) => set('about', e.target.value)} className="input" />
          </Field>
          <Field label="Who can join" hint="Who is eligible and what it takes — entrance fee, share capital, minimum monthly savings, documents.">
            <textarea rows={4} maxLength={3000} value={form.eligibility} onChange={(e) => set('eligibility', e.target.value)} className="input" />
          </Field>
          <Field label="What members get" hint="Optional.">
            <textarea rows={3} maxLength={3000} value={form.member_benefits} onChange={(e) => set('member_benefits', e.target.value)} className="input" />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Year founded">
              <input inputMode="numeric" value={form.founded_year} maxLength={4}
                onChange={(e) => set('founded_year', e.target.value.replace(/\D/g, ''))} className="input" placeholder="2012" />
            </Field>
            <Field label="Registration no.">
              <input value={form.registration_no} onChange={(e) => set('registration_no', e.target.value)} className="input" />
            </Field>
            <Field label="Website">
              <input value={form.website} onChange={(e) => set('website', e.target.value)} className="input" placeholder="society.coop" />
            </Field>
          </div>
          <div className="space-y-2 rounded-lg border border-line px-3.5 py-3">
            <label className="flex items-start gap-2.5 text-[13px] text-ink-soft">
              <input type="checkbox" checked={form.public_show_member_count}
                onChange={(e) => set('public_show_member_count', e.target.checked)} className="mt-0.5 accent-green" />
              <span>Show how many members we have</span>
            </label>
            <label className="flex items-start gap-2.5 text-[13px] text-ink-soft">
              <input type="checkbox" checked={form.public_show_products}
                onChange={(e) => set('public_show_products', e.target.checked)} className="mt-0.5 accent-green" />
              <span>List our savings and loan products (names, loan rates and terms)</span>
            </label>
            <label className="flex items-start gap-2.5 text-[13px] text-ink-soft">
              <input type="checkbox" checked={form.public_directory}
                onChange={(e) => set('public_directory', e.target.checked)} className="mt-0.5 accent-green" />
              <span>
                List us in <a href="/cooperatives" target="_blank" rel="noreferrer" className="text-green hover:underline">Find a cooperative</a>
                <span className="block text-muted">Ranked by how many members pay in. Societies appear once they have 3 active members.</span>
              </span>
            </label>
          </div>
          <p className="text-[12px] text-muted-2">
            Your logo, colour, location and contact details come from the society profile and branding above.
          </p>
        </div>
        <div className="flex justify-end gap-2 border-t border-line pt-3">
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>Cancel</Button>
          <Button type="submit" size="sm" loading={update.isPending}>Save page</Button>
        </div>
      </form>
    </Modal>
  )
}
