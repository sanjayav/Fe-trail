import { Fragment } from 'react'
import type { Route } from 'next'
import Link from 'next/link'
import { Check, Lock, ShieldCheck, ShieldOff, UserPlus } from 'lucide-react'

import { currentUser } from '@/lib/auth'
import {
  PERMISSION_GROUPS,
  PERMISSION_LABELS,
  ROLE_PROFILES,
  TENANT_ROLES,
  canManage,
  hasPermission,
  type Permission,
  type PermissionGroup,
  type TenantRole,
} from '@/lib/rbac'

import { InviteMemberDialog } from './InviteMemberDialog'
import { TeamRowMenu } from './TeamRowMenu'
import { listPendingInvites } from './invite-store'

export const revalidate = 30

type MemberStatus = 'active' | 'pending' | 'suspended'

interface Member {
  id: string
  name: string | null
  email: string
  role: TenantRole
  unit: string
  status: MemberStatus
  invitedAt: string
  joinedAt: string | null
  lastActiveAt: string | null
  mfaEnabled: boolean
  invitedBy: string
}

// HZL directory · plausible Vedanta names + corporate / operational emails.
const MEMBERS: Member[] = [
  { id: 'u-hzl-admin', name: 'Aashima V Khanna', email: 'sustainability.lead@vedanta.co.in', role: 'tenant_admin', unit: 'Sustainability & Compliance · Yashad Bhawan', status: 'active', invitedAt: '2025-12-01', joinedAt: '2025-12-02', lastActiveAt: '2026-05-08T09:32:00Z', mfaEnabled: true, invitedBy: 'platform' },
  { id: 'u-hzl-it', name: 'Rajesh Sharma', email: 'it.ops@vedanta.co.in', role: 'it_administrator', unit: 'Group IT · Udaipur HQ', status: 'active', invitedAt: '2026-01-10', joinedAt: '2026-01-10', lastActiveAt: '2026-05-07T17:11:00Z', mfaEnabled: true, invitedBy: 'sustainability.lead@vedanta.co.in' },
  { id: 'u-hzl-ops-cha', name: 'Vikram Singh', email: 'chanderiya.ops@hzlindia.com', role: 'dpp_operator', unit: 'Chanderiya Lead-Zinc Smelter', status: 'active', invitedAt: '2026-01-15', joinedAt: '2026-01-15', lastActiveAt: '2026-05-08T07:45:00Z', mfaEnabled: true, invitedBy: 'it.ops@vedanta.co.in' },
  { id: 'u-hzl-ops-dar', name: 'Priya Iyer', email: 'dariba.ops@hzlindia.com', role: 'dpp_operator', unit: 'Dariba Smelting Complex', status: 'active', invitedAt: '2026-02-01', joinedAt: '2026-02-02', lastActiveAt: '2026-05-07T22:18:00Z', mfaEnabled: false, invitedBy: 'it.ops@vedanta.co.in' },
  { id: 'u-hzl-ops-pmp', name: 'Ananya Reddy', email: 'pantnagar.ops@hzlindia.com', role: 'dpp_operator', unit: 'Pantnagar Silver Refinery', status: 'active', invitedAt: '2026-02-15', joinedAt: '2026-02-16', lastActiveAt: '2026-05-06T13:09:00Z', mfaEnabled: true, invitedBy: 'it.ops@vedanta.co.in' },
  { id: 'u-hzl-qa-1', name: 'Arjun Rao', email: 'qa.carbon@vedanta.co.in', role: 'dpp_reviewer', unit: 'QA & Carbon Analyst', status: 'active', invitedAt: '2026-01-20', joinedAt: '2026-01-21', lastActiveAt: '2026-05-08T08:50:00Z', mfaEnabled: true, invitedBy: 'sustainability.lead@vedanta.co.in' },
  { id: 'u-hzl-qa-2', name: 'Sneha Patel', email: 'lca.review@vedanta.co.in', role: 'dpp_reviewer', unit: 'LCA & Sustainability Reviewer', status: 'active', invitedAt: '2026-02-05', joinedAt: '2026-02-05', lastActiveAt: '2026-05-07T11:30:00Z', mfaEnabled: true, invitedBy: 'sustainability.lead@vedanta.co.in' },
  { id: 'u-hzl-audit-1', name: 'Ramesh Naik', email: 'audit.internal@vedanta.co.in', role: 'tenant_auditor', unit: 'Internal Audit · Vedanta Group', status: 'active', invitedAt: '2026-01-20', joinedAt: '2026-01-22', lastActiveAt: '2026-05-05T16:00:00Z', mfaEnabled: true, invitedBy: 'sustainability.lead@vedanta.co.in' },
  { id: 'u-hzl-audit-2', name: 'Pooja Mehta', email: 'compliance.bis@vedanta.co.in', role: 'tenant_auditor', unit: 'BIS / EPD Compliance', status: 'active', invitedAt: '2026-02-10', joinedAt: '2026-02-11', lastActiveAt: '2026-05-07T09:42:00Z', mfaEnabled: false, invitedBy: 'sustainability.lead@vedanta.co.in' },
  { id: 'inv-1', name: null, email: 'logistics.mundra@hzlindia.com', role: 'dpp_operator', unit: 'Mundra Port Logistics', status: 'pending', invitedAt: '2026-04-25', joinedAt: null, lastActiveAt: null, mfaEnabled: false, invitedBy: 'it.ops@vedanta.co.in' },
  { id: 'inv-2', name: null, email: 'lab.tech.dariba@hzlindia.com', role: 'dpp_operator', unit: 'Dariba NABL Lab', status: 'pending', invitedAt: '2026-04-28', joinedAt: null, lastActiveAt: null, mfaEnabled: false, invitedBy: 'it.ops@vedanta.co.in' },
  { id: 'inv-3', name: null, email: 'environmental.cha@vedanta.co.in', role: 'tenant_auditor', unit: 'Environmental · Chanderiya', status: 'pending', invitedAt: '2026-05-01', joinedAt: null, lastActiveAt: null, mfaEnabled: false, invitedBy: 'sustainability.lead@vedanta.co.in' },
  { id: 'inv-4', name: null, email: 'shift.supervisor@hzlindia.com', role: 'dpp_operator', unit: 'Casthouse Shift A · Chanderiya', status: 'pending', invitedAt: '2026-05-05', joinedAt: null, lastActiveAt: null, mfaEnabled: false, invitedBy: 'it.ops@vedanta.co.in' },
  { id: 'sus-1', name: 'Karan Mehra', email: 'former.ops@vedanta.co.in', role: 'dpp_operator', unit: 'Left organisation · 2026-03-01', status: 'suspended', invitedAt: '2025-08-15', joinedAt: '2025-08-16', lastActiveAt: '2026-03-01T12:00:00Z', mfaEnabled: true, invitedBy: 'it.ops@vedanta.co.in' },
]

