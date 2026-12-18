/**
 * Organisation profile service — the tenant's own company record, plan and usage.
 * Every query is scoped by the caller's tenantId; routers/actions never touch the DB directly.
 */
import 'server-only'
import { and, count, eq, isNull } from 'drizzle-orm'
import { db } from '@/server/db/client'
import { parties, passports, products, tenants } from '@/server/db/schema'

export type OrgProfile = typeof tenants.$inferSelect

export async function getOrgProfile(tenantId: string): Promise<OrgProfile | null> {
  const [row] = await db.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1)
  return row ?? null
}

export interface PlanUsage {
  products: number
  passports: number
  suppliers: number
}

export async function getPlanUsage(tenantId: string): Promise<PlanUsage> {
  const [p, pp, s] = await Promise.all([
    db.select({ n: count() }).from(products).where(eq(products.tenantId, tenantId)),
    db.select({ n: count() }).from(passports).where(eq(passports.tenantId, tenantId)),
    db
      .select({ n: count() })
      .from(parties)
      .where(and(eq(parties.tenantId, tenantId), eq(parties.kind, 'supplier'))),
  ])
  return { products: p[0]?.n ?? 0, passports: pp[0]?.n ?? 0, suppliers: s[0]?.n ?? 0 }
}

export interface OrgProfileInput {
  name: string
  nameZh: string | null
  uscc: string | null
  city: string | null
  address: string | null
  country: string
  eori: string | null
  website: string | null
}

/** Updates the editable profile fields; returns the fields whose value changed (for the audit entry). */
export async function updateOrgProfile(tenantId: string, input: OrgProfileInput): Promise<Partial<OrgProfileInput>> {
  const current = await getOrgProfile(tenantId)
  if (!current) throw new Error('tenant not found')
  const changed: Partial<OrgProfileInput> = {}
  for (const key of Object.keys(input) as (keyof OrgProfileInput)[]) {
    if ((current[key] ?? null) !== (input[key] ?? null)) {
      Object.assign(changed, { [key]: input[key] })
    }
  }
  if (Object.keys(changed).length > 0) {
    await db.update(tenants).set(input).where(eq(tenants.id, tenantId))
  }
  return changed
}

/** Sets the BPNL only when none exists yet — a legal entity's BPNL never changes once issued. */
export async function setTenantBpnl(tenantId: string, bpnl: string): Promise<boolean> {
  const rows = await db
    .update(tenants)
    .set({ bpnl })
    .where(and(eq(tenants.id, tenantId), isNull(tenants.bpnl)))
    .returning({ id: tenants.id })
  return rows.length > 0
}
