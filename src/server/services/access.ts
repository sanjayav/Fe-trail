/**
 * Access governance — the engine behind Access Studio (权限中心).
 *
 *  - `explainAccess()` — pure policy simulator. Mirrors `can()` exactly (it calls the
 *    same `roleHas` / `grantCovers` predicates and applies the same `validUntil`
 *    filter session.ts applies), and adds the reasoning chain and "what would grant it".
 *  - `computeRiskSignals()` / `computeAccessKpis()` — pure posture checks.
 *  - Access requests, access reviews (recertification campaigns) and grant expiry
 *    helpers — every query filters by the caller's tenantId.
 *
 * Revocations from reviews and fixes set `validUntil = now()` instead of deleting
 * the row, so the grant history stays intact.
 */
import 'server-only'
import { and, asc, desc, eq, gt, inArray, isNull, ne, or, sql } from 'drizzle-orm'
import { db } from '@/server/db/client'
import {
  accessRequests,
  accessReviewItems,
  accessReviews,
  memberships,
  passports,
  roleAssignments,
  users,
  type AccessRequestStatus,
  type AccessReviewDecision,
  type MembershipKind,
  type RoleKey,
  type ScopeType,
} from '@/server/db/schema'
import { ROLES, ROLE_BY_KEY, type Permission, type RoleDef } from '@/domain/roles'
import { READ_PERMISSIONS, activeGrants, can, grantCovers, roleHas, type Scope as RbacScope } from '@/server/auth/rbac'
import type { RoleGrant, TenantCtx } from '@/server/auth/session'
import { SIDE_FOR_KIND, canGrant, hasOrgTeamManage, type ScopeOptions } from './team'

// ═════════════════════════════════════════════════════════════════════════════
// Pure: the policy simulator
// ═════════════════════════════════════════════════════════════════════════════

export interface ExplainGrant extends RoleGrant {
  id?: string
  validUntil?: Date | null
  grantedBy?: string | null
  createdAt?: Date | null
}

export interface ExplainSubject {
  platformRole?: 'owner' | 'partner' | null
  /** every grant the person holds, including expired ones (they're reported, never counted) */
  grants: readonly ExplainGrant[]
  /** membership side — restricts "what would grant it" to roles this person can hold */
  side?: RoleDef['side']
}

/** Why a grant's scope does or doesn't cover the requested object. */
export type CoverageReason =
  | 'org' // org-scoped grant: covers everything in the tenant
  | 'anywhere' // no object asked: holding it anywhere counts
  | 'exact' // granted on exactly this object
  | 'sameType' // same scope type, unrestricted id
  | 'withinProduct' // a step / passport grant inside the requested product
  | 'parentProduct' // a product grant covering the requested step / passport
  | 'orgOnly' // an org-wide grant was asked for; this one is narrower
  | 'otherScope' // granted somewhere else

export interface GrantTrace {
  grant: ExplainGrant
  expired: boolean
  hasPermission: boolean
  covers: boolean
  coverage: CoverageReason
  /** active, bundles the permission and covers the scope — this grant alone allows the action */
  decisive: boolean
}

export interface AccessSuggestion {
  role: RoleKey
  scope: { type: ScopeType; id: string | null }
}

export interface AccessExplanation {
  allowed: boolean
  via: 'platform' | 'grant' | null
  permission: Permission
  scope: RbacScope | undefined
  /** decisive grants first, then near misses (right permission), then the rest */
  traces: GrantTrace[]
  /** least-privilege grants that would allow it (only when denied) */
  suggestions: AccessSuggestion[]
}

function classify(g: RoleGrant, scope: RbacScope | undefined, covers: boolean): CoverageReason {
  if (g.scopeType === 'org') return 'org'
  if (!scope) return 'anywhere'
  if (scope.type === 'org') return 'orgOnly'
  if (!covers) return 'otherScope'
  if (g.scopeType === scope.type) return scope.id != null && g.scopeId === scope.id ? 'exact' : 'sameType'
  return scope.type === 'product' ? 'withinProduct' : 'parentProduct'
}

const SCOPE_RANK: Record<ScopeType, number> = { passport: 0, step: 0, party: 0, masterdata: 0, product: 1, org: 2 }

