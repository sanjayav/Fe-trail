/**
 * RBAC — `can(ctx, permission, scope?)`.
 *
 * Semantics
 *  - A grant applies when its role bundles the permission AND its scope covers
 *    the requested scope.
 *  - Org-scoped grants cover everything in the tenant.
 *  - Product-scoped grants cover that product and its steps and passports. To
 *    check a step or passport, pass `{ type: 'product', id: productId }` (or the
 *    exact `{ type: 'step' | 'passport', id, productId }`).
 *  - Step / passport grants inside product P satisfy a product-scoped check on P
 *    (a step owner can submit data for "their" product) — resolved via the
 *    `productId` that session.ts attaches to each grant.
 *  - `{ type: 'org' }` asks for an org-wide grant specifically.
 *  - No scope: "does the user hold this permission anywhere?" (nav, buttons).
 *    Writes on a specific object must pass its scope.
 *  - Platform owners (Aeiforo) may READ everything (`audit.read`,
 *    `compliance.view`); tenant writes still need a membership role.
 *
 * Pure: imports only types and domain constants (unit-tested without a DB).
 */
import { ROLE_BY_KEY, type Permission } from '@/domain/roles'
import type { ScopeType } from '@/server/db/schema'
import type { RoleGrant, TenantCtx } from './session'

export interface Scope {
  type: ScopeType
  id?: string | null
  /** product a step / passport belongs to — lets product grants cover it */
  productId?: string | null
}

/** Minimal context `can()` needs (TenantCtx satisfies it). */
export type RbacCtx = Pick<TenantCtx, 'roles' | 'platformRole'> & Partial<Pick<TenantCtx, 'membership'>>

export const READ_PERMISSIONS: readonly Permission[] = ['audit.read', 'compliance.view']

/** Does the grant's role bundle `permission`? (Exported for the access explainer — same predicate `can()` uses.) */
export function roleHas(grant: RoleGrant, permission: Permission): boolean {
  const def = ROLE_BY_KEY[grant.role]
  return Boolean(def && def.permissions.includes(permission))
}

/** Does the grant's scope cover `scope`? (Exported for the access explainer — same predicate `can()` uses.) */
export function grantCovers(grant: RoleGrant, scope: Scope | undefined): boolean {
  if (grant.scopeType === 'org') return true
  if (!scope) return true // "anywhere"
  if (scope.type === 'org') return false

  const sameType = grant.scopeType === scope.type
  if (sameType && (scope.id == null || grant.scopeId == null || grant.scopeId === scope.id)) return true

  if (scope.type === 'product' && scope.id) {
    // step / passport grants within this product
    return (grant.scopeType === 'step' || grant.scopeType === 'passport') && grant.productId === scope.id
  }
  if ((scope.type === 'step' || scope.type === 'passport') && scope.productId) {
    return grant.scopeType === 'product' && grant.scopeId === scope.productId
  }
  return false
}

export function can(ctx: RbacCtx, permission: Permission, scope?: Scope): boolean {
  if (ctx.platformRole === 'owner' && READ_PERMISSIONS.includes(permission)) return true
  return ctx.roles.some((g) => roleHas(g, permission) && grantCovers(g, scope))
}

export class ForbiddenError extends Error {
  constructor(public permission: Permission) {
    super('forbidden')
    this.name = 'ForbiddenError'
  }
}

export function assertCan(ctx: RbacCtx, permission: Permission, scope?: Scope): void {
  if (!can(ctx, permission, scope)) throw new ForbiddenError(permission)
}

/** Subset of `permissions` the user holds (at `scope`, or anywhere when omitted). */
export function listAllowed(ctx: RbacCtx, permissions: readonly Permission[], scope?: Scope): Permission[] {
  return permissions.filter((p) => can(ctx, p, scope))
}

/**
 * Products the user may act on for `permission`: `'all'` for org-wide grants
 * (or platform-owner reads), otherwise the product ids from product / step /
 * passport grants. Use it to filter lists.
 */
export function scopedProductIds(ctx: RbacCtx, permission: Permission): 'all' | string[] {
  if (ctx.platformRole === 'owner' && READ_PERMISSIONS.includes(permission)) return 'all'
  const ids = new Set<string>()
  for (const g of ctx.roles) {
    if (!roleHas(g, permission)) continue
    if (g.scopeType === 'org') return 'all'
    if (g.productId) ids.add(g.productId)
  }
  return [...ids]
}

/** Grants still in force at `now` (no expiry, or expiry in the future) — the filter session.ts applies before `can()`. */
export function activeGrants<G extends { validUntil?: Date | null }>(
  grants: readonly G[],
  now: Date = new Date(),
): G[] {
  return grants.filter((g) => !g.validUntil || g.validUntil.getTime() > now.getTime())
}
