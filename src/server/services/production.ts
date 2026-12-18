/**
 * Production records: heat → slab → coil trace units.
 * Pure server code (no next/*). Server actions do auth, audit and revalidation.
 */
import { and, asc, desc, eq, inArray } from 'drizzle-orm'
import { db } from '@/server/db/client'
import { passports, products, sites, traceUnits, type TraceKind } from '@/server/db/schema'

export type TraceUnit = typeof traceUnits.$inferSelect

export interface TraceNode {
  unit: TraceUnit
  children: TraceNode[]
  passportCount: number
}

export interface HeatView extends TraceNode {
  productName: string | null
  productNameZh: string | null
  productId: string | null
  dataSet: string | null
  siteName: string | null
  siteNameZh: string | null
  totalPassports: number
}

export async function listHeats(tenantId: string, filter?: { productId?: string; q?: string }): Promise<HeatView[]> {
  const all = await db
    .select()
    .from(traceUnits)
    .where(
      and(
        eq(traceUnits.tenantId, tenantId),
        filter?.productId ? eq(traceUnits.productId, filter.productId) : undefined,
      ),
    )
    .orderBy(desc(traceUnits.producedAt), asc(traceUnits.code))
  const ids = all.map((u) => u.id)
  const pp = ids.length
    ? await db
        .select({ traceUnitId: passports.traceUnitId })
        .from(passports)
        .where(and(eq(passports.tenantId, tenantId), inArray(passports.traceUnitId, ids)))
    : []
  const passCount = new Map<string, number>()
  for (const p of pp) if (p.traceUnitId) passCount.set(p.traceUnitId, (passCount.get(p.traceUnitId) ?? 0) + 1)

  const byParent = new Map<string, TraceUnit[]>()
  for (const u of all) if (u.parentId) byParent.set(u.parentId, [...(byParent.get(u.parentId) ?? []), u])
  const build = (u: TraceUnit, depth: number): TraceNode => ({
    unit: u,
    passportCount: passCount.get(u.id) ?? 0,
    children:
      depth > 6
        ? []
        : (byParent.get(u.id) ?? []).sort((a, b) => a.code.localeCompare(b.code)).map((c) => build(c, depth + 1)),
  })
  const sum = (n: TraceNode): number => n.passportCount + n.children.reduce((s, c) => s + sum(c), 0)

  const [prodRows, siteRows] = await Promise.all([
    db
      .select({ id: products.id, name: products.name, nameZh: products.nameZh, ds: products.defaultDataSet })
      .from(products)
      .where(eq(products.tenantId, tenantId)),
    db.select({ id: sites.id, name: sites.name, nameZh: sites.nameZh }).from(sites).where(eq(sites.tenantId, tenantId)),
  ])
  const prodById = new Map(prodRows.map((p) => [p.id, p]))
  const siteById = new Map(siteRows.map((s) => [s.id, s]))

  const ids_ = new Set(ids)
  const roots = all.filter((u) => u.kind === 'heat' || !u.parentId || !ids_.has(u.parentId))
  const q = filter?.q?.trim().toLowerCase()
  return roots
    .map((u) => {
      const node = build(u, 0)
      const prod = u.productId ? prodById.get(u.productId) : undefined
      const site = u.siteId ? siteById.get(u.siteId) : undefined
      return {
        ...node,
        productId: u.productId,
        productName: prod?.name ?? null,
        productNameZh: prod?.nameZh ?? null,
        dataSet: prod?.ds ?? null,
        siteName: site?.name ?? null,
        siteNameZh: site?.nameZh ?? null,
        totalPassports: sum(node),
      }
    })
    .filter((h) => {
      if (!q) return true
      const codes: string[] = []
      const walk = (n: TraceNode) => {
        codes.push(n.unit.code.toLowerCase())
        n.children.forEach(walk)
      }
      walk(h)
      return codes.some((c) => c.includes(q))
    })
}

export async function getTraceUnit(tenantId: string, id: string): Promise<TraceUnit | null> {
  const [u] = await db
    .select()
    .from(traceUnits)
    .where(and(eq(traceUnits.tenantId, tenantId), eq(traceUnits.id, id)))
    .limit(1)
  return u ?? null
}

