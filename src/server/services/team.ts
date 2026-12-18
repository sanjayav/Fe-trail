/**
 * Team & roles service — members, scoped role assignments, invitations and the
 * delegation rule. Every query is filtered by the caller's tenantId.
 *
 * Delegation rule (plan §3.1): a granter may only grant a role at a scope if
 * they themselves hold every permission of that role at that scope (or above).
 * Holding `team.manage` at org scope lifts the restriction.
 */
import 'server-only'
import { and, asc, desc, eq, gt, isNull } from 'drizzle-orm'
import { db } from '@/server/db/client'
import {
  invitations,
  memberships,
  parties,
  passports,
  processMaps,
  processSteps,
  products,
  roleAssignments,
  users,
  type MasterdataArea,
  type MembershipKind,
  type PartyKind,
  type RoleKey,
  type ScopeType,
} from '@/server/db/schema'
import { ROLE_BY_KEY, type Permission, type RoleDef } from '@/domain/roles'
import { can } from '@/server/auth/rbac'
import type { TenantCtx } from '@/server/auth/session'
import { SIDE_FOR_KIND, grantKey } from '@/app/console/team/_components/types'

export const MASTERDATA_AREAS: MasterdataArea[] = ['sites', 'materials', 'suppliers', 'certificates', 'factors']

/** Which role side a membership kind may hold (shared with the client pickers). */
export { SIDE_FOR_KIND, grantKey }

// ─── Scope options (the things a role can be granted on) ────────────────────

export interface ScopeOptions {
  products: { id: string; name: string; nameZh: string | null }[]
  steps: { id: string; productId: string; name: string; nameZh: string | null; position: number; active: boolean }[]
  parties: { id: string; name: string; nameZh: string | null; kind: PartyKind; tier: number }[]
  passports: { id: string; upi: string; productId: string }[]
  areas: MasterdataArea[]
}

export async function getScopeOptions(tenantId: string): Promise<ScopeOptions> {
  const [prodRows, stepRows, partyRows, passportRows] = await Promise.all([
    db
      .select({ id: products.id, name: products.name, nameZh: products.nameZh })
      .from(products)
      .where(eq(products.tenantId, tenantId))
      .orderBy(asc(products.name)),
    db
      .select({
        id: processSteps.id,
        productId: processMaps.productId,
        name: processSteps.name,
        nameZh: processSteps.nameZh,
        position: processSteps.position,
        mapStatus: processMaps.status,
      })
      .from(processSteps)
      .innerJoin(processMaps, eq(processMaps.id, processSteps.mapId))
      .where(and(eq(processSteps.tenantId, tenantId), eq(processMaps.tenantId, tenantId)))
      .orderBy(asc(processSteps.position)),
    db
      .select({ id: parties.id, name: parties.name, nameZh: parties.nameZh, kind: parties.kind, tier: parties.tier })
      .from(parties)
      .where(eq(parties.tenantId, tenantId))
      .orderBy(asc(parties.tier), asc(parties.name)),
    db
      .select({ id: passports.id, upi: passports.upi, productId: passports.productId })
      .from(passports)
      .where(eq(passports.tenantId, tenantId))
      .orderBy(desc(passports.createdAt)),
  ])
  return {
    products: prodRows,
    steps: stepRows.map(({ mapStatus, ...s }) => ({ ...s, active: mapStatus === 'active' })),
    parties: partyRows,
    passports: passportRows,
    areas: MASTERDATA_AREAS,
  }
}

export interface Scope {
  type: ScopeType
  id: string | null
}

/** Check that the scope target exists in this tenant and return the product it belongs to (if any). */
export function resolveScope(options: ScopeOptions, scope: Scope): { valid: boolean; productId: string | null } {
  switch (scope.type) {
    case 'org':
      return { valid: scope.id === null, productId: null }
    case 'product':
      return { valid: options.products.some((p) => p.id === scope.id), productId: scope.id }
    case 'masterdata':
      return { valid: options.areas.some((a) => a === scope.id), productId: null }
    case 'step': {
      const step = options.steps.find((s) => s.id === scope.id)
      return { valid: !!step, productId: step?.productId ?? null }
    }
    case 'party':
      return { valid: options.parties.some((p) => p.id === scope.id), productId: null }
    case 'passport': {
      const pp = options.passports.find((p) => p.id === scope.id)
      return { valid: !!pp, productId: pp?.productId ?? null }
    }
  }
}

// ─── Delegation rule ─────────────────────────────────────────────────────────

/** True when the caller holds `team.manage` through an org-scoped role (the delegation override). */
export function hasOrgTeamManage(ctx: TenantCtx): boolean {
  return ctx.roles.some((r) => r.scopeType === 'org' && ROLE_BY_KEY[r.role]?.permissions.includes('team.manage'))
}

/**
 * Does the granter hold `perm` at `scope` or an enclosing scope? Stricter than
 * `can()`, which (deliberately, for reads) lets a step grant "cover" its product:
 * for delegation only org → product → step/passport inheritance counts.
 */
