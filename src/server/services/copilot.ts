/**
 * CBAM Copilot (Beta) — scripted pre-audit runs.
 *
 * Pure mock: the report comes from `buildCopilotReport` (src/domain/copilot-script.ts),
 * personalised with the product's real catalogue and CBAM figures. Each run stores
 * the full report snapshot in `copilot_runs`.
 *
 * Demo limits, enforced here (not in the UI):
 *  - at most COPILOT_RUN_LIMIT runs per tenant;
 *  - trial plans and sandbox workspaces may check one product only (the first one checked).
 * The count-then-insert runs under a per-tenant advisory lock so parallel clicks can't overshoot.
 */
import { and, asc, desc, eq, sql } from 'drizzle-orm'
import { db } from '@/server/db/client'
import { copilotRuns, products, tenants } from '@/server/db/schema'
import { cbamOverview } from '@/server/services/cbam'
import { appendAudit } from '@/server/services/audit'
import {
  COPILOT_RUN_LIMIT,
  asCopilotReport,
  buildCopilotReport,
  type CopilotProductFacts,
  type CopilotReport,
} from '@/domain/copilot-script'

export interface CopilotUsage {
  used: number
  limit: number
  remaining: number
  /** trial plan or sandbox workspace: one product only */
  singleProduct: boolean
  /** the product the allowance is bound to (first product checked), when singleProduct */
  lockedProductId: string | null
}

export interface CopilotRunSummary {
  id: string
  productId: string
  productName: string
  productNameZh: string | null
  score: number | null
  createdAt: Date
}

export type CopilotRunError = 'not_found' | 'limit_reached' | 'product_locked'

export async function copilotUsage(tenantId: string): Promise<CopilotUsage> {
  const [[tenant], [agg], [first]] = await Promise.all([
    db.select({ plan: tenants.plan, kind: tenants.kind }).from(tenants).where(eq(tenants.id, tenantId)).limit(1),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(copilotRuns)
      .where(eq(copilotRuns.tenantId, tenantId)),
    db
      .select({ productId: copilotRuns.productId })
      .from(copilotRuns)
      .where(eq(copilotRuns.tenantId, tenantId))
      .orderBy(asc(copilotRuns.createdAt))
      .limit(1),
  ])
  const used = agg?.n ?? 0
  const singleProduct = !tenant || tenant.plan === 'trial' || tenant.kind === 'sandbox'
  return {
    used,
    limit: COPILOT_RUN_LIMIT,
    remaining: Math.max(0, COPILOT_RUN_LIMIT - used),
    singleProduct,
    lockedProductId: singleProduct ? (first?.productId ?? null) : null,
  }
}

export async function listCopilotRuns(tenantId: string, limit = 20): Promise<CopilotRunSummary[]> {
  const rows = await db
    .select({
      id: copilotRuns.id,
      productId: copilotRuns.productId,
      result: copilotRuns.result,
      createdAt: copilotRuns.createdAt,
      productName: products.name,
      productNameZh: products.nameZh,
    })
    .from(copilotRuns)
    .leftJoin(products, and(eq(products.id, copilotRuns.productId), eq(products.tenantId, tenantId)))
    .where(eq(copilotRuns.tenantId, tenantId))
    .orderBy(desc(copilotRuns.createdAt))
    .limit(limit)
  return rows.map((r) => {
    const report = asCopilotReport(r.result)
    return {
      id: r.id,
      productId: r.productId,
      productName: r.productName ?? report?.product.name ?? '—',
      productNameZh: r.productNameZh ?? report?.product.nameZh ?? null,
      score: report?.score ?? null,
      createdAt: r.createdAt,
    }
  })
}

export async function getCopilotRun(
  tenantId: string,
  runId: string,
): Promise<{ id: string; productId: string; createdAt: Date; report: CopilotReport } | null> {
  const [row] = await db
    .select()
    .from(copilotRuns)
    .where(and(eq(copilotRuns.tenantId, tenantId), eq(copilotRuns.id, runId)))
    .limit(1)
  const report = asCopilotReport(row?.result)
  if (!row || !report) return null
  return { id: row.id, productId: row.productId, createdAt: row.createdAt, report }
}

