/**
 * Supplier network service — supplier and sub-supplier parties (tier-n via
 * parentPartyId), onboarding (party + invitation), onboarding owners, the
 * supplier profile and the supplier's own team.
 *
 * Every query is tenant-scoped; every mutation is audited. Permission checks
 * live in the calling server actions.
 */
import 'server-only'
import { and, asc, count, desc, eq, inArray, isNull, max, ne, sql } from 'drizzle-orm'
import { db } from '@/server/db/client'
import {
  dataPoints,
  invitations,
  memberships,
  parties,
  processMaps,
  processSteps,
  products,
  roleAssignments,
  tasks,
  users,
  type Locale,
  type MembershipKind,
  type PartyKind,
  type PartyStatus,
  type RoleKey,
} from '@/server/db/schema'
import { createInvitation } from '@/server/auth/invitations'
import { appendAudit } from '@/server/services/audit'
import { recordPlatformEvent } from '@/server/services/platform-events'
import { recordDataPoint } from '@/server/services/datapoints'

export interface Actor {
  tenantId: string
  userId: string
}

export { PARTY_ROLES, SUPPLIER_KINDS, TRIAL_MAX_TIER } from '@/app/console/suppliers/_lib/constants'
export const PARTY_STATUSES: PartyStatus[] = ['invited', 'onboarding', 'active', 'suspended']

// ─── Reads ───────────────────────────────────────────────────────────────────

export interface SupplierRow {
  id: string
  name: string
  nameZh: string | null
  uscc: string | null
  bpnl: string | null
  country: string
  kind: PartyKind
  roles: string[]
  parentPartyId: string | null
  tier: number
  status: PartyStatus
  contactName: string | null
  contactEmail: string | null
  onboardingOwner: { userId: string; name: string; email: string } | null
  openTasks: number
  userCount: number
  lastActivity: Date
  createdAt: Date
}

export async function countSupplierParties(tenantId: string): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(parties)
    .where(and(eq(parties.tenantId, tenantId), inArray(parties.kind, ['supplier', 'third_party'])))
  return row?.n ?? 0
}

export async function listSuppliers(tenantId: string, opts?: { rootPartyId?: string }): Promise<SupplierRow[]> {
  const rows = await db
    .select({ p: parties, ownerName: users.name, ownerEmail: users.email })
    .from(parties)
    .leftJoin(users, eq(users.id, parties.onboardingOwnerUserId))
    .where(and(eq(parties.tenantId, tenantId), ne(parties.kind, 'producer')))
    .orderBy(asc(parties.tier), asc(parties.name))

  let scoped = rows
  if (opts?.rootPartyId) {
    // Keep only descendants of the root (not the root itself).
    const keep = new Set<string>()
    let frontier = [opts.rootPartyId]
    while (frontier.length) {
      const next = rows.filter((r) => r.p.parentPartyId && frontier.includes(r.p.parentPartyId)).map((r) => r.p.id)
      next.forEach((n) => keep.add(n))
      frontier = next.filter((n) => !frontier.includes(n))
    }
    scoped = rows.filter((r) => keep.has(r.p.id))
  }
  const ids = scoped.map((r) => r.p.id)
  if (ids.length === 0) return []

  const [taskRows, taskActivity, dpActivity, userCounts] = await Promise.all([
    db
      .select({ partyId: tasks.assigneePartyId, n: count() })
      .from(tasks)
      .where(and(eq(tasks.tenantId, tenantId), eq(tasks.status, 'open'), inArray(tasks.assigneePartyId, ids)))
      .groupBy(tasks.assigneePartyId),
    db
      .select({ partyId: tasks.assigneePartyId, at: max(tasks.updatedAt) })
      .from(tasks)
      .where(and(eq(tasks.tenantId, tenantId), inArray(tasks.assigneePartyId, ids)))
      .groupBy(tasks.assigneePartyId),
    db
      .select({ partyId: dataPoints.submittedByPartyId, at: max(dataPoints.createdAt) })
      .from(dataPoints)
      .where(and(eq(dataPoints.tenantId, tenantId), inArray(dataPoints.submittedByPartyId, ids)))
      .groupBy(dataPoints.submittedByPartyId),
    db
      .select({ partyId: memberships.partyId, n: count() })
      .from(memberships)
      .where(and(eq(memberships.tenantId, tenantId), inArray(memberships.partyId, ids)))
      .groupBy(memberships.partyId),
  ])
  const openBy = new Map(taskRows.map((r) => [r.partyId, r.n]))
  const taskAt = new Map(taskActivity.map((r) => [r.partyId, r.at]))
  const dpAt = new Map(dpActivity.map((r) => [r.partyId, r.at]))
  const usersBy = new Map(userCounts.map((r) => [r.partyId, r.n]))

  return scoped.map(({ p, ownerName, ownerEmail }) => {
    const candidates = [p.createdAt, taskAt.get(p.id), dpAt.get(p.id)].filter((d): d is Date => d instanceof Date)
    const lastActivity = new Date(Math.max(...candidates.map((d) => d.getTime())))
    return {
      id: p.id,
      name: p.name,
      nameZh: p.nameZh,
      uscc: p.uscc,
      bpnl: p.bpnl,
      country: p.country,
      kind: p.kind,
      roles: p.roles,
      parentPartyId: p.parentPartyId,
      tier: p.tier,
      status: p.status,
      contactName: p.contactName,
      contactEmail: p.contactEmail,
      onboardingOwner:
        p.onboardingOwnerUserId && ownerName
          ? { userId: p.onboardingOwnerUserId, name: ownerName, email: ownerEmail ?? '' }
          : null,
      openTasks: openBy.get(p.id) ?? 0,
      userCount: usersBy.get(p.id) ?? 0,
      lastActivity,
      createdAt: p.createdAt,
    }
  })
}

