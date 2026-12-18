/**
 * Remove a whole tenant: every row in every tenant-scoped table (discovered from
 * information_schema, so tables added later are covered), the users whose ONLY
 * membership was this tenant (platform staff are never deleted), the tenant's
 * audit chain, and the tenant row. Leads keep their history but are unlinked;
 * platform events are kept as platform history.
 *
 * Used by `src/server/db/remove-tenant.ts` (CLI) and by self-serve sandbox
 * deletion. Pure server code: no `next/*`, no `server-only`.
 */
import { sql } from 'drizzle-orm'
import { db } from '@/server/db/client'
import { tenantScopedTables } from './sample-data'

type Executor = Pick<typeof db, 'execute'>

/** Tables that only mention a tenant; handled specially (never bulk-deleted). */
const KEEP = new Set(['tenants', 'leads', 'platform_events'])

export interface PurgeReport {
  tenant: { id: string; slug: string; name: string; kind: string } | null
  /** rows per table (counted in a dry run, deleted otherwise) */
  rows: Record<string, number>
  /** users removed because this tenant was their only membership */
  users: { id: string; email: string }[]
  leadsUnlinked: number
  dryRun: boolean
}

async function countOrDelete(tx: Executor, table: string, tenantId: string, dryRun: boolean): Promise<number> {
  if (dryRun) {
    const rows = (await tx.execute(
      sql`select count(*)::int as n from ${sql.identifier(table)} where tenant_id = ${tenantId}`,
    )) as unknown as { n: number }[]
    return Number(rows[0]?.n ?? 0)
  }
  const res = (await tx.execute(
    sql`delete from ${sql.identifier(table)} where tenant_id = ${tenantId}`,
  )) as unknown as {
    count?: number
  }
  return typeof res.count === 'number' ? res.count : 0
}

async function run(tx: Executor, by: { slug?: string; id?: string }, dryRun: boolean): Promise<PurgeReport> {
  const where = by.id ? sql`id = ${by.id}` : sql`slug = ${by.slug ?? ''}`
  const found = (await tx.execute(sql`select id, slug, name, kind from tenants where ${where} limit 1`)) as unknown as {
    id: string
    slug: string
    name: string
    kind: string
  }[]
  const tenant = found[0] ?? null
  const report: PurgeReport = { tenant, rows: {}, users: [], leadsUnlinked: 0, dryRun }
  if (!tenant) return report
  const T = tenant.id

  // Users whose only memberships are in this tenant (never platform staff).
  report.users = (await tx.execute(
    sql`select u.id, u.email from users u
        where u.platform_role is null
          and exists (select 1 from memberships m where m.user_id = u.id and m.tenant_id = ${T})
          and not exists (select 1 from memberships m where m.user_id = u.id and m.tenant_id <> ${T})
        order by u.email`,
  )) as unknown as { id: string; email: string }[]

  for (const table of await tenantScopedTables(tx)) {
    if (KEEP.has(table)) continue
    report.rows[table] = await countOrDelete(tx, table, T, dryRun)
  }

  if (dryRun) {
    const l = (await tx.execute(sql`select count(*)::int as n from leads where tenant_id = ${T}`)) as unknown as {
      n: number
    }[]
    report.leadsUnlinked = Number(l[0]?.n ?? 0)
    report.rows.tenants = 1
    return report
  }

  const ids = report.users.map((u) => u.id)
  if (ids.length) await tx.execute(sql`delete from users where id in ${ids} and platform_role is null`)
  const unlinked = (await tx.execute(sql`update leads set tenant_id = null where tenant_id = ${T}`)) as unknown as {
    count?: number
  }
  report.leadsUnlinked = typeof unlinked.count === 'number' ? unlinked.count : 0
  await tx.execute(sql`delete from tenants where id = ${T}`)
  report.rows.tenants = 1
  return report
}

/** Dry run: counts only, nothing changes. */
export async function previewPurge(by: { slug?: string; id?: string }): Promise<PurgeReport> {
  return run(db, by, true)
}

/** Delete the tenant and everything in it, in one transaction. */
export async function purgeTenant(by: { slug?: string; id?: string }): Promise<PurgeReport> {
  return db.transaction((tx) => run(tx, by, false))
}
