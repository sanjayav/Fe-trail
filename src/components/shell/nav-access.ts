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
  copilot: ['compliance.view', 'product.manage'],
  organisation: ['org.manage', 'team.manage'],
  team: ['team.manage'],
  access: ['team.manage', 'org.manage'],
  brand: ['brand.manage'],
  audit: ['audit.read'],
  // sandbox / pilot tenants only — see consoleNavAllowed
  workspace: null,
}

const PORTAL_ACCESS: Record<string, Permission[] | null> = {
  home: null,
  tasks: null,
  company: null,
  subSuppliers: ['supplier.invite'],
  team: ['team.manage'],
  requestAccess: null,
}

// can() without a scope means "anywhere": a product-scoped grant counts.
const holds = (ctx: TenantCtx, p: Permission): boolean => can(ctx, p)

function allowed(ctx: TenantCtx, map: Record<string, Permission[] | null>): string[] {
  return Object.entries(map)
    .filter(([, perms]) => perms === null || perms.some((p) => holds(ctx, p)))
    .map(([key]) => key)
}

/** Tenant kind, read defensively (`kind` lands on TenantCtx with the sandbox work). */
export function tenantKind(tenant: TenantCtx['tenant']): 'sandbox' | 'pilot' | 'customer' | null {
  const k: unknown = 'kind' in tenant ? (tenant as { kind?: unknown }).kind : undefined
  return k === 'sandbox' || k === 'pilot' || k === 'customer' ? k : null
}

/** Whole days until a sandbox workspace expires, or null. */
export function sandboxDaysLeft(tenant: TenantCtx['tenant'], now: Date = new Date()): number | null {
  const raw: unknown = 'expiresAt' in tenant ? (tenant as { expiresAt?: unknown }).expiresAt : undefined
  if (!raw) return null
  const at = raw instanceof Date ? raw : new Date(String(raw))
  if (Number.isNaN(at.getTime())) return null
  return Math.max(0, Math.ceil((at.getTime() - now.getTime()) / 86_400_000))
}

export const consoleNavAllowed = (ctx: TenantCtx): string[] => {
  const kind = tenantKind(ctx.tenant)
  const keys = allowed(ctx, CONSOLE_ACCESS)
  // Workspace settings (sample data, reset, expiry) only exist for sandbox and pilot tenants.
  return kind === 'sandbox' || kind === 'pilot' ? keys : keys.filter((k) => k !== 'workspace')
}
export const portalNavAllowed = (ctx: TenantCtx): string[] => allowed(ctx, PORTAL_ACCESS)

/** Whole days left in the trial (0 when ended), or null when not on a trial. */
export function trialDaysLeft(tenant: TenantCtx['tenant'], now: Date = new Date()): number | null {
  if (tenant.plan !== 'trial' || !tenant.trialEndsAt) return null
  const ms = new Date(tenant.trialEndsAt).getTime() - now.getTime()
  return Math.max(0, Math.ceil(ms / 86_400_000))
}

/** Sandbox fields for <SandboxBanner>, read defensively from the tenant context. */
export function sandboxFields(tenant: TenantCtx['tenant']): {
  kind: 'sandbox' | 'pilot' | 'customer'
  expiresAt: Date | null
  sampleDataLoadedAt: Date | null
} {
  const t = tenant as unknown as Record<string, unknown>
  const asDate = (v: unknown): Date | null => (v instanceof Date ? v : typeof v === 'string' ? new Date(v) : null)
  return {
    kind: tenantKind(tenant) ?? 'pilot',
    expiresAt: asDate(t.expiresAt),
    sampleDataLoadedAt: asDate(t.sampleDataLoadedAt),
  }
}
