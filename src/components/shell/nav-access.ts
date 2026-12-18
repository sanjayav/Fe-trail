import type { Permission } from '@/domain/roles'
import { can } from '@/server/auth/rbac'
import type { TenantCtx } from '@/server/auth/session'

/**
 * Server-side: which nav items a user may see. `null` = always visible.
 * An item shows when the user holds ANY of the listed permissions at any scope
 * (a product-scoped product_admin still needs the Passports entry).
 * Keys mirror NAV in nav-config.tsx.
 */
const CONSOLE_ACCESS: Record<string, Permission[] | null> = {
  home: null,
  passports: ['passport.create', 'passport.approve', 'passport.publish', 'compliance.view'],
  production: ['production.record'],
  tasks: ['task.assign', 'data.submit', 'data.review'],
  products: ['product.manage', 'process.edit', 'passport.create'],
  suppliers: ['supplier.invite', 'supplier.delegate', 'masterdata.edit'],
  masterData: ['masterdata.edit', 'product.manage'],
  processMaps: ['process.edit'],
  registry: ['data.review', 'compliance.view', 'audit.read', 'product.manage'],
  cbam: ['compliance.view'],
  organisation: ['org.manage', 'team.manage'],
  team: ['team.manage'],
  brand: ['brand.manage'],
  audit: ['audit.read'],
}

const PORTAL_ACCESS: Record<string, Permission[] | null> = {
  home: null,
  tasks: null,
  company: null,
  subSuppliers: ['supplier.invite'],
  team: ['team.manage'],
}

// can() without a scope means "anywhere": a product-scoped grant counts.
const holds = (ctx: TenantCtx, p: Permission): boolean => can(ctx, p)

function allowed(ctx: TenantCtx, map: Record<string, Permission[] | null>): string[] {
  return Object.entries(map)
    .filter(([, perms]) => perms === null || perms.some((p) => holds(ctx, p)))
    .map(([key]) => key)
}

export const consoleNavAllowed = (ctx: TenantCtx): string[] => allowed(ctx, CONSOLE_ACCESS)
export const portalNavAllowed = (ctx: TenantCtx): string[] => allowed(ctx, PORTAL_ACCESS)

/** Whole days left in the trial (0 when ended), or null when not on a trial. */
export function trialDaysLeft(tenant: TenantCtx['tenant'], now: Date = new Date()): number | null {
  if (tenant.plan !== 'trial' || !tenant.trialEndsAt) return null
  const ms = new Date(tenant.trialEndsAt).getTime() - now.getTime()
  return Math.max(0, Math.ceil(ms / 86_400_000))
}