/** Narrowest role × scope pairs that would allow `permission` on `scope` (verified with `can()`). */
export function suggestGrants(
  permission: Permission,
  scope: RbacScope | undefined,
  side?: RoleDef['side'],
  limit = 3,
): AccessSuggestion[] {
  const out: { s: AccessSuggestion; rank: number; size: number }[] = []
  for (const def of ROLES) {
    if (def.key === 'org_owner') continue
    if (side && def.side !== side) continue
    if (!def.permissions.includes(permission)) continue
    const options: AccessSuggestion['scope'][] = []
    if (!scope || scope.type === 'org') {
      if (def.scopes.includes('org')) options.push({ type: 'org', id: null })
    } else {
      if (def.scopes.includes(scope.type) && scope.id != null) options.push({ type: scope.type, id: scope.id })
      if ((scope.type === 'step' || scope.type === 'passport') && scope.productId && def.scopes.includes('product'))
        options.push({ type: 'product', id: scope.productId })
      if (def.scopes.includes('org')) options.push({ type: 'org', id: null })
    }
    const best = options.find((o) => {
      const productId =
        o.type === 'product' ? o.id : o.type === 'step' || o.type === 'passport' ? (scope?.productId ?? null) : null
      return can(
        { platformRole: null, roles: [{ role: def.key, scopeType: o.type, scopeId: o.id, productId }] },
        permission,
        scope,
      )
    })
    if (best) out.push({ s: { role: def.key, scope: best }, rank: SCOPE_RANK[best.type], size: def.permissions.length })
  }
  out.sort((a, b) => a.rank - b.rank || a.size - b.size)
  return out.slice(0, limit).map((x) => x.s)
}

/**
 * Explain `can(subject, permission, scope)` step by step.
 *
 * `allowed` is, by construction and by property test, identical to
 * `can({ roles: activeGrants(subject.grants, now), platformRole }, permission, scope)`.
 */
export function explainAccess(
  subject: ExplainSubject,
  permission: Permission,
  scope?: RbacScope,
  opts: { now?: Date } = {},
): AccessExplanation {
  const now = opts.now ?? new Date()
  const platform = subject.platformRole === 'owner' && READ_PERMISSIONS.includes(permission)

  const traces: GrantTrace[] = subject.grants.map((grant) => {
    const expired = !!grant.validUntil && grant.validUntil.getTime() <= now.getTime()
    const hasPermission = roleHas(grant, permission)
    const covers = grantCovers(grant, scope)
    return {
      grant,
      expired,
      hasPermission,
      covers,
      coverage: classify(grant, scope, covers),
      decisive: !expired && hasPermission && covers,
    }
  })
  const weight = (t: GrantTrace) => (t.decisive ? 0 : t.hasPermission ? (t.covers ? 1 : 2) : t.covers ? 3 : 4)
  traces.sort((a, b) => weight(a) - weight(b))

  const byGrant = traces.some((t) => t.decisive)
  const allowed = platform || byGrant
  return {
    allowed,
    via: byGrant ? 'grant' : platform ? 'platform' : null,
    permission,
    scope,
    traces,
    suggestions: allowed ? [] : suggestGrants(permission, scope, subject.side),
  }
}

// ═════════════════════════════════════════════════════════════════════════════
// Pure: posture (KPIs + risk signals)
// ═════════════════════════════════════════════════════════════════════════════

export const DAY_MS = 86_400_000
export const EXPIRING_WINDOW_DAYS = 14
export const DORMANT_DAYS = 30

export interface PostureAssignment {
  id: string
  role: RoleKey
  scopeType: ScopeType
  scopeId: string | null
  validUntil: Date | null
}
export interface PostureMember {
  userId: string
  name: string
  kind: MembershipKind
  status: string
  lastLoginAt: Date | null
  assignments: PostureAssignment[]
}

export const isExpired = (a: { validUntil: Date | null }, now: Date): boolean =>
  !!a.validUntil && a.validUntil.getTime() <= now.getTime()

/** Whole days until expiry (≥ 0) when the grant expires within `windowDays`, else null. */
export function expiresInDays(
  a: { validUntil: Date | null },
  now: Date,
  windowDays = EXPIRING_WINDOW_DAYS,
): number | null {
  if (!a.validUntil || isExpired(a, now)) return null
  const ms = a.validUntil.getTime() - now.getTime()
  if (ms > windowDays * DAY_MS) return null
  return Math.max(0, Math.ceil(ms / DAY_MS))
}

