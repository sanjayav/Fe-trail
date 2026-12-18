/**
 * Session + tenant context (CONVENTIONS contract).
 *
 *  - Cookie `ft_session`: jose HS256 JWT `{ sub: userId }`, httpOnly, sameSite=lax,
 *    secure in production, 7 days.
 *  - Everything is memoised per request with React `cache()`.
 *  - When a user belongs to several tenants, `ft_tenant` picks the active one.
 */
import 'server-only'
import { and, eq, gt, inArray, isNull, or } from 'drizzle-orm'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { cache } from 'react'
import { db } from '@/server/db/client'
import {
  memberships,
  parties,
  passports,
  processMaps,
  processSteps,
  roleAssignments,
  tenants,
  users,
  type RoleKey,
  type ScopeType,
} from '@/server/db/schema'
import { SESSION_COOKIE, TENANT_COOKIE, sessionCookieOptions, signSessionToken, verifySessionToken } from './jwt'

export { SESSION_COOKIE, TENANT_COOKIE }

export interface SessionUser {
  userId: string
  email: string
  name: string
  locale: 'en' | 'zh-CN'
  platformRole: 'owner' | 'partner' | null
}

export interface RoleGrant {
  role: RoleKey
  scopeType: ScopeType
  scopeId: string | null
  /** product the grant sits under (product / step / passport scopes), resolved at load time */
  productId?: string | null
}

export interface TenantCtx extends SessionUser {
  tenantId: string
  tenant: {
    id: string
    slug: string
    name: string
    nameZh: string | null
    plan: 'trial' | 'full'
    trialEndsAt: Date | null
    bpnl: string | null
    uscc: string | null
    limits: { products: number; passports: number; suppliers: number } | null
  }
  membership: { kind: 'internal' | 'supplier' | 'third_party' | 'customer'; partyId: string | null }
  roles: RoleGrant[]
}

// ─── Cookie writers (server actions / route handlers only) ──────────────────
export async function setSessionCookie(userId: string): Promise<void> {
  const token = await signSessionToken(userId)
  ;(await cookies()).set(SESSION_COOKIE, token, sessionCookieOptions())
}

export async function clearSessionCookie(): Promise<void> {
  const jar = await cookies()
  jar.delete(SESSION_COOKIE)
  jar.delete(TENANT_COOKIE)
}

// ─── Loaders (memoised per request) ──────────────────────────────────────────
const loadSession = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value
  const userId = await verifySessionToken(token)
  if (!userId) return null
  const [u] = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      locale: users.locale,
      platformRole: users.platformRole,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1)
  if (!u) return null
  return {
    userId: u.id,
    email: u.email,
    name: u.name,
    locale: u.locale === 'en' ? 'en' : 'zh-CN',
    platformRole: u.platformRole === 'owner' || u.platformRole === 'partner' ? u.platformRole : null,
  }
})

const loadMemberships = cache(async (userId: string) => {
  return db
    .select({
      tenantId: memberships.tenantId,
      kind: memberships.kind,
      partyId: memberships.partyId,
      createdAt: memberships.createdAt,
      tenant: {
        id: tenants.id,
        slug: tenants.slug,
        name: tenants.name,
        nameZh: tenants.nameZh,
        plan: tenants.plan,
        trialEndsAt: tenants.trialEndsAt,
        bpnl: tenants.bpnl,
        uscc: tenants.uscc,
        limits: tenants.limits,
        status: tenants.status,
      },
      partyStatus: parties.status,
    })
    .from(memberships)
    .innerJoin(tenants, eq(tenants.id, memberships.tenantId))
    .leftJoin(parties, eq(parties.id, memberships.partyId))
    .where(and(eq(memberships.userId, userId), eq(memberships.status, 'active')))
    .orderBy(memberships.createdAt)
})

const loadRoles = cache(async (tenantId: string, userId: string): Promise<RoleGrant[]> => {
  const rows = await db
    .select({ role: roleAssignments.role, scopeType: roleAssignments.scopeType, scopeId: roleAssignments.scopeId })
    .from(roleAssignments)
    .where(
      and(
        eq(roleAssignments.tenantId, tenantId),
        eq(roleAssignments.userId, userId),
        or(isNull(roleAssignments.validUntil), gt(roleAssignments.validUntil, new Date())),
      ),
    )

  // Resolve step / passport grants to their product so `can()` stays synchronous.
  const uuid = /^[0-9a-f-]{36}$/i
  const stepIds = rows.filter((r) => r.scopeType === 'step' && r.scopeId && uuid.test(r.scopeId)).map((r) => r.scopeId!)
  const passportIds = rows
    .filter((r) => r.scopeType === 'passport' && r.scopeId && uuid.test(r.scopeId))
    .map((r) => r.scopeId!)
  const stepProduct = new Map<string, string>()
  const passportProduct = new Map<string, string>()
  if (stepIds.length) {
    const s = await db
      .select({ id: processSteps.id, productId: processMaps.productId })
      .from(processSteps)
      .innerJoin(processMaps, eq(processMaps.id, processSteps.mapId))
      .where(and(eq(processSteps.tenantId, tenantId), inArray(processSteps.id, stepIds)))
    for (const r of s) stepProduct.set(r.id, r.productId)
  }
  if (passportIds.length) {
    const p = await db
      .select({ id: passports.id, productId: passports.productId })
      .from(passports)
      .where(and(eq(passports.tenantId, tenantId), inArray(passports.id, passportIds)))
    for (const r of p) passportProduct.set(r.id, r.productId)
  }
  return rows.map((r) => ({
    role: r.role,
    scopeType: r.scopeType,
    scopeId: r.scopeId,
    productId:
      r.scopeType === 'product'
        ? r.scopeId
        : r.scopeType === 'step'
          ? (stepProduct.get(r.scopeId ?? '') ?? null)
          : r.scopeType === 'passport'
            ? (passportProduct.get(r.scopeId ?? '') ?? null)
            : null,
  }))
})