const RECENT_RBAC_EVENTS: { at: string; actor: string; action: string; target: string; detail: string }[] = [
  { at: '2026-05-07T17:11:00Z', actor: 'it.ops@vedanta.co.in', action: 'invited', target: 'lab.tech.dariba@hzlindia.com', detail: 'Role: DPP Operator' },
  { at: '2026-05-06T09:00:00Z', actor: 'sustainability.lead@vedanta.co.in', action: 'role_changed', target: 'qa.carbon@vedanta.co.in', detail: 'Operator → DPP Reviewer' },
  { at: '2026-05-02T14:30:00Z', actor: 'it.ops@vedanta.co.in', action: 'mfa_enforced', target: 'tenant', detail: 'MFA now required for tenant_admin and dpp_reviewer' },
  { at: '2026-04-25T08:30:00Z', actor: 'it.ops@vedanta.co.in', action: 'invited', target: 'logistics.mundra@hzlindia.com', detail: 'Role: DPP Operator' },
  { at: '2026-03-01T12:00:00Z', actor: 'sustainability.lead@vedanta.co.in', action: 'suspended', target: 'former.ops@vedanta.co.in', detail: 'Reason: left organisation' },
]

const STATUS_FILTERS: { key: 'all' | MemberStatus; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'active', label: 'Active' },
  { key: 'pending', label: 'Invited' },
  { key: 'suspended', label: 'Suspended' },
]

interface PageProps {
  searchParams: Promise<{ status?: string; role?: string }>
}