const PRIVILEGED: RoleKey[] = ['org_owner', 'org_admin']

export interface AccessKpis {
  members: number
  external: number
  privileged: number
  expiringSoon: number
  pendingRequests: number
  openReviews: number
}

export function computeAccessKpis(
  members: readonly PostureMember[],
  counts: { pendingRequests: number; openReviews: number },
  now: Date,
): AccessKpis {
  const active = members.filter((m) => m.status === 'active')
  return {
    members: active.length,
    external: active.filter((m) => m.kind !== 'internal').length,
    privileged: active.filter((m) =>
      m.assignments.some((a) => a.scopeType === 'org' && PRIVILEGED.includes(a.role) && !isExpired(a, now)),
    ).length,
    expiringSoon: active.flatMap((m) => m.assignments).filter((a) => expiresInDays(a, now) !== null).length,
    pendingRequests: counts.pendingRequests,
    openReviews: counts.openReviews,
  }
}

export type RiskKey = 'externalOrgWide' | 'externalNoExpiry' | 'dormantPublisher' | 'singlePublisher'

export interface RiskSignal {
  key: RiskKey
  severity: 'high' | 'medium' | 'low'
  /** true when the signal fires */
  flagged: boolean
  users: { userId: string; name: string }[]
  assignmentIds: string[]
}

export function computeRiskSignals(members: readonly PostureMember[], now: Date): RiskSignal[] {
  const active = members.filter((m) => m.status === 'active')
  const live = (m: PostureMember) => m.assignments.filter((a) => !isExpired(a, now))
  const holds = (a: PostureAssignment, p: Permission) => ROLE_BY_KEY[a.role]?.permissions.includes(p) ?? false

  const collect = (pred: (m: PostureMember, a: PostureAssignment) => boolean) => {
    const users: RiskSignal['users'] = []
    const ids: string[] = []
    for (const m of active) {
      const hits = live(m).filter((a) => pred(m, a))
      if (hits.length) {
        users.push({ userId: m.userId, name: m.name })
        ids.push(...hits.map((h) => h.id))
      }
    }
    return { users, assignmentIds: ids }
  }

  const extOrg = collect((m, a) => m.kind !== 'internal' && a.scopeType === 'org')
  const extNoExpiry = collect((m, a) => m.kind !== 'internal' && a.validUntil === null)
  const dormantCutoff = now.getTime() - DORMANT_DAYS * DAY_MS
  const dormant = collect(
    (m, a) => (!m.lastLoginAt || m.lastLoginAt.getTime() < dormantCutoff) && holds(a, 'passport.publish'),
  )
  const publishers = collect((_m, a) => holds(a, 'passport.publish'))

  return [
    { key: 'externalOrgWide', severity: 'high', flagged: extOrg.users.length > 0, ...extOrg },
    { key: 'externalNoExpiry', severity: 'medium', flagged: extNoExpiry.users.length > 0, ...extNoExpiry },
    { key: 'dormantPublisher', severity: 'medium', flagged: dormant.users.length > 0, ...dormant },
    { key: 'singlePublisher', severity: 'low', flagged: publishers.users.length <= 1, ...publishers },
  ]
}

// ═════════════════════════════════════════════════════════════════════════════
// DB: access requests
// ═════════════════════════════════════════════════════════════════════════════

export interface AccessRequestRow {
  id: string
  requesterUserId: string
  requesterName: string
  requesterEmail: string
  requesterKind: MembershipKind
  requesterPartyId: string | null
  role: RoleKey
  scopeType: ScopeType
  scopeId: string | null
  reason: string | null
  status: AccessRequestStatus
  decidedBy: string | null
  decidedByName: string | null
  decidedAt: Date | null
  decisionNote: string | null
  createdAt: Date
}