export async function getParty(tenantId: string, id: string) {
  const [row] = await db
    .select()
    .from(parties)
    .where(and(eq(parties.tenantId, tenantId), eq(parties.id, id)))
    .limit(1)
  return row ?? null
}

export interface PartyUser {
  userId: string
  name: string
  email: string
  title: string | null
  lastLoginAt: Date | null
  roles: RoleKey[]
}

export interface PendingInvite {
  id: string
  email: string
  name: string | null
  role: RoleKey
  createdAt: Date
  expiresAt: Date
}

export async function partyUsers(
  tenantId: string,
  partyId: string,
): Promise<{ users: PartyUser[]; pending: PendingInvite[] }> {
  const members = await db
    .select({
      userId: users.id,
      name: users.name,
      email: users.email,
      title: users.title,
      lastLoginAt: users.lastLoginAt,
    })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(and(eq(memberships.tenantId, tenantId), eq(memberships.partyId, partyId)))
    .orderBy(asc(users.name))
  const ids = members.map((m) => m.userId)
  const roles = ids.length
    ? await db
        .select({ userId: roleAssignments.userId, role: roleAssignments.role })
        .from(roleAssignments)
        .where(and(eq(roleAssignments.tenantId, tenantId), inArray(roleAssignments.userId, ids)))
    : []
  const pending = await db
    .select({
      id: invitations.id,
      email: invitations.email,
      name: invitations.name,
      role: invitations.role,
      createdAt: invitations.createdAt,
      expiresAt: invitations.expiresAt,
    })
    .from(invitations)
    .where(and(eq(invitations.tenantId, tenantId), eq(invitations.partyId, partyId), isNull(invitations.acceptedAt)))
    .orderBy(desc(invitations.createdAt))
  return {
    users: members.map((m) => ({
      ...m,
      roles: [...new Set(roles.filter((r) => r.userId === m.userId).map((r) => r.role))],
    })),
    pending,
  }
}

/** Latest self-declared postal address (stored as a party-level data point). */
export async function partyAddress(tenantId: string, partyId: string): Promise<string | null> {
  const [row] = await db
    .select({ value: dataPoints.value })
    .from(dataPoints)
    .where(
      and(
        eq(dataPoints.tenantId, tenantId),
        eq(dataPoints.subjectType, 'party'),
        eq(dataPoints.subjectId, partyId),
        eq(dataPoints.attributeKey, 'party.address'),
      ),
    )
    .orderBy(desc(dataPoints.createdAt))
    .limit(1)
  const v = row?.value
  if (v && typeof v === 'object' && 'v' in v && typeof (v as { v: unknown }).v === 'string')
    return (v as { v: string }).v
  return null
}