/** Gather the real product facts the script personalises with. */
async function productFacts(tenantId: string, productId: string): Promise<CopilotProductFacts | null> {
  const [product] = await db
    .select()
    .from(products)
    .where(and(eq(products.tenantId, tenantId), eq(products.id, productId)))
    .limit(1)
  if (!product) return null

  const { rows, precursors } = await cbamOverview(tenantId)
  const mine = rows.filter((r) => r.productId === productId)
  const primary = mine.find((r) => r.installationId) ?? mine[0] ?? null
  const tonnes = mine.filter((r) => r.fromPassports).reduce((s, r) => s + r.tonnes, 0)
  const passportCount = mine.reduce((s, r) => s + r.passports, 0)

  // One entry per precursor supplier; "missing" = no accepted submission yet.
  const bySupplier = new Map<string, (typeof precursors)[number]>()
  for (const p of precursors) {
    const key = p.partyId ?? p.partyName
    const prev = bySupplier.get(key)
    if (!prev || (prev.status !== 'accepted' && p.status === 'accepted')) bySupplier.set(key, p)
  }
  const suppliers = [...bySupplier.values()]
  const missing = suppliers.filter((p) => p.status !== 'accepted')

  return {
    productId: product.id,
    name: product.name,
    nameZh: product.nameZh,
    gradeEn: product.gradeEn,
    gradeGb: product.gradeGb,
    cnCode: product.cnCode,
    form: product.form,
    route: product.route,
    installationId: primary?.installationId ?? null,
    installationName: primary?.installationName ?? null,
    installationNameZh: primary?.installationNameZh ?? null,
    seeDirect: primary?.seeDirect ?? null,
    seeIndirect: primary?.seeIndirect ?? null,
    seePrecursor: primary?.seePrecursor ?? null,
    valueBasis: primary?.valueBasis ?? null,
    tonnes,
    passports: passportCount,
    verifier: mine.map((r) => r.verifier).find((v) => !!v) ?? null,
    precursorTotal: suppliers.length,
    precursorMissing: missing.length,
    missingSupplierName: missing[0]?.partyName ?? null,
    missingSupplierNameZh: missing[0]?.partyNameZh ?? null,
  }
}

/**
 * Run one scripted check. Caller has verified `compliance.view`; the product id is
 * verified against the tenant here.
 */
export async function runCopilotCheck(actor: {
  tenantId: string
  userId: string
  productId: string
}): Promise<{ ok: true; runId: string; report: CopilotReport } | { ok: false; error: CopilotRunError }> {
  const { tenantId, userId, productId } = actor
  const facts = await productFacts(tenantId, productId)
  if (!facts) return { ok: false, error: 'not_found' }
  const report = buildCopilotReport(facts)

  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${'copilot:' + tenantId}))`)
    const [[tenant], [agg], [first]] = await Promise.all([
      tx.select({ plan: tenants.plan, kind: tenants.kind }).from(tenants).where(eq(tenants.id, tenantId)).limit(1),
      tx
        .select({ n: sql<number>`count(*)::int` })
        .from(copilotRuns)
        .where(eq(copilotRuns.tenantId, tenantId)),
      tx
        .select({ productId: copilotRuns.productId })
        .from(copilotRuns)
        .where(eq(copilotRuns.tenantId, tenantId))
        .orderBy(asc(copilotRuns.createdAt))
        .limit(1),
    ])
    if ((agg?.n ?? 0) >= COPILOT_RUN_LIMIT) return { ok: false as const, error: 'limit_reached' as const }
    const singleProduct = !tenant || tenant.plan === 'trial' || tenant.kind === 'sandbox'
    if (singleProduct && first && first.productId !== productId) {
      return { ok: false as const, error: 'product_locked' as const }
    }

    const [row] = await tx
      .insert(copilotRuns)
      .values({ tenantId, productId, userId, result: report as unknown as Record<string, unknown> })
      .returning({ id: copilotRuns.id })
    if (!row) throw new Error('copilot run insert failed')

    await appendAudit(
      {
        tenantId,
        actorUserId: userId,
        action: 'copilot.run',
        entityType: 'product',
        entityId: productId,
        data: { runId: row.id, score: report.score, counts: report.counts, model: report.model, simulated: true },
      },
      tx,
    )
    return { ok: true as const, runId: row.id, report }
  })
}