export async function listAccessRequests(
  tenantId: string,
  opts: { requesterUserId?: string; status?: AccessRequestStatus } = {},
): Promise<AccessRequestRow[]> {
  const filters = [eq(accessRequests.tenantId, tenantId)]
  if (opts.requesterUserId) filters.push(eq(accessRequests.requesterUserId, opts.requesterUserId))
  if (opts.status) filters.push(eq(accessRequests.status, opts.status))
  const rows = await db
    .select({
      id: accessRequests.id,
      requesterUserId: accessRequests.requesterUserId,
      requesterName: users.name,
      requesterEmail: users.email,
      requesterKind: memberships.kind,
      requesterPartyId: memberships.partyId,
      role: accessRequests.role,
      scopeType: accessRequests.scopeType,
      scopeId: accessRequests.scopeId,
      reason: accessRequests.reason,
      status: accessRequests.status,
      decidedBy: accessRequests.decidedBy,
      decidedAt: accessRequests.decidedAt,
      decisionNote: accessRequests.decisionNote,
      createdAt: accessRequests.createdAt,
    })
    .from(accessRequests)
    .innerJoin(users, eq(users.id, accessRequests.requesterUserId))
    .innerJoin(
      memberships,
      and(eq(memberships.userId, accessRequests.requesterUserId), eq(memberships.tenantId, accessRequests.tenantId)),
    )
    .where(and(...filters))
    .orderBy(desc(accessRequests.createdAt))
    .limit(200)

  const deciderIds = [...new Set(rows.map((r) => r.decidedBy).filter((x): x is string => !!x))]
  const deciders = deciderIds.length
    ? await db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, deciderIds))
    : []
  const deciderName = new Map(deciders.map((d) => [d.id, d.name]))
  return rows.map((r) => ({ ...r, decidedByName: r.decidedBy ? (deciderName.get(r.decidedBy) ?? null) : null }))
}

export async function getAccessRequest(tenantId: string, id: string): Promise<AccessRequestRow | null> {
  const all = await listAccessRequests(tenantId)
  return all.find((r) => r.id === id) ?? null
}

export async function countPendingRequests(tenantId: string): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(accessRequests)
    .where(and(eq(accessRequests.tenantId, tenantId), eq(accessRequests.status, 'pending')))
  return row?.n ?? 0
}

/** Creates a pending request; returns `duplicate` when an identical one is already pending. */
export async function createAccessRequest(input: {
  tenantId: string
  requesterUserId: string
  role: RoleKey
  scope: { type: ScopeType; id: string | null }
  reason: string | null
}): Promise<{ id: string; duplicate: boolean }> {
  const existing = await db
    .select({ id: accessRequests.id, scopeId: accessRequests.scopeId })
    .from(accessRequests)
    .where(
      and(
        eq(accessRequests.tenantId, input.tenantId),
        eq(accessRequests.requesterUserId, input.requesterUserId),
        eq(accessRequests.role, input.role),
        eq(accessRequests.scopeType, input.scope.type),
        eq(accessRequests.status, 'pending'),
      ),
    )
  const dup = existing.find((e) => (e.scopeId ?? null) === (input.scope.id ?? null))
  if (dup) return { id: dup.id, duplicate: true }
  const [row] = await db
    .insert(accessRequests)
    .values({
      tenantId: input.tenantId,
      requesterUserId: input.requesterUserId,
      role: input.role,
      scopeType: input.scope.type,
      scopeId: input.scope.id,
      reason: input.reason,
    })
    .returning({ id: accessRequests.id })
  if (!row) throw new Error('insert failed')
  return { id: row.id, duplicate: false }
}

/** Moves a pending request to its final state. Returns false if it was no longer pending. */
export async function settleAccessRequest(input: {
  tenantId: string
  id: string
  status: Exclude<AccessRequestStatus, 'pending'>
  decidedBy: string
  note: string | null
}): Promise<boolean> {
  const rows = await db
    .update(accessRequests)
    .set({ status: input.status, decidedBy: input.decidedBy, decidedAt: new Date(), decisionNote: input.note })
    .where(
      and(
        eq(accessRequests.tenantId, input.tenantId),
        eq(accessRequests.id, input.id),
        eq(accessRequests.status, 'pending'),
      ),
    )
    .returning({ id: accessRequests.id })
  return rows.length > 0
}

/**
 * May `ctx` decide (approve / reject) this request? Same rule as granting: external
 * requesters and party scopes need org-level team management; otherwise the
 * delegation rule (hold every permission of the role at that scope or above).
 * Nobody decides their own request (separation of duties).
 */