export type ChecklistKey = 'invited' | 'account' | 'profile' | 'first_data' | 'active'

export async function getSupplierDetail(tenantId: string, id: string) {
  const party = await getParty(tenantId, id)
  if (!party || party.kind === 'producer') return null

  const [parent, children, owner, team, steps, taskRows, dps, address] = await Promise.all([
    party.parentPartyId ? getParty(tenantId, party.parentPartyId) : Promise.resolve(null),
    listSuppliers(tenantId, { rootPartyId: id }),
    party.onboardingOwnerUserId
      ? db
          .select({ userId: users.id, name: users.name, email: users.email })
          .from(users)
          .where(eq(users.id, party.onboardingOwnerUserId))
          .limit(1)
          .then((r) => r[0] ?? null)
      : Promise.resolve(null),
    partyUsers(tenantId, id),
    db
      .select({
        id: processSteps.id,
        name: processSteps.name,
        nameZh: processSteps.nameZh,
        cadence: processSteps.cadence,
        attributeCount: sql<number>`cardinality(${processSteps.attributeKeys})`.mapWith(Number),
        productId: products.id,
        productName: products.name,
        productNameZh: products.nameZh,
      })
      .from(processSteps)
      .innerJoin(processMaps, eq(processMaps.id, processSteps.mapId))
      .innerJoin(products, eq(products.id, processMaps.productId))
      .where(and(eq(processSteps.tenantId, tenantId), eq(processSteps.ownerPartyId, id)))
      .orderBy(asc(products.name), asc(processSteps.position)),
    db
      .select()
      .from(tasks)
      .where(and(eq(tasks.tenantId, tenantId), eq(tasks.assigneePartyId, id)))
      .orderBy(desc(tasks.updatedAt))
      .limit(50),
    db
      .select({
        id: dataPoints.id,
        attributeKey: dataPoints.attributeKey,
        value: dataPoints.value,
        unit: dataPoints.unit,
        verification: dataPoints.verification,
        createdAt: dataPoints.createdAt,
        evidenceFileId: dataPoints.evidenceFileId,
      })
      .from(dataPoints)
      .where(and(eq(dataPoints.tenantId, tenantId), eq(dataPoints.submittedByPartyId, id)))
      .orderBy(desc(dataPoints.createdAt))
      .limit(50),
    partyAddress(tenantId, id),
  ])

  const profileComplete = Boolean(
    party.name && party.contactName && party.contactEmail && (party.country !== 'CN' || party.uscc),
  )
  const checklist: { key: ChecklistKey; done: boolean }[] = [
    { key: 'invited', done: true },
    { key: 'account', done: team.users.length > 0 },
    { key: 'profile', done: profileComplete },
    { key: 'first_data', done: dps.length > 0 },
    { key: 'active', done: party.status === 'active' },
  ]

  return { party, parent, children, owner, team, steps, tasks: taskRows, dataPoints: dps, address, checklist }
}

// ─── Mutations ───────────────────────────────────────────────────────────────

export interface OnboardInput {
  name: string
  nameZh: string | null
  country: string
  uscc: string | null
  contactName: string
  contactEmail: string
  kind: Exclude<PartyKind, 'producer'>
  roles: string[]
  parentPartyId: string | null
  onboardingOwnerUserId: string | null
}

export type OnboardResult =
  | { ok: true; partyId: string; inviteUrl: string; tier: number }
  | { ok: false; reason: 'parent_not_found' | 'tier_limit' | 'owner_not_member' }

