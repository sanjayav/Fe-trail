/**
 * Session + tenant context (CONVENTIONS contract).
 *
 *  - Cookie `ft_session`: jose HS256 JWT `{ sub: userId }`, httpOnly, sameSite=lax,
 *    secure in production, 7 days.
 *  - Everything is memoised per request with React `cache()`.
 *  - When a user belongs to several tenants, `ft_tenant` picks the active one.
 *  - Cookie `ft_view_as` ("view as" a sample persona, see perspective.ts): HS256
 *    JWT `{ realUserId, personaUserId, tenantId }`, 2 h. While valid, getSession()
 *    returns the persona with `actingAs` set. Every rule is re-checked on every
 *    request; any failure silently falls back to the real user.
 *  - Expired sandboxes: requireTenant() sends every console page and action to
 *    /console/workspace?expired=1 (only that page and /console/upgrade stay open).
 */
import 'server-only'
import { SignJWT, jwtVerify } from 'jose'
import { and, eq, gt, inArray, isNull, or } from 'drizzle-orm'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { cache } from 'react'
import { cookieDomainForHost } from '@/lib/site'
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
  type TenantKind,
} from '@/server/db/schema'
import { SESSION_COOKIE, TENANT_COOKIE, sessionCookieOptions, signSessionToken, verifySessionToken } from './jwt'

export { SESSION_COOKIE, TENANT_COOKIE }

/** Cookie holding the signed "view as" (perspective) token. */
export const VIEW_AS_COOKIE = 'ft_view_as'
export const VIEW_AS_TTL_SECONDS = 2 * 60 * 60
/** Request header set by middleware with the page path (expired-sandbox gating). */
export const PATHNAME_HEADER = 'x-ft-pathname'

export interface SessionUser {
  userId: string
  email: string
  name: string
  locale: 'en' | 'zh-CN'
  platformRole: 'owner' | 'partner' | null
  /**
   * Set while a sandbox / pilot owner is viewing the app as a sample persona:
   * `userId` etc. are the persona's, this is who is really signed in.
   * Absent (or null) for a normal session.
   */
  actingAs?: { realUserId: string; realName: string } | null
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
    /** sandbox = self-serve demo workspace · pilot = provisioned by Aeiforo / SmartESG · customer = paying */
    kind: TenantKind
    /** sandbox expiry (null for pilots and customers) */
    expiresAt: Date | null
    /** when sample data was loaded; null = no sample data */
    sampleDataLoadedAt: Date | null
  }
  membership: { kind: 'internal' | 'supplier' | 'third_party' | 'customer'; partyId: string | null }
  roles: RoleGrant[]
}

// ─── Cookie writers (server actions / route handlers only) ──────────────────
/**
 * `{ domain }` for cookies that must also count on the passport host (session, tenant), when
 * COOKIE_DOMAIN covers this request's host; `{}` (host-only) everywhere else.
 */
export async function sharedCookieScope(): Promise<{ domain?: string }> {
  const h = await headers()
  const domain = cookieDomainForHost(h.get('x-forwarded-host') ?? h.get('host'))
  return domain ? { domain } : {}
}

export async function setSessionCookie(userId: string): Promise<void> {
  const token = await signSessionToken(userId)
  const jar = await cookies()
  jar.set(SESSION_COOKIE, token, { ...sessionCookieOptions(), ...(await sharedCookieScope()) })
  // A fresh sign-in never inherits someone's "view as".
  jar.delete(VIEW_AS_COOKIE)
}

export async function clearSessionCookie(): Promise<void> {
  const jar = await cookies()
  const scope = await sharedCookieScope()
  jar.delete({ name: SESSION_COOKIE, path: '/', ...scope })
  jar.delete({ name: TENANT_COOKIE, path: '/', ...scope })
  jar.delete(VIEW_AS_COOKIE)
}