export function canDecideRequest(
  ctx: TenantCtx,
  options: ScopeOptions,
  req: Pick<AccessRequestRow, 'requesterUserId' | 'requesterKind' | 'role' | 'scopeType' | 'scopeId'>,
): boolean {
  if (req.requesterUserId === ctx.userId) return false
  if (ROLE_BY_KEY[req.role]?.side !== SIDE_FOR_KIND[req.requesterKind]) return false
  if ((req.requesterKind !== 'internal' || req.scopeType === 'party') && !hasOrgTeamManage(ctx)) return false
  return canGrant(ctx, options, req.role, { type: req.scopeType, id: req.scopeId })
}

// ═════════════════════════════════════════════════════════════════════════════
// DB: access reviews (recertification)
// ═════════════════════════════════════════════════════════════════════════════

export interface AccessReviewSummary {
  id: string
  name: string
  status: 'open' | 'closed'
  createdBy: string | null
  createdByName: string | null
  dueAt: Date | null
  closedAt: Date | null
  createdAt: Date
  total: number
  kept: number
  revoked: number
  pending: number
}

export async function listAccessReviews(tenantId: string): Promise<AccessReviewSummary[]> {
  const [reviews, stats] = await Promise.all([
    db
      .select({
        id: accessReviews.id,
        name: accessReviews.name,
        status: accessReviews.status,
        createdBy: accessReviews.createdBy,
        createdByName: users.name,
        dueAt: accessReviews.dueAt,
        closedAt: accessReviews.closedAt,
        createdAt: accessReviews.createdAt,
      })
      .from(accessReviews)
      .leftJoin(users, eq(users.id, accessReviews.createdBy))
      .where(eq(accessReviews.tenantId, tenantId))
      .orderBy(desc(accessReviews.createdAt)),
    db
      .select({
        reviewId: accessReviewItems.reviewId,
        decision: accessReviewItems.decision,
        n: sql<number>`count(*)::int`,
      })
      .from(accessReviewItems)
      .where(eq(accessReviewItems.tenantId, tenantId))
      .groupBy(accessReviewItems.reviewId, accessReviewItems.decision),
  ])
  return reviews.map((r) => {
    const mine = stats.filter((s) => s.reviewId === r.id)
    const n = (d: AccessReviewDecision) => mine.find((s) => s.decision === d)?.n ?? 0
    const kept = n('keep')
    const revoked = n('revoke')
    const pending = n('pending')
    return { ...r, total: kept + revoked + pending, kept, revoked, pending }
  })
}

export async function countOpenReviews(tenantId: string): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(accessReviews)
    .where(and(eq(accessReviews.tenantId, tenantId), eq(accessReviews.status, 'open')))
  return row?.n ?? 0
}

export interface AccessReviewItemRow {
  id: string
  roleAssignmentId: string
  userId: string
  userName: string
  userEmail: string
  kind: MembershipKind | null
  lastLoginAt: Date | null
  role: RoleKey
  scopeType: ScopeType
  scopeId: string | null
  decision: AccessReviewDecision
  decidedByName: string | null
  decidedAt: Date | null
}

export async function getAccessReview(
  tenantId: string,
  reviewId: string,
): Promise<{ review: AccessReviewSummary; items: AccessReviewItemRow[] } | null> {
  const review = (await listAccessReviews(tenantId)).find((r) => r.id === reviewId)
  if (!review) return null
  const rows = await db
    .select({
      id: accessReviewItems.id,
      roleAssignmentId: accessReviewItems.roleAssignmentId,
      userId: accessReviewItems.userId,
      userName: users.name,
      userEmail: users.email,
      kind: memberships.kind,
      lastLoginAt: users.lastLoginAt,
      role: accessReviewItems.role,
      scopeType: accessReviewItems.scopeType,
      scopeId: accessReviewItems.scopeId,
      decision: accessReviewItems.decision,
      decidedBy: accessReviewItems.decidedBy,
      decidedAt: accessReviewItems.decidedAt,
    })
    .from(accessReviewItems)
    .innerJoin(users, eq(users.id, accessReviewItems.userId))
    .leftJoin(
      memberships,
      and(eq(memberships.userId, accessReviewItems.userId), eq(memberships.tenantId, accessReviewItems.tenantId)),
    )
    .where(and(eq(accessReviewItems.tenantId, tenantId), eq(accessReviewItems.reviewId, reviewId)))
    .orderBy(asc(users.name), asc(accessReviewItems.createdAt))
  const deciderIds = [...new Set(rows.map((r) => r.decidedBy).filter((x): x is string => !!x))]
  const deciders = deciderIds.length
    ? await db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, deciderIds))
    : []
  const deciderName = new Map(deciders.map((d) => [d.id, d.name]))
  return {
    review,
    items: rows.map(({ decidedBy, ...r }) => ({
      ...r,
      decidedByName: decidedBy ? (deciderName.get(decidedBy) ?? null) : null,
    })),
  }
}