export async function onboardSupplier(
  actor: Actor,
  input: OnboardInput,
  opts: { locale: Locale; maxTier?: number | null },
): Promise<OnboardResult> {
  let tier = 1
  if (input.parentPartyId) {
    const parent = await getParty(actor.tenantId, input.parentPartyId)
    if (!parent || parent.kind === 'producer') return { ok: false, reason: 'parent_not_found' }
    tier = parent.tier + 1
  }
  if (opts.maxTier && tier > opts.maxTier) return { ok: false, reason: 'tier_limit' }
  if (input.onboardingOwnerUserId) {
    const [m] = await db
      .select({ id: memberships.id })
      .from(memberships)
      .where(and(eq(memberships.tenantId, actor.tenantId), eq(memberships.userId, input.onboardingOwnerUserId)))
      .limit(1)
    if (!m) return { ok: false, reason: 'owner_not_member' }
  }

  const [party] = await db
    .insert(parties)
    .values({
      tenantId: actor.tenantId,
      name: input.name,
      nameZh: input.nameZh,
      uscc: input.uscc,
      country: input.country,
      kind: input.kind,
      roles: input.roles,
      parentPartyId: input.parentPartyId,
      tier,
      status: 'invited',
      contactName: input.contactName,
      contactEmail: input.contactEmail,
      onboardingOwnerUserId: input.onboardingOwnerUserId,
    })
    .returning({ id: parties.id })
  if (!party) throw new Error('insert_failed')

  const isThirdParty = input.kind === 'third_party'
  const membershipKind: MembershipKind =
    input.kind === 'customer' ? 'customer' : isThirdParty ? 'third_party' : 'supplier'
  const role: RoleKey = input.kind === 'customer' ? 'customer_viewer' : 'supplier_admin'
  const invite = await createInvitation({
    tenantId: actor.tenantId,
    invitedBy: actor.userId,
    email: input.contactEmail,
    name: input.contactName,
    role,
    scopeType: 'party',
    scopeId: party.id,
    partyId: party.id,
    kind: membershipKind,
    locale: opts.locale,
  })

  await appendAudit({
    tenantId: actor.tenantId,
    actorUserId: actor.userId,
    action: 'supplier.invited',
    entityType: 'party',
    entityId: party.id,
    data: {
      name: input.name,
      kind: input.kind,
      roles: input.roles,
      tier,
      parentPartyId: input.parentPartyId,
      contactEmail: input.contactEmail,
      onboardingOwnerUserId: input.onboardingOwnerUserId,
      inviteRole: role,
    },
  })
  await recordPlatformEvent({
    tenantId: actor.tenantId,
    actorUserId: actor.userId,
    type: 'supplier.onboarded',
    summary: `${tier > 1 ? 'Sub-supplier' : 'Supplier'} invited: ${input.name} (tier ${tier})`,
    data: { partyId: party.id, tier, kind: input.kind },
  })
  return { ok: true, partyId: party.id, inviteUrl: invite.url, tier }
}

export async function reassignOnboardingOwner(actor: Actor, partyId: string, userId: string | null): Promise<boolean> {
  const party = await getParty(actor.tenantId, partyId)
  if (!party) return false
  if (userId) {
    const [m] = await db
      .select({ id: memberships.id })
      .from(memberships)
      .where(and(eq(memberships.tenantId, actor.tenantId), eq(memberships.userId, userId)))
      .limit(1)
    if (!m) return false
  }
  await db
    .update(parties)
    .set({ onboardingOwnerUserId: userId })
    .where(and(eq(parties.tenantId, actor.tenantId), eq(parties.id, partyId)))
  await appendAudit({
    tenantId: actor.tenantId,
    actorUserId: actor.userId,
    action: 'supplier.onboarding_owner_changed',
    entityType: 'party',
    entityId: partyId,
    data: { from: party.onboardingOwnerUserId, to: userId },
  })
  return true
}

export async function setSupplierStatus(actor: Actor, partyId: string, status: PartyStatus): Promise<boolean> {
  const party = await getParty(actor.tenantId, partyId)
  if (!party || party.kind === 'producer') return false
  if (party.status === status) return true
  await db
    .update(parties)
    .set({ status })
    .where(and(eq(parties.tenantId, actor.tenantId), eq(parties.id, partyId)))
  await appendAudit({
    tenantId: actor.tenantId,
    actorUserId: actor.userId,
    action: 'supplier.status_changed',
    entityType: 'party',
    entityId: partyId,
    data: { from: party.status, to: status },
  })
  if (status === 'active') {
    await recordPlatformEvent({
      tenantId: actor.tenantId,
      actorUserId: actor.userId,
      type: 'supplier.activated',
      summary: `Supplier active: ${party.name}`,
      data: { partyId },
    })
  }
  return true
}