// ─── Perspective ("view as") token ───────────────────────────────────────────
export interface ViewAsClaims {
  realUserId: string
  personaUserId: string
  tenantId: string
}
const VIEW_AS_ISSUER = 'fe-trail:view-as'

function viewAsKey(): Uint8Array {
  const s = process.env.SESSION_SECRET
  if (!s || s.length < 32) throw new Error('SESSION_SECRET must be set (≥ 32 chars)')
  return new TextEncoder().encode(s)
}

export async function signViewAsToken(c: ViewAsClaims): Promise<string> {
  return new SignJWT({ persona: c.personaUserId, tenant: c.tenantId })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(c.realUserId)
    .setIssuer(VIEW_AS_ISSUER)
    .setIssuedAt()
    .setExpirationTime(`${VIEW_AS_TTL_SECONDS}s`)
    .sign(viewAsKey())
}

export async function verifyViewAsToken(token: string | undefined | null): Promise<ViewAsClaims | null> {
  if (!token) return null
  try {
    const { payload } = await jwtVerify(token, viewAsKey(), { algorithms: ['HS256'], issuer: VIEW_AS_ISSUER })
    const realUserId = payload.sub
    const personaUserId = payload.persona
    const tenantId = payload.tenant
    if (typeof realUserId !== 'string' || typeof personaUserId !== 'string' || typeof tenantId !== 'string') return null
    return { realUserId, personaUserId, tenantId }
  } catch {
    return null
  }
}

export function viewAsCookieOptions() {
  return { ...sessionCookieOptions(), maxAge: VIEW_AS_TTL_SECONDS }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** True when the sandbox's demo period is over (pilots / customers never expire here). */
export function isWorkspaceExpired(
  t: { kind: TenantKind | string; expiresAt: Date | null },
  now: number = Date.now(),
): boolean {
  return t.kind === 'sandbox' && !!t.expiresAt && new Date(t.expiresAt).getTime() <= now
}

/**
 * Every "view as" rule, checked against the database:
 *  - the real user holds org_owner or org_admin at org scope (unexpired, non-sample grant)
 *    through an active internal membership of the tenant;
 *  - the tenant is a sandbox or pilot, not suspended, not expired;
 *  - the persona is an `isSample` user (≠ real user) with an active membership in that tenant.
 * Returns the persona and real user's names, or null.
 */
export async function checkPerspective(
  realUserId: string,
  personaUserId: string,
  tenantId: string,
): Promise<{ persona: { id: string; email: string; name: string; locale: string }; realName: string } | null> {
  if (!UUID.test(realUserId) || !UUID.test(personaUserId) || !UUID.test(tenantId) || realUserId === personaUserId)
    return null
  const now = new Date()
  const [tenantRows, adminRows, personaRows] = await Promise.all([
    db
      .select({ kind: tenants.kind, status: tenants.status, expiresAt: tenants.expiresAt })
      .from(tenants)
      .where(eq(tenants.id, tenantId))
      .limit(1),
    db
      .select({ name: users.name })
      .from(users)
      .innerJoin(
        memberships,
        and(
          eq(memberships.userId, users.id),
          eq(memberships.tenantId, tenantId),
          eq(memberships.kind, 'internal'),
          eq(memberships.status, 'active'),
        ),
      )
      .innerJoin(
        roleAssignments,
        and(
          eq(roleAssignments.userId, users.id),
          eq(roleAssignments.tenantId, tenantId),
          inArray(roleAssignments.role, ['org_owner', 'org_admin']),
          eq(roleAssignments.scopeType, 'org'),
          eq(roleAssignments.isSample, false),
          or(isNull(roleAssignments.validUntil), gt(roleAssignments.validUntil, now)),
        ),
      )
      .where(and(eq(users.id, realUserId), eq(users.isSample, false)))
      .limit(1),
    db
      .select({ id: users.id, email: users.email, name: users.name, locale: users.locale })
      .from(users)
      .innerJoin(
        memberships,
        and(eq(memberships.userId, users.id), eq(memberships.tenantId, tenantId), eq(memberships.status, 'active')),
      )
      .where(and(eq(users.id, personaUserId), eq(users.isSample, true)))
      .limit(1),
  ])
  const t = tenantRows[0]
  if (!t || (t.kind !== 'sandbox' && t.kind !== 'pilot') || t.status === 'suspended') return null
  if (isWorkspaceExpired(t, now.getTime())) return null
  const admin = adminRows[0]
  const persona = personaRows[0]
  if (!admin || !persona) return null
  return { persona, realName: admin.name }
}

// ─── Loaders (memoised per request) ──────────────────────────────────────────
const loadRealSession = cache(async (): Promise<SessionUser | null> => {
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
    actingAs: null,
  }
})