export default async function TeamPage({ searchParams }: PageProps) {
  const [me, params] = await Promise.all([currentUser(), searchParams])
  const myRole: TenantRole = (TENANT_ROLES as readonly string[]).includes(me.role)
    ? (me.role as TenantRole)
    : 'tenant_auditor'

  const liveInvites: Member[] = listPendingInvites().map((i) => ({
    id: i.id,
    name: i.name,
    email: i.email,
    role: i.role,
    unit: 'Newly invited',
    status: 'pending',
    invitedAt: i.invitedAt,
    joinedAt: null,
    lastActiveAt: null,
    mfaEnabled: false,
    invitedBy: i.invitedBy,
  }))
  const allMembers = [...liveInvites, ...MEMBERS]

  const statusFilter = (params.status ?? 'all') as 'all' | MemberStatus
  const roleFilter = (params.role ?? '') as TenantRole | ''

  const filtered = allMembers.filter((m) => {
    if (statusFilter !== 'all' && m.status !== statusFilter) return false
    if (roleFilter && m.role !== roleFilter) return false
    return true
  })

  const active = allMembers.filter((m) => m.status === 'active')
  const pending = allMembers.filter((m) => m.status === 'pending')
  const suspended = allMembers.filter((m) => m.status === 'suspended')
  const mfaCovered = active.filter((m) => m.mfaEnabled).length
  const mfaPct = active.length > 0 ? Math.round((mfaCovered / active.length) * 100) : 0

  const roleCounts: Record<TenantRole, number> = TENANT_ROLES.reduce(
    (acc, r) => ({ ...acc, [r]: 0 }),
    {} as Record<TenantRole, number>,
  )
  for (const m of active) roleCounts[m.role] = (roleCounts[m.role] ?? 0) + 1

  const canManageUsers = hasPermission(myRole, 'manage_users')

  const statusCount: Record<'all' | MemberStatus, number> = {
    all: allMembers.length,
    active: active.length,
    pending: pending.length,
    suspended: suspended.length,
  }
  const hrefFor = (status: 'all' | MemberStatus, role: TenantRole | '') => {
    const q = new URLSearchParams()
    if (status !== 'all') q.set('status', status)
    if (role) q.set('role', role)
    return q.toString() ? `/console/team?${q.toString()}` : '/console/team'
  }

  return (
    <div className="page">
      {/* ── Header ─────────────────────────────────────────── */}
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="page-eyebrow">
            Tenant administration · {(me.tenantSlug ?? 'hzl').toUpperCase()}
          </p>
          <h1 className="page-title mt-1">Team &amp; access</h1>
          <p className="page-lede">
            Five tenant roles map 1:1 to the SDD §12.1.1 RBAC table. Every change is hash-chained
            to the audit log and applies to the member&apos;s scope within the same request.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/console/audit" className="btn-ghost">
            <ShieldCheck className="h-3.5 w-3.5" />
            Audit log
          </Link>
          {canManageUsers ? (
            <InviteMemberDialog
              grantableRoles={TENANT_ROLES.filter((r) => canManage(myRole, r))}
              myEmail={me.email}
            />
          ) : (
            <button
              type="button"
              disabled
              className="btn-primary"
              title="Requires Tenant Admin or IT Administrator"
            >
              <UserPlus className="h-3.5 w-3.5" /> Invite member
            </button>
          )}
        </div>
      </header>

      {/* ── KPIs ───────────────────────────────────────────── */}
      <section
        className="kpi-strip mb-6 max-md:!grid-flow-row max-md:grid-cols-2"
        aria-label="Team summary"
      >
        <Kpi
          label="Members"
          value={String(allMembers.length)}
          meta={`${active.length} active · ${pending.length} invited · ${suspended.length} suspended`}
        />
        <Kpi
          label="MFA coverage"
          value={String(mfaPct)}
          unit="%"
          meta={`${mfaCovered} of ${active.length} active members enrolled`}
          tone={mfaPct === 100 ? 'good' : 'warn'}
        />
        <Kpi
          label="Pending invites"
          value={String(pending.length)}
          meta="Awaiting acceptance"
        />
        <Kpi label="Roles" value={String(TENANT_ROLES.length)} meta="SDD §12.1.1 tenant roles" />
      </section>

      {/* ── Members ────────────────────────────────────────── */}
      <section className="panel mb-6" aria-labelledby="tm-members">
        <div className="panel-head !items-center max-lg:flex-col max-lg:!items-start">
          <div>
            <h2 id="tm-members" className="panel-title">
              Members
            </h2>
            <p className="panel-sub">
              {filtered.length} of {allMembers.length} shown
            </p>
          </div>
          <nav className="flex min-w-0 max-w-full flex-wrap items-center gap-2" aria-label="Filter members">
            <div className="seg max-w-full overflow-x-auto" role="group" aria-label="Status">
              {STATUS_FILTERS.map((f) => (
                <Link
                  key={f.key}
                  href={hrefFor(f.key, roleFilter) as Route}
                  className="seg-item"
                  aria-current={statusFilter === f.key ? 'page' : undefined}
                >
                  {f.label}
                  <span className="seg-count">{statusCount[f.key]}</span>
                </Link>
              ))}
            </div>
            <div className="seg max-w-full overflow-x-auto" role="group" aria-label="Role">
              {[
                { key: '' as const, label: 'All roles' },
                ...TENANT_ROLES.map((r) => ({ key: r, label: ROLE_PROFILES[r].shortLabel })),
              ].map((f) => (
                <Link
                  key={f.key || 'any'}
                  href={hrefFor(statusFilter, f.key) as Route}
                  className="seg-item"
                  aria-current={roleFilter === f.key ? 'page' : undefined}
                >
                  {f.label}
                </Link>
              ))}
            </div>
          </nav>
        </div>

        <div className="overflow-x-auto">
          <table className="data-table min-w-[880px]">
            <thead>
              <tr>
                <th>Member</th>
                <th>Site / unit</th>
                <th>Role</th>
                <th>Status</th>
                <th>MFA</th>
                <th>Last active</th>
                <th className="w-12">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="!h-28 text-center !text-[var(--fg-subtle)]">
                    No members match these filters.{' '}
                    <Link href="/console/team" className="text-[var(--color-accent)] hover:underline">
                      Clear filters
                    </Link>
                  </td>
                </tr>
              ) : (
                filtered.map((m) => {
                  const editable = canManage(myRole, m.role) && m.id !== me.id
                  const initial = (m.name ?? m.email)[0]?.toUpperCase() ?? '?'
                  const muted = m.status === 'suspended'
                  return (
                    <tr key={m.id} className={muted ? 'opacity-[0.85]' : undefined}>
                      <td>
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[var(--status-neutral-bg)] text-[12px] font-semibold text-[var(--status-neutral-fg)]"
                            aria-hidden
                          >
                            {initial}
                          </span>
                          <div className="min-w-0">
                            <p className="flex items-center gap-2 truncate font-medium text-[var(--fg-default)]">
                              <span className="truncate">{m.name ?? m.email}</span>
                              {m.id === me.id && (
                                <span className="chip chip-info chip-plain !h-[18px] !px-1.5 !text-[11px]">You</span>
                              )}
                            </p>
                            {m.name && (
                              <p className="truncate text-[12px] text-[var(--fg-subtle)]">{m.email}</p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="max-w-[240px]">
                        <span className="block truncate" title={m.unit}>
                          {m.unit}
                        </span>
                      </td>
                      <td className="whitespace-nowrap !text-[var(--fg-default)]">
                        {ROLE_PROFILES[m.role].shortLabel}
                      </td>
                      <td>
                        <StatusChip status={m.status} />
                      </td>
                      <td className="whitespace-nowrap">
                        <MfaCell member={m} />
                      </td>
                      <td className="tabular whitespace-nowrap !text-[var(--fg-subtle)]">
                        {m.lastActiveAt
                          ? formatRelative(m.lastActiveAt)
                          : m.status === 'pending'
                            ? `Invited ${formatDate(m.invitedAt)}`
                            : '—'}
                      </td>
                      <td className="text-right">
                        {editable ? (
                          <TeamRowMenu kind={m.status === 'active' ? 'member' : m.status} />
                        ) : (
                          <span className="text-[var(--fg-faint)]" aria-label="No actions">
                            —
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* ── Roles ──────────────────────────────────────────── */}
      <section className="panel mb-6" aria-labelledby="tm-roles">
        <div className="panel-head">
          <div>
            <h2 id="tm-roles" className="panel-title">
              Roles
            </h2>
            <p className="panel-sub">SDD §12.1.1 · five tenant roles</p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="data-table min-w-[760px]">
            <thead>
              <tr>
                <th>Role</th>
                <th>Grants</th>
                <th className="!text-right">Active</th>
                <th>Default landing</th>
              </tr>
            </thead>
            <tbody>
              {TENANT_ROLES.map((r) => {
                const p = ROLE_PROFILES[r]
                const count = roleCounts[r] ?? 0
                return (
                  <tr key={r}>
                    <td className="whitespace-nowrap">
                      <span className="font-medium text-[var(--fg-default)]">{p.label}</span>
                      {r === myRole && (
                        <span className="chip chip-info chip-plain ml-2 !h-[18px] !px-1.5 !text-[11px]">
                          Your role
                        </span>
                      )}
                    </td>
                    <td className="max-w-[440px]">
                      <span className="line-clamp-2" title={p.description}>
                        {p.summary}
                      </span>
                    </td>
                    <td className="tabular text-right">
                      <span className="font-medium text-[var(--fg-default)]">{count}</span>
                      <span className="ml-1.5 text-[12px] text-[var(--fg-subtle)]">
                        {active.length > 0 ? Math.round((count / active.length) * 100) : 0}%
                      </span>
                    </td>
                    <td className="whitespace-nowrap">
                      <span className="ident">{p.defaultLanding}</span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* ── Permission matrix ──────────────────────────────── */}
      <section className="panel mb-6" aria-labelledby="tm-matrix">
        <div className="panel-head">
          <div>
            <h2 id="tm-matrix" className="panel-title">
              Permissions
            </h2>
            <p className="panel-sub">
              {Object.keys(PERMISSION_LABELS).length} tenant-scoped capabilities by role
            </p>
          </div>
        </div>
        <PermissionMatrix myRole={myRole} />
      </section>

      {/* ── Recent RBAC events ─────────────────────────────── */}
      <section className="panel" aria-labelledby="tm-events">
        <div className="panel-head">
          <div>
            <h2 id="tm-events" className="panel-title">
              Recent access changes
            </h2>
            <p className="panel-sub">
              Hash-chained and Ed25519-signed · streamed to <span className="ident">/api/v1/audit</span>
            </p>
          </div>
          <Link
            href="/console/audit"
            className="whitespace-nowrap text-[13px] font-medium text-[var(--color-accent)] hover:underline"
          >
            View audit trail →
          </Link>
        </div>
        <ol className="divide-y divide-[var(--surface-divider)]">
          {RECENT_RBAC_EVENTS.map((e, i) => (
            <li key={i} className="flex items-start gap-3 px-[18px] py-3">
              <span
                className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ background: AUDIT_TONE[e.action] ?? 'var(--fg-faint)' }}
                aria-hidden
              />
              <div className="min-w-0 flex-1">
                <p className="text-[13px] leading-snug text-[var(--fg-default)] [overflow-wrap:anywhere]">
                  <span className="font-medium">{e.actor}</span>
                  <span className="text-[var(--fg-subtle)]"> {actionLabel(e.action)} </span>
                  <span className="font-medium">{e.target}</span>
                </p>
                <p className="mt-0.5 text-[12px] text-[var(--fg-subtle)]">{e.detail}</p>
              </div>
              <time
                dateTime={e.at}
                className="tabular shrink-0 whitespace-nowrap text-[12px] text-[var(--fg-subtle)]"
              >
                {formatRelative(e.at)}
              </time>
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}

// ── Subcomponents ─────────────────────────────────────────────────────────

function Kpi({
  label,
  value,
  unit,
  meta,
  tone,
}: {
  label: string
  value: string
  unit?: string
  meta?: string
  tone?: 'good' | 'warn'
}) {
  return (
    <div className="kpi">
      <p className="kpi-label">{label}</p>
      <p className="kpi-value">
        {value}
        {unit ? <span className="kpi-unit">{unit}</span> : null}
      </p>
      {meta ? (
        <p
          className={`kpi-meta ${
            tone === 'good'
              ? '!text-[var(--status-success-fg)]'
              : tone === 'warn'
                ? '!text-[var(--status-warn-fg)]'
                : ''
          }`}
        >
          {meta}
        </p>
      ) : null}
    </div>
  )
}

function PermissionMatrix({ myRole }: { myRole: TenantRole }) {
  const groups: PermissionGroup[] = PERMISSION_GROUPS
  return (
    <div className="overflow-x-auto">
      <table className="data-table min-w-[760px]">
        <thead>
          <tr>
            <th className="w-[40%]">Permission</th>
            {TENANT_ROLES.map((r) => (
              <th
                key={r}
                className={`!text-center ${r === myRole ? '!text-[var(--fg-default)]' : ''}`}
                title={ROLE_PROFILES[r].label}
              >
                {ROLE_PROFILES[r].shortLabel}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {groups.map((g) => {
            const perms = (Object.keys(PERMISSION_LABELS) as Permission[]).filter(
              (p) => PERMISSION_LABELS[p].group === g,
            )
            return (
              <Fragment key={`group-${g}`}>
                <tr className="hover:!bg-transparent">
                  <td
                    colSpan={1 + TENANT_ROLES.length}
                    className="!h-8 bg-[var(--surface-recessed)] text-[12px] font-medium capitalize !text-[var(--fg-subtle)]"
                  >
                    {g}
                  </td>
                </tr>
                {perms.map((p) => (
                  <tr key={p}>
                    <td>
                      <p className="font-medium text-[var(--fg-default)]">
                        {PERMISSION_LABELS[p].label}
                      </p>
                      <p className="text-[12px] text-[var(--fg-subtle)]">
                        {PERMISSION_LABELS[p].description}
                      </p>
                    </td>
                    {TENANT_ROLES.map((r) => (
                      <td key={r} className="text-center">
                        {hasPermission(r, p) ? (
                          <Check
                            className="mx-auto h-4 w-4 text-[var(--color-accent)]"
                            aria-label="Granted"
                          />
                        ) : (
                          <span className="text-[var(--fg-faint)]" aria-label="Not granted">
                            –
                          </span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </Fragment>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function StatusChip({ status }: { status: MemberStatus }) {
  const map: Record<MemberStatus, { label: string; cls: string }> = {
    active: { label: 'Active', cls: 'chip-success' },
    pending: { label: 'Invited', cls: 'chip-warn' },
    suspended: { label: 'Suspended', cls: 'chip-danger' },
  }
  const s = map[status]
  return <span className={`chip ${s.cls}`}>{s.label}</span>
}

function MfaCell({ member: m }: { member: Member }) {
  if (m.status === 'pending') return <span className="text-[var(--fg-faint)]">—</span>
  if (m.status === 'suspended')
    return (
      <span className="inline-flex items-center gap-1.5 text-[var(--fg-subtle)]">
        <ShieldOff className="h-3.5 w-3.5" /> Revoked
      </span>
    )
  return m.mfaEnabled ? (
    <span className="inline-flex items-center gap-1.5 text-[var(--fg-default)]">
      <Lock className="h-3.5 w-3.5 text-[var(--status-success-fg)]" /> On
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 text-[var(--status-warn-fg)]">
      <Lock className="h-3.5 w-3.5" /> Not enrolled
    </span>
  )
}

// ── helpers ──────────────────────────────────────────────────────────────

const AUDIT_TONE: Record<string, string> = {
  invited: 'var(--chart-2)',
  role_changed: 'var(--color-trail-amber)',
  mfa_enforced: 'var(--color-accent)',
  suspended: 'var(--status-danger-fg)',
  reinstated: 'var(--status-success-fg)',
}

function actionLabel(a: string): string {
  if (a === 'role_changed') return 'changed role for'
  if (a === 'mfa_enforced') return 'enforced MFA on'
  if (a === 'invited') return 'invited'
  if (a === 'suspended') return 'suspended'
  if (a === 'reinstated') return 'reinstated'
  return a.replace(/_/g, ' ')
}

function formatDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.valueOf())) return iso.slice(0, 10)
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

function formatRelative(iso: string): string {
  const d = new Date(iso)
  const ms = Date.now() - d.getTime()
  const s = Math.floor(ms / 1000)
  if (s < 60) return `${s}s ago`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  const day = Math.floor(h / 24)
  if (day < 14) return `${day}d ago`
  return formatDate(iso)
}