const activeAssignmentFilter = () => or(isNull(roleAssignments.validUntil), gt(roleAssignments.validUntil, new Date()))

/** Starts a campaign: snapshots every grant in force right now as a pending item. */
export async function startAccessReview(input: {
  tenantId: string
  createdBy: string
  name: string
  dueAt: Date | null
}): Promise<{ id: string; items: number }> {
  return db.transaction(async (tx) => {
    const [review] = await tx
      .insert(accessReviews)
      .values({ tenantId: input.tenantId, name: input.name, createdBy: input.createdBy, dueAt: input.dueAt })
      .returning({ id: accessReviews.id })
    if (!review) throw new Error('insert failed')
    const grants = await tx
      .select({
        id: roleAssignments.id,
        userId: roleAssignments.userId,
        role: roleAssignments.role,
        scopeType: roleAssignments.scopeType,
        scopeId: roleAssignments.scopeId,
      })
      .from(roleAssignments)
      .where(and(eq(roleAssignments.tenantId, input.tenantId), activeAssignmentFilter()))
    if (grants.length) {
      await tx.insert(accessReviewItems).values(
        grants.map((g) => ({
          tenantId: input.tenantId,
          reviewId: review.id,
          roleAssignmentId: g.id,
          userId: g.userId,
          role: g.role,
          scopeType: g.scopeType,
          scopeId: g.scopeId,
        })),
      )
    }
    return { id: review.id, items: grants.length }
  })
}

export async function getOpenReview(tenantId: string, reviewId: string) {
  const [row] = await db
    .select({ id: accessReviews.id, name: accessReviews.name })
    .from(accessReviews)
    .where(and(eq(accessReviews.tenantId, tenantId), eq(accessReviews.id, reviewId), eq(accessReviews.status, 'open')))
    .limit(1)
  return row ?? null
}

/** Records Keep / Revoke on items of an open review. Returns the ids actually updated. */
export async function decideReviewItems(input: {
  tenantId: string
  reviewId: string
  itemIds: string[]
  decision: Exclude<AccessReviewDecision, 'pending'> | 'pending'
  decidedBy: string
}): Promise<string[]> {
  if (!input.itemIds.length) return []
  const rows = await db
    .update(accessReviewItems)
    .set({
      decision: input.decision,
      decidedBy: input.decision === 'pending' ? null : input.decidedBy,
      decidedAt: input.decision === 'pending' ? null : new Date(),
    })
    .where(
      and(
        eq(accessReviewItems.tenantId, input.tenantId),
        eq(accessReviewItems.reviewId, input.reviewId),
        inArray(accessReviewItems.id, input.itemIds),
      ),
    )
    .returning({ id: accessReviewItems.id })
  return rows.map((r) => r.id)
}

export interface ClosedRevocation {
  assignmentId: string
  userId: string
  role: RoleKey
  scopeType: ScopeType
  scopeId: string | null
}

/**
 * Closes an open review and applies its revocations by expiring the grants
 * (`validUntil = now`). Never expires the last active organisation owner, and
 * never expires any owner grant when `protectOwners` is set (closer lacks `org.manage`).
 */