type MembershipRow = Awaited<ReturnType<typeof loadMemberships>>[number]
type KindFilter = 'internal' | 'external' | 'any'

function matchesKind(m: MembershipRow, kind: KindFilter): boolean {
  if (kind === 'any') return true
  return kind === 'internal' ? m.kind === 'internal' : m.kind !== 'internal'
}

async function buildCtx(user: SessionUser, kind: KindFilter): Promise<TenantCtx | null> {
  // A suspended tenant, or a suspended supplier/third party, loses access immediately.
  const all = (await loadMemberships(user.userId)).filter(
    (m) => m.tenant.status !== 'suspended' && m.partyStatus !== 'suspended',
  )
  const candidates = all.filter((m) => matchesKind(m, kind))
  if (!candidates.length) return null
  let chosen: MembershipRow | undefined
  if (candidates.length > 1) {
    const preferred = (await cookies()).get(TENANT_COOKIE)?.value
    chosen = candidates.find((m) => m.tenantId === preferred)
  }
  chosen ??= candidates.find((m) => m.kind === 'internal') ?? candidates[0]!
  const roles = await loadRoles(chosen.tenantId, user.userId)
  const t = chosen.tenant
  return {
    ...user,
    tenantId: chosen.tenantId,
    tenant: {
      id: t.id,
      slug: t.slug,
      name: t.name,
      nameZh: t.nameZh,
      plan: t.plan === 'full' ? 'full' : 'trial',
      trialEndsAt: t.trialEndsAt,
      bpnl: t.bpnl,
      uscc: t.uscc,
      limits: t.limits ?? null,
    },
    membership: { kind: chosen.kind, partyId: chosen.partyId },
    roles,
  }
}

// ─── Public API ──────────────────────────────────────────────────────────────
export async function getSession(): Promise<SessionUser | null> {
  return loadSession()
}

export async function requireSession(): Promise<SessionUser> {
  const s = await loadSession()
  if (!s) redirect('/login')
  return s
}

/** Where a signed-in user belongs: /admin (platform staff), /console (internal) or /portal (external). */
export async function homePathFor(user: SessionUser): Promise<'/admin' | '/console' | '/portal' | null> {
  if (user.platformRole) return '/admin'
  const ms = await loadMemberships(user.userId)
  if (ms.some((m) => m.kind === 'internal')) return '/console'
  if (ms.length) return '/portal'
  return null
}

/** Internal (producer) members only. External users → /portal; platform staff without a membership → /admin. */
export async function requireTenant(): Promise<TenantCtx> {
  const user = await requireSession()
  const ctx = await buildCtx(user, 'internal')
  if (ctx) return ctx
  if (user.platformRole) redirect('/admin')
  const external = await buildCtx(user, 'external')
  if (external) redirect('/portal')
  redirect('/login?error=no_access')
}

/** External members (supplier / third_party / customer). Internal users → /console. */
export async function requirePortal(): Promise<TenantCtx> {
  const user = await requireSession()
  const ctx = await buildCtx(user, 'external')
  if (ctx) return ctx
  const internal = await buildCtx(user, 'internal')
  if (internal) redirect('/console')
  if (user.platformRole) redirect('/admin')
  redirect('/login?error=no_access')
}

/** Aeiforo (owner) or SmartESG (partner) staff. */
export async function requirePlatform(): Promise<SessionUser> {
  const user = await requireSession()
  if (!user.platformRole) redirect((await homePathFor(user)) ?? '/login')
  return user
}

/**
 * Like requireTenant / requirePortal but returns null instead of redirecting.
 * Default `internal`; pass `'external'` or `'any'` for portal / public pages.
 */
export async function getTenantCtx(kind: KindFilter = 'internal'): Promise<TenantCtx | null> {
  const user = await loadSession()
  if (!user) return null
  return buildCtx(user, kind)
}
