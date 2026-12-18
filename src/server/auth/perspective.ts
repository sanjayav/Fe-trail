'use server'

/**
 * "View as" (perspective) for demo workspaces.
 *
 * A real org_owner / org_admin of a SANDBOX or PILOT tenant may look at the app
 * as one of that tenant's sample personas (supplier admin, sub-supplier, lab,
 * EU importer, product admin, reviewer). The perspective lives in the signed
 * `ft_view_as` cookie (2 h); session.ts re-validates every rule on every request
 * (checkPerspective) and falls back to the real user when any rule fails, so
 * impersonating a non-sample user, or switching inside a customer tenant, is
 * impossible.
 *
 * Every export here is a Server Function reachable from the client, so none of
 * them trusts its arguments: listPersonas() only uses `ctx.tenantId` as a hint
 * and re-derives the caller from the session cookie.
 *
 *   switchPerspectiveAction(personaUserId) → { ok: true, home } · throws on refusal
 *   exitPerspectiveAction()                → { ok: true, home } · never throws
 *   listPersonas(ctx)                      → personas the real user may switch to ([] otherwise)
 *   getPerspective()                       → the active perspective, or null
 */
import { and, eq, inArray, isNull, gt, or } from 'drizzle-orm'
import { cookies } from 'next/headers'
import { db } from '@/server/db/client'
import {
  memberships,
  parties,
  roleAssignments,
  tenants,
  users,
  type MembershipKind,
  type RoleKey,
} from '@/server/db/schema'
import { appendAudit } from '@/server/services/audit'
import {
  VIEW_AS_COOKIE,
  checkPerspective,
  getRealSession,
  getSession,
  isWorkspaceExpired,
  signViewAsToken,
  verifyViewAsToken,
  viewAsCookieOptions,
  type TenantCtx,
} from './session'

export interface PersonaOption {
  userId: string
  name: string
  email: string
  roleKey: RoleKey
  membershipKind: MembershipKind
  partyName: string | null
}

export interface PerspectiveInfo {
  realUserId: string
  realName: string
  personaName: string
}

/** Most telling role first when a persona holds several grants. */
const ROLE_PRIORITY: RoleKey[] = [
  'supplier_admin',
  'supplier_contributor',
  'lab',
  'verifier',
  'customer_viewer',
  'product_admin',
  'reviewer',
  'publisher',
  'compliance_manager',
  'data_steward',
  'step_owner',
  'contributor',
  'brand_manager',
  'auditor',
  'org_admin',
  'org_owner',
]

/** The tenant the real user administers and may "view as" in, or null. */
async function switchableTenant(realUserId: string, preferredTenantId: string | null): Promise<string | null> {
  const now = new Date()
  const rows = await db
    .select({ tenantId: tenants.id, kind: tenants.kind, status: tenants.status, expiresAt: tenants.expiresAt })
    .from(roleAssignments)
    .innerJoin(tenants, eq(tenants.id, roleAssignments.tenantId))
    .innerJoin(
      memberships,
      and(
        eq(memberships.tenantId, roleAssignments.tenantId),
        eq(memberships.userId, roleAssignments.userId),
        eq(memberships.kind, 'internal'),
        eq(memberships.status, 'active'),
      ),
    )
    .where(
      and(
        eq(roleAssignments.userId, realUserId),
        inArray(roleAssignments.role, ['org_owner', 'org_admin']),
        eq(roleAssignments.scopeType, 'org'),
        eq(roleAssignments.isSample, false),
        or(isNull(roleAssignments.validUntil), gt(roleAssignments.validUntil, now)),
        inArray(tenants.kind, ['sandbox', 'pilot']),
      ),
    )
  const eligible = rows.filter((r) => r.status !== 'suspended' && !isWorkspaceExpired(r, now.getTime()))
  if (!eligible.length) return null
  if (preferredTenantId) return eligible.find((r) => r.tenantId === preferredTenantId)?.tenantId ?? null
  // Without a hint, prefer the tenant chosen by the tenant cookie, else the first one.
  const cookieTenant = (await cookies()).get('ft_tenant')?.value
  return (eligible.find((r) => r.tenantId === cookieTenant) ?? eligible[0]!).tenantId
}