function holdsAtOrAbove(ctx: TenantCtx, perm: Permission, scope: Scope, productId: string | null): boolean {
  return ctx.roles.some((g) => {
    if (!ROLE_BY_KEY[g.role]?.permissions.includes(perm)) return false
    if (g.scopeType === 'org') return true
    if (scope.type === 'org') return false
    if (g.scopeType === scope.type && g.scopeId === scope.id) return true
    return (
      (scope.type === 'step' || scope.type === 'passport') &&
      g.scopeType === 'product' &&
      productId !== null &&
      g.scopeId === productId
    )
  })
}

/**
 * Can `ctx` grant `role` at `scope`? Every permission of the role must be held by
 * the granter at that scope or an enclosing one (checked with `can()` and the
 * strict inheritance rule above). Org-scoped `team.manage` lifts the restriction,
 * except for `org_owner`, which only holders of `org.manage` (owners) may grant or
 * revoke — otherwise an org_admin could promote themselves (or approve a request) to owner.
 */
export function canGrant(ctx: TenantCtx, options: ScopeOptions, role: RoleKey, scope: Scope): boolean {
  const def = ROLE_BY_KEY[role]
  if (!def || !def.scopes.includes(scope.type)) return false
  const resolved = resolveScope(options, scope)
  if (!resolved.valid) return false
  if (role === 'org_owner' && !can(ctx, 'org.manage', { type: 'org' })) return false
  if (hasOrgTeamManage(ctx)) return true
  return def.permissions.every(
    (perm) =>
      can(ctx, perm, { type: scope.type, id: scope.id, productId: resolved.productId }) &&
      holdsAtOrAbove(ctx, perm, scope, resolved.productId),
  )
}

/** Pre-computes every (role, scope) pair the caller may grant — handed to the client pickers. */
export function grantableKeys(
  ctx: TenantCtx,
  options: ScopeOptions,
  roles: RoleDef[],
): { all: boolean; keys: string[] } {
  if (hasOrgTeamManage(ctx)) return { all: true, keys: [] }
  const keys: string[] = []
  for (const def of roles) {
    for (const scopeType of def.scopes) {
      const ids: (string | null)[] =
        scopeType === 'org'
          ? [null]
          : scopeType === 'product'
            ? options.products.map((p) => p.id)
            : scopeType === 'masterdata'
              ? options.areas
              : scopeType === 'step'
                ? options.steps.map((s) => s.id)
                : scopeType === 'party'
                  ? options.parties.map((p) => p.id)
                  : options.passports.map((p) => p.id)
      for (const id of ids) {
        if (canGrant(ctx, options, def.key, { type: scopeType, id })) keys.push(grantKey(def.key, scopeType, id))
      }
    }
  }
  return { all: false, keys }
}

// ─── Members ────────────────────────────────────────────────────────────────

export interface MemberAssignment {
  id: string
  role: RoleKey
  scopeType: ScopeType
  scopeId: string | null
  validUntil: Date | null
  grantedBy: string | null
  grantedByName: string | null
  createdAt: Date
}

export interface Member {
  membershipId: string
  userId: string
  name: string
  email: string
  title: string | null
  kind: MembershipKind
  partyId: string | null
  status: string
  lastLoginAt: Date | null
  joinedAt: Date
  assignments: MemberAssignment[]
}

export async function listMembers(tenantId: string): Promise<Member[]> {
  const [rows, assignments, granters] = await Promise.all([
    db
      .select({
        membershipId: memberships.id,
        userId: users.id,
        name: users.name,
        email: users.email,
        title: users.title,
        kind: memberships.kind,
        partyId: memberships.partyId,
        status: memberships.status,
        lastLoginAt: users.lastLoginAt,
        joinedAt: memberships.createdAt,
      })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(eq(memberships.tenantId, tenantId))
      .orderBy(asc(users.name)),
    db
      .select()
      .from(roleAssignments)
      .where(eq(roleAssignments.tenantId, tenantId))
      .orderBy(asc(roleAssignments.createdAt)),
    db
      .select({ id: users.id, name: users.name })
      .from(users)
      .innerJoin(memberships, eq(memberships.userId, users.id))
      .where(eq(memberships.tenantId, tenantId)),
  ])
  const granterName = new Map(granters.map((g) => [g.id, g.name]))
  const byUser = new Map<string, MemberAssignment[]>()
  for (const a of assignments) {
    const list = byUser.get(a.userId) ?? []
    list.push({
      id: a.id,
      role: a.role,
      scopeType: a.scopeType,
      scopeId: a.scopeId,
      validUntil: a.validUntil,
      grantedBy: a.grantedBy,
      grantedByName: a.grantedBy ? (granterName.get(a.grantedBy) ?? null) : null,
      createdAt: a.createdAt,
    })
    byUser.set(a.userId, list)
  }
  return rows.map((r) => ({ ...r, assignments: byUser.get(r.userId) ?? [] }))
}

export async function getMember(tenantId: string, userId: string): Promise<Member | null> {
  const all = await listMembers(tenantId)
  return all.find((m) => m.userId === userId) ?? null
}

// ─── Grants ──────────────────────────────────────────────────────────────────