export async function closeAccessReview(input: {
  tenantId: string
  reviewId: string
  protectOwners?: boolean
}): Promise<{ revoked: ClosedRevocation[]; skippedLastOwner: boolean } | null> {
  return db.transaction(async (tx) => {
    const [closed] = await tx
      .update(accessReviews)
      .set({ status: 'closed', closedAt: new Date() })
      .where(
        and(
          eq(accessReviews.tenantId, input.tenantId),
          eq(accessReviews.id, input.reviewId),
          eq(accessReviews.status, 'open'),
        ),
      )
      .returning({ id: accessReviews.id })
    if (!closed) return null

    const items = await tx
      .select({ assignmentId: accessReviewItems.roleAssignmentId })
      .from(accessReviewItems)
      .where(
        and(
          eq(accessReviewItems.tenantId, input.tenantId),
          eq(accessReviewItems.reviewId, input.reviewId),
          eq(accessReviewItems.decision, 'revoke'),
        ),
      )
    if (!items.length) return { revoked: [], skippedLastOwner: false }

    const live = await tx
      .select({
        id: roleAssignments.id,
        userId: roleAssignments.userId,
        role: roleAssignments.role,
        scopeType: roleAssignments.scopeType,
        scopeId: roleAssignments.scopeId,
      })
      .from(roleAssignments)
      .where(and(eq(roleAssignments.tenantId, input.tenantId), activeAssignmentFilter()))
    const toRevoke = new Set(items.map((i) => i.assignmentId))
    const owners = live.filter((a) => a.role === 'org_owner' && a.scopeType === 'org')
    const ownersLeft = owners.filter((o) => !toRevoke.has(o.id)).length
    const skippedLastOwner = ownersLeft === 0 && owners.some((o) => toRevoke.has(o.id))
    const targets = live.filter(
      (a) =>
        toRevoke.has(a.id) &&
        !((skippedLastOwner || input.protectOwners) && a.role === 'org_owner' && a.scopeType === 'org'),
    )
    if (targets.length) {
      await tx
        .update(roleAssignments)
        .set({ validUntil: new Date() })
        .where(
          and(
            eq(roleAssignments.tenantId, input.tenantId),
            inArray(
              roleAssignments.id,
              targets.map((t) => t.id),
            ),
          ),
        )
    }
    return {
      revoked: targets.map((t) => ({
        assignmentId: t.id,
        userId: t.userId,
        role: t.role,
        scopeType: t.scopeType,
        scopeId: t.scopeId,
      })),
      skippedLastOwner,
    }
  })
}

// ═════════════════════════════════════════════════════════════════════════════
// DB: grant expiry
// ═════════════════════════════════════════════════════════════════════════════

/** Sets (or clears) a grant's expiry. `validUntil <= now` revokes it without deleting the row. */
export async function setAssignmentExpiry(
  tenantId: string,
  assignmentIds: string[],
  validUntil: Date | null,
): Promise<string[]> {
  if (!assignmentIds.length) return []
  const rows = await db
    .update(roleAssignments)
    .set({ validUntil })
    .where(and(eq(roleAssignments.tenantId, tenantId), inArray(roleAssignments.id, assignmentIds)))
    .returning({ id: roleAssignments.id })
  return rows.map((r) => r.id)
}

export async function countActiveOrgOwners(tenantId: string): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(roleAssignments)
    .where(
      and(
        eq(roleAssignments.tenantId, tenantId),
        eq(roleAssignments.role, 'org_owner'),
        eq(roleAssignments.scopeType, 'org'),
        activeAssignmentFilter(),
      ),
    )
  return row?.n ?? 0
}

/** Org-owner grants other than `excludeAssignmentId` that are in force and have no expiry. */
export async function countOtherPermanentOrgOwners(tenantId: string, excludeAssignmentId: string): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(roleAssignments)
    .where(
      and(
        eq(roleAssignments.tenantId, tenantId),
        eq(roleAssignments.role, 'org_owner'),
        eq(roleAssignments.scopeType, 'org'),
        isNull(roleAssignments.validUntil),
        ne(roleAssignments.id, excludeAssignmentId),
      ),
    )
  return row?.n ?? 0
}

/** Platform role of a tenant member (for the explainer — platform owners may read everything). */
export async function getMemberPlatformRole(tenantId: string, userId: string): Promise<'owner' | 'partner' | null> {
  const [row] = await db
    .select({ platformRole: users.platformRole })
    .from(users)
    .innerJoin(memberships, and(eq(memberships.userId, users.id), eq(memberships.tenantId, tenantId)))
    .where(eq(users.id, userId))
    .limit(1)
  return row?.platformRole === 'owner' || row?.platformRole === 'partner' ? row.platformRole : null
}

/** Most recently published passport of the tenant — target of the "preview as …" links. */
export async function latestPublishedPassport(tenantId: string): Promise<{ upi: string } | null> {
  const [row] = await db
    .select({ upi: passports.upi })
    .from(passports)
    .where(and(eq(passports.tenantId, tenantId), eq(passports.state, 'published')))
    .orderBy(desc(passports.publishedAt))
    .limit(1)
  return row ?? null
}

/** Re-export so callers can filter grant lists the same way session.ts does. */
export { activeGrants }