/** The active perspective for this request (re-validated), or null. */
const loadPerspective = cache(async (): Promise<{ tenantId: string; persona: SessionUser } | null> => {
  const token = (await cookies()).get(VIEW_AS_COOKIE)?.value
  if (!token) return null
  const claims = await verifyViewAsToken(token)
  if (!claims) return null
  const real = await loadRealSession()
  if (!real || real.userId !== claims.realUserId) return null
  const ok = await checkPerspective(claims.realUserId, claims.personaUserId, claims.tenantId)
  if (!ok) return null
  return {
    tenantId: claims.tenantId,
    persona: {
      userId: ok.persona.id,
      email: ok.persona.email,
      name: ok.persona.name,
      locale: ok.persona.locale === 'en' ? 'en' : 'zh-CN',
      platformRole: null,
      actingAs: { realUserId: real.userId, realName: real.name },
    },
  }
})

const loadSession = cache(async (): Promise<SessionUser | null> => {
  const p = await loadPerspective()
  if (p) return p.persona
  return loadRealSession()
})

/** The person actually signed in, ignoring any "view as" perspective. */
export async function getRealSession(): Promise<SessionUser | null> {
  return loadRealSession()
}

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
        kind: tenants.kind,
        expiresAt: tenants.expiresAt,
        sampleDataLoadedAt: tenants.sampleDataLoadedAt,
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
  let candidates = all.filter((m) => matchesKind(m, kind))
  // While viewing as a persona, only the perspective's tenant counts.
  if (user.actingAs) {
    const p = await loadPerspective()
    candidates = candidates.filter((m) => m.tenantId === p?.tenantId)
  }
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
      kind: t.kind === 'sandbox' || t.kind === 'customer' ? t.kind : 'pilot',
      expiresAt: t.expiresAt ?? null,
      sampleDataLoadedAt: t.sampleDataLoadedAt ?? null,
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

/** Pages (and the actions posted to them) that stay open when a sandbox has expired. */
const EXPIRED_ALLOWED = /^\/console\/(workspace|upgrade)(\/|$)/

/**
 * Internal (producer) members only. External users → /portal; platform staff without a membership → /admin.
 * An expired sandbox is sent to /console/workspace?expired=1 (upgrade or delete) from everywhere else.
 */
export async function requireTenant(): Promise<TenantCtx> {
  const user = await requireSession()
  const ctx = await buildCtx(user, 'internal')
  if (ctx) {
    if (isWorkspaceExpired(ctx.tenant)) {
      const path = (await headers()).get(PATHNAME_HEADER) ?? ''
      if (!EXPIRED_ALLOWED.test(path)) redirect('/console/workspace?expired=1')
    }
    return ctx
  }
  if (user.platformRole) redirect('/admin')
  const external = await buildCtx(user, 'external')
  if (external) redirect('/portal')
  redirect('/login?error=no_access')
}

/** External members (supplier / third_party / customer). Internal users → /console. */
export async function requirePortal(): Promise<TenantCtx> {
  const user = await requireSession()
  const ctx = await buildCtx(user, 'external')
  if (ctx) {
    if (isWorkspaceExpired(ctx.tenant)) redirect('/login?error=no_access')
    return ctx
  }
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