export async function insertAssignment(input: {
  tenantId: string
  userId: string
  role: RoleKey
  scope: Scope
  grantedBy: string
  validUntil: Date | null
}): Promise<{ id: string; duplicate: boolean }> {
  const existing = await db
    .select({ id: roleAssignments.id, scopeId: roleAssignments.scopeId, validUntil: roleAssignments.validUntil })
    .from(roleAssignments)
    .where(
      and(
        eq(roleAssignments.tenantId, input.tenantId),
        eq(roleAssignments.userId, input.userId),
        eq(roleAssignments.role, input.role),
        eq(roleAssignments.scopeType, input.scope.type),
      ),
    )
  const dup = existing.find((e) => (e.scopeId ?? null) === (input.scope.id ?? null))
  if (dup) {
    const expired = dup.validUntil !== null && dup.validUntil.getTime() <= Date.now()
    if (!expired) return { id: dup.id, duplicate: true }
    // An expired grant (e.g. revoked by an access review) is re-activated, not reported as "already held".
    await db
      .update(roleAssignments)
      .set({ validUntil: input.validUntil, grantedBy: input.grantedBy })
      .where(and(eq(roleAssignments.tenantId, input.tenantId), eq(roleAssignments.id, dup.id)))
    return { id: dup.id, duplicate: false }
  }
  const [row] = await db
    .insert(roleAssignments)
    .values({
      tenantId: input.tenantId,
      userId: input.userId,
      role: input.role,
      scopeType: input.scope.type,
      scopeId: input.scope.id,
      grantedBy: input.grantedBy,
      validUntil: input.validUntil,
    })
    .returning({ id: roleAssignments.id })
  if (!row) throw new Error('insert failed')
  return { id: row.id, duplicate: false }
}

export async function getAssignment(tenantId: string, assignmentId: string) {
  const [row] = await db
    .select()
    .from(roleAssignments)
    .where(and(eq(roleAssignments.tenantId, tenantId), eq(roleAssignments.id, assignmentId)))
    .limit(1)
  return row ?? null
}

export async function countOrgOwners(tenantId: string): Promise<number> {
  const rows = await db
    .select({ id: roleAssignments.id })
    .from(roleAssignments)
    .where(
      and(
        eq(roleAssignments.tenantId, tenantId),
        eq(roleAssignments.role, 'org_owner'),
        eq(roleAssignments.scopeType, 'org'),
      ),
    )
  return rows.length
}

export async function deleteAssignment(tenantId: string, assignmentId: string): Promise<boolean> {
  const rows = await db
    .delete(roleAssignments)
    .where(and(eq(roleAssignments.tenantId, tenantId), eq(roleAssignments.id, assignmentId)))
    .returning({ id: roleAssignments.id })
  return rows.length > 0
}

// ─── Invitations ─────────────────────────────────────────────────────────────

export interface PendingInvitation {
  id: string
  email: string
  name: string | null
  role: RoleKey
  scopeType: ScopeType
  scopeId: string | null
  partyId: string | null
  kind: MembershipKind
  locale: 'en' | 'zh-CN'
  invitedBy: string | null
  invitedByName: string | null
  expiresAt: Date
  createdAt: Date
}

export async function listPendingInvitations(tenantId: string): Promise<PendingInvitation[]> {
  const rows = await db
    .select({
      id: invitations.id,
      email: invitations.email,
      name: invitations.name,
      role: invitations.role,
      scopeType: invitations.scopeType,
      scopeId: invitations.scopeId,
      partyId: invitations.partyId,
      kind: invitations.kind,
      locale: invitations.locale,
      invitedBy: invitations.invitedBy,
      invitedByName: users.name,
      expiresAt: invitations.expiresAt,
      createdAt: invitations.createdAt,
    })
    .from(invitations)
    .leftJoin(users, eq(users.id, invitations.invitedBy))
    .where(
      and(eq(invitations.tenantId, tenantId), isNull(invitations.acceptedAt), gt(invitations.expiresAt, new Date())),
    )
    .orderBy(desc(invitations.createdAt))
  return rows
}

export async function getPendingInvitation(tenantId: string, id: string): Promise<PendingInvitation | null> {
  const all = await listPendingInvitations(tenantId)
  return all.find((i) => i.id === id) ?? null
}

/** Revoking an invitation = expiring it now (the row stays for the record). */
export async function expireInvitation(tenantId: string, id: string): Promise<boolean> {
  const rows = await db
    .update(invitations)
    .set({ expiresAt: new Date() })
    .where(and(eq(invitations.tenantId, tenantId), eq(invitations.id, id), isNull(invitations.acceptedAt)))
    .returning({ id: invitations.id })
  return rows.length > 0
}

export async function findMemberByEmail(tenantId: string, email: string): Promise<{ userId: string } | null> {
  const [row] = await db
    .select({ userId: users.id })
    .from(users)
    .innerJoin(memberships, eq(memberships.userId, users.id))
    .where(and(eq(memberships.tenantId, tenantId), eq(users.email, email)))
    .limit(1)
  return row ?? null
}