export interface PartyProfileInput {
  name: string
  nameZh: string | null
  uscc: string | null
  contactName: string | null
  contactEmail: string | null
  address: string | null
}

/** Supplier edits its own profile from the portal. Address is kept as an append-only party data point. */
export async function updatePartyProfile(
  actor: Actor & { partyId: string },
  input: PartyProfileInput,
): Promise<boolean> {
  const party = await getParty(actor.tenantId, actor.partyId)
  if (!party) return false
  const { address, ...fields } = input
  await db
    .update(parties)
    .set({ ...fields, status: party.status === 'invited' ? 'onboarding' : party.status })
    .where(and(eq(parties.tenantId, actor.tenantId), eq(parties.id, actor.partyId)))

  const prevAddress = await partyAddress(actor.tenantId, actor.partyId)
  if (address && address !== prevAddress) {
    // Same append-only, hash-chained path as every other data point (supersedes + canonical rowHash).
    await recordDataPoint({
      tenantId: actor.tenantId,
      subjectType: 'party',
      subjectId: actor.partyId,
      attributeKey: 'party.address',
      value: address,
      sourceKind: 'supplier',
      submittedByUserId: actor.userId,
      submittedByPartyId: actor.partyId,
      verification: 'self_declared',
    })
  }

  await appendAudit({
    tenantId: actor.tenantId,
    actorUserId: actor.userId,
    action: 'party.profile_updated',
    entityType: 'party',
    entityId: actor.partyId,
    data: { ...input },
  })
  return true
}

export async function inviteToParty(
  actor: Actor,
  partyId: string,
  input: { email: string; name: string; role: RoleKey },
  locale: Locale,
): Promise<{ url: string } | null> {
  const party = await getParty(actor.tenantId, partyId)
  if (!party || party.kind === 'producer') return null
  const kind: MembershipKind =
    party.kind === 'customer' ? 'customer' : party.kind === 'third_party' ? 'third_party' : 'supplier'
  const invite = await createInvitation({
    tenantId: actor.tenantId,
    invitedBy: actor.userId,
    email: input.email,
    name: input.name,
    role: input.role,
    scopeType: 'party',
    scopeId: partyId,
    partyId,
    kind,
    locale,
  })
  await appendAudit({
    tenantId: actor.tenantId,
    actorUserId: actor.userId,
    action: 'invitation.created',
    entityType: 'party',
    entityId: partyId,
    data: { email: input.email, role: input.role, scopeType: 'party', scopeId: partyId },
  })
  return { url: invite.url }
}

/**
 * People who can own a supplier's onboarding: internal members, plus anyone
 * (internal or a supplier user) who is data steward for the suppliers area.
 */
export async function listOnboardingOwners(
  tenantId: string,
): Promise<{ userId: string; name: string; email: string; hint: string | null; steward: boolean }[]> {
  const [members, stewards] = await Promise.all([
    db
      .select({
        userId: users.id,
        name: users.name,
        email: users.email,
        title: users.title,
        kind: memberships.kind,
        partyName: parties.name,
      })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .leftJoin(parties, and(eq(parties.id, memberships.partyId), eq(parties.tenantId, tenantId)))
      .where(and(eq(memberships.tenantId, tenantId), eq(memberships.status, 'active')))
      .orderBy(asc(users.name)),
    db
      .select({
        userId: roleAssignments.userId,
        scopeType: roleAssignments.scopeType,
        scopeId: roleAssignments.scopeId,
      })
      .from(roleAssignments)
      .where(and(eq(roleAssignments.tenantId, tenantId), eq(roleAssignments.role, 'data_steward'))),
  ])
  const stewardIds = new Set(
    stewards
      .filter((s) => s.scopeType === 'org' || (s.scopeType === 'masterdata' && s.scopeId === 'suppliers'))
      .map((s) => s.userId),
  )
  return members
    .filter((m) => m.kind === 'internal' || stewardIds.has(m.userId))
    .map((m) => ({
      userId: m.userId,
      name: m.name,
      email: m.email,
      hint: m.kind === 'internal' ? m.title : (m.partyName ?? null),
      steward: stewardIds.has(m.userId),
    }))
    .sort((a, b) => Number(b.steward) - Number(a.steward) || a.name.localeCompare(b.name))
}