async function personasOf(tenantId: string): Promise<PersonaOption[]> {
  const rows = await db
    .select({
      userId: users.id,
      name: users.name,
      email: users.email,
      kind: memberships.kind,
      partyName: parties.name,
      role: roleAssignments.role,
    })
    .from(users)
    .innerJoin(
      memberships,
      and(eq(memberships.userId, users.id), eq(memberships.tenantId, tenantId), eq(memberships.status, 'active')),
    )
    .leftJoin(parties, and(eq(parties.id, memberships.partyId), eq(parties.tenantId, tenantId)))
    .leftJoin(roleAssignments, and(eq(roleAssignments.userId, users.id), eq(roleAssignments.tenantId, tenantId)))
    .where(eq(users.isSample, true))
  const byUser = new Map<string, PersonaOption & { rank: number }>()
  for (const r of rows) {
    const rank = r.role ? ROLE_PRIORITY.indexOf(r.role) : 99
    const cur = byUser.get(r.userId)
    if (cur && cur.rank <= (rank < 0 ? 98 : rank)) continue
    byUser.set(r.userId, {
      userId: r.userId,
      name: r.name,
      email: r.email,
      roleKey: r.role ?? (r.kind === 'internal' ? 'contributor' : 'supplier_contributor'),
      membershipKind: r.kind,
      partyName: r.partyName ?? null,
      rank: rank < 0 ? 98 : rank,
    })
  }
  const order: MembershipKind[] = ['internal', 'supplier', 'third_party', 'customer']
  return [...byUser.values()]
    .sort((a, b) => order.indexOf(a.membershipKind) - order.indexOf(b.membershipKind) || a.rank - b.rank)
    .map(({ rank: _rank, ...p }) => p)
}

/**
 * Sample personas of the context's tenant that the signed-in (real) user may
 * switch to. Empty unless the real user is org_owner / org_admin of that tenant
 * and it is an unexpired sandbox or pilot.
 */
export async function listPersonas(ctx: Pick<TenantCtx, 'tenantId'>): Promise<PersonaOption[]> {
  const real = await getRealSession()
  if (!real || typeof ctx?.tenantId !== 'string') return []
  const tenantId = await switchableTenant(real.userId, ctx.tenantId)
  if (!tenantId) return []
  return personasOf(tenantId)
}

/** The active "view as" perspective for this request, or null. */
export async function getPerspective(): Promise<PerspectiveInfo | null> {
  const s = await getSession()
  if (!s?.actingAs) return null
  return { realUserId: s.actingAs.realUserId, realName: s.actingAs.realName, personaName: s.name }
}

/**
 * Start viewing the app as `personaUserId`. Resolves with the persona's home
 * (`/console` or `/portal`) — the caller navigates there. Throws when any rule fails.
 */
export async function switchPerspectiveAction(personaUserId: string): Promise<{ ok: true; home: string }> {
  const real = await getRealSession()
  if (!real) throw new Error('unauthenticated')
  if (typeof personaUserId !== 'string') throw new Error('forbidden')

  // The tenant: the current perspective's tenant if one is active, else the one the user administers.
  const jar = await cookies()
  const current = await verifyViewAsToken(jar.get(VIEW_AS_COOKIE)?.value)
  const tenantId = await switchableTenant(
    real.userId,
    current && current.realUserId === real.userId ? current.tenantId : null,
  )
  if (!tenantId) throw new Error('forbidden')
  const ok = await checkPerspective(real.userId, personaUserId, tenantId)
  if (!ok) throw new Error('forbidden')

  const [m] = await db
    .select({ kind: memberships.kind })
    .from(memberships)
    .where(and(eq(memberships.tenantId, tenantId), eq(memberships.userId, personaUserId)))
    .limit(1)

  jar.set(
    VIEW_AS_COOKIE,
    await signViewAsToken({ realUserId: real.userId, personaUserId, tenantId }),
    viewAsCookieOptions(),
  )
  await appendAudit({
    tenantId,
    actorUserId: real.userId,
    action: 'perspective.switched',
    entityType: 'user',
    entityId: personaUserId,
    data: { persona: ok.persona.name, email: ok.persona.email, membershipKind: m?.kind ?? null },
  })
  return { ok: true, home: m?.kind === 'internal' ? '/console' : '/portal' }
}

/** Stop viewing as a persona (no-op when none is active). Resolves with `/console`. */
export async function exitPerspectiveAction(): Promise<{ ok: true; home: string }> {
  const jar = await cookies()
  const claims = await verifyViewAsToken(jar.get(VIEW_AS_COOKIE)?.value)
  jar.delete(VIEW_AS_COOKIE)
  const real = await getRealSession()
  if (claims && real && claims.realUserId === real.userId) {
    await appendAudit({
      tenantId: claims.tenantId,
      actorUserId: real.userId,
      action: 'perspective.exited',
      entityType: 'user',
      entityId: claims.personaUserId,
      data: null,
    })
  }
  return { ok: true, home: '/console' }
}