export async function codeExists(tenantId: string, kind: TraceKind, code: string): Promise<boolean> {
  const [u] = await db
    .select({ id: traceUnits.id })
    .from(traceUnits)
    .where(and(eq(traceUnits.tenantId, tenantId), eq(traceUnits.kind, kind), eq(traceUnits.code, code)))
    .limit(1)
  return !!u
}

/** Slab code: <heat>-S01 · coil code: <heat>-C01 (one coil per slab, in order). */
export function childCodes(heatCode: string, slabs: number, coilsPerSlab: number) {
  const pad = (n: number) => String(n).padStart(2, '0')
  const out: { slab: string; coils: string[] }[] = []
  let coilNo = 1
  for (let s = 1; s <= slabs; s++) {
    const coils: string[] = []
    for (let c = 0; c < coilsPerSlab; c++) coils.push(`${heatCode}-C${pad(coilNo++)}`)
    out.push({ slab: `${heatCode}-S${pad(s)}`, coils })
  }
  return out
}

export interface RecordHeatInput {
  tenantId: string
  productId: string
  siteId: string | null
  code: string
  producedAt: Date
  quantityT: number
  slabs: number
  coilsPerSlab: number
  createdBy: string
}

export async function recordHeat(input: RecordHeatInput): Promise<{ heat: TraceUnit; created: number }> {
  return db.transaction(async (tx) => {
    const [heat] = await tx
      .insert(traceUnits)
      .values({
        tenantId: input.tenantId,
        productId: input.productId,
        kind: 'heat',
        code: input.code,
        quantityT: input.quantityT,
        siteId: input.siteId,
        producedAt: input.producedAt,
        attributes: { recordedBy: input.createdBy },
      })
      .returning()
    if (!heat) throw new Error('insert failed')
    let created = 1
    const plan = childCodes(input.code, input.slabs, input.coilsPerSlab)
    const slabT = input.slabs > 0 ? Math.round((input.quantityT / input.slabs) * 100) / 100 : null
    const coilT = slabT && input.coilsPerSlab > 0 ? Math.round((slabT / input.coilsPerSlab) * 100) / 100 : null
    for (const p of plan) {
      const [slab] = await tx
        .insert(traceUnits)
        .values({
          tenantId: input.tenantId,
          productId: input.productId,
          kind: 'slab',
          code: p.slab,
          parentId: heat.id,
          quantityT: slabT,
          siteId: input.siteId,
          producedAt: input.producedAt,
        })
        .returning({ id: traceUnits.id })
      if (!slab) continue
      created++
      if (p.coils.length) {
        await tx.insert(traceUnits).values(
          p.coils.map((code) => ({
            tenantId: input.tenantId,
            productId: input.productId,
            kind: 'coil' as const,
            code,
            parentId: slab.id,
            quantityT: coilT,
            siteId: input.siteId,
            producedAt: input.producedAt,
          })),
        )
        created += p.coils.length
      }
    }
    return { heat, created }
  })
}

export async function productionOptions(tenantId: string) {
  const [prodRows, siteRows] = await Promise.all([
    db
      .select({
        id: products.id,
        name: products.name,
        nameZh: products.nameZh,
        route: products.route,
        ds: products.defaultDataSet,
      })
      .from(products)
      .where(eq(products.tenantId, tenantId))
      .orderBy(asc(products.name)),
    db
      .select({
        id: sites.id,
        name: sites.name,
        nameZh: sites.nameZh,
        function: sites.function,
        partyId: sites.partyId,
      })
      .from(sites)
      .where(eq(sites.tenantId, tenantId))
      .orderBy(asc(sites.name)),
  ])
  return {
    products: prodRows,
    sites: siteRows,
    meltShops: siteRows.filter((s) => (s.function === 'bof_shop' || s.function === 'eaf_shop') && !s.partyId),
  }
}

/** Lightweight trace-unit list for pickers (newest first). */
export async function listTraceUnits(tenantId: string, productId?: string) {
  return db
    .select({
      id: traceUnits.id,
      code: traceUnits.code,
      kind: traceUnits.kind,
      productId: traceUnits.productId,
      parentId: traceUnits.parentId,
    })
    .from(traceUnits)
    .where(and(eq(traceUnits.tenantId, tenantId), productId ? eq(traceUnits.productId, productId) : undefined))
    .orderBy(desc(traceUnits.producedAt), asc(traceUnits.code))
    .limit(400)
}
