/**
 * Process maps — per-product, versioned flow of steps (route template →
 * customised). Editing an `active` map forks a new `draft` version; publishing
 * a draft makes it `active` and retires the previous active version.
 *
 * Pure server code (no next/*). Callers check permissions, audit and revalidate.
 */
import { and, asc, desc, eq, inArray, ne } from 'drizzle-orm'
import { db } from '@/server/db/client'
import {
  memberships,
  parties,
  processMaps,
  processSteps,
  products,
  sites,
  traceUnits,
  users,
  type DataSetVersion,
} from '@/server/db/schema'
import { DATA_SETS } from '@/domain/datasets'
import { OPTIONAL_STEPS, ROUTE_TEMPLATES, type StepTemplate } from '@/domain/process-templates'
import { resolveAttributes, productContextSubjects } from './datapoints'

export type ProcessMapRow = typeof processMaps.$inferSelect
export type ProcessStepRow = typeof processSteps.$inferSelect
export type Cadence = 'per_heat' | 'monthly' | 'annual' | 'once'
export const CADENCES: Cadence[] = ['per_heat', 'monthly', 'annual', 'once']

export type OwnerKind = 'internal' | 'supplier' | 'sub_supplier' | 'lab' | 'third_party'

/** Classify a party for owner badges. */
export function partyOwnerKind(p: { kind: string; roles: string[]; tier: number }): OwnerKind {
  if (p.kind === 'third_party') return p.roles.includes('lab') ? 'lab' : 'third_party'
  if (p.kind === 'supplier') return p.tier > 1 ? 'sub_supplier' : 'supplier'
  return 'third_party'
}

export async function getProduct(tenantId: string, productId: string) {
  const [p] = await db
    .select()
    .from(products)
    .where(and(eq(products.tenantId, tenantId), eq(products.id, productId)))
    .limit(1)
  return p ?? null
}

/** Latest map version for a product (draft if one exists, else active). */
export async function latestMap(tenantId: string, productId: string): Promise<ProcessMapRow | null> {
  const [m] = await db
    .select()
    .from(processMaps)
    .where(and(eq(processMaps.tenantId, tenantId), eq(processMaps.productId, productId)))
    .orderBy(desc(processMaps.version))
    .limit(1)
  return m ?? null
}

export async function mapSteps(tenantId: string, mapId: string): Promise<ProcessStepRow[]> {
  return db
    .select()
    .from(processSteps)
    .where(and(eq(processSteps.tenantId, tenantId), eq(processSteps.mapId, mapId)))
    .orderBy(asc(processSteps.position))
}

/** Attribute keys a template step supplies for a data set (by `defaultStep`). */
export function defaultAttributesFor(stepKey: string, dataSet: DataSetVersion): string[] {
  return DATA_SETS[dataSet].attributes.filter((a) => a.defaultStep === stepKey).map((a) => a.key)
}

function stepValues(
  tenantId: string,
  mapId: string,
  position: number,
  t: StepTemplate,
  dataSet: DataSetVersion,
  siteId: string | null,
) {
  return {
    tenantId,
    mapId,
    position,
    key: t.key,
    name: t.name,
    nameZh: t.nameZh,
    siteId,
    cadence: t.cadence,
    attributeKeys: defaultAttributesFor(t.key, dataSet),
    ownerType: null,
    ownerUserId: null,
    ownerPartyId: null,
  }
}

async function siteByFunction(tenantId: string): Promise<Map<string, string>> {
  const rows = await db
    .select({ id: sites.id, fn: sites.function, partyId: sites.partyId })
    .from(sites)
    .where(eq(sites.tenantId, tenantId))
  const out = new Map<string, string>()
  for (const r of rows) if (!r.partyId && !out.has(r.fn)) out.set(r.fn, r.id)
  for (const r of rows) if (!out.has(r.fn)) out.set(r.fn, r.id)
  return out
}

/** Create a fresh draft version from the product's route template. */
export async function resetFromTemplate(tenantId: string, productId: string): Promise<ProcessMapRow> {
  const product = await getProduct(tenantId, productId)
  if (!product) throw new Error('not_found')
  const prev = await latestMap(tenantId, productId)
  const template = [...ROUTE_TEMPLATES[product.route]]
  if (product.form === 'hdg') {
    const coat = OPTIONAL_STEPS.find((s) => s.key === 'coating')
    const cold = OPTIONAL_STEPS.find((s) => s.key === 'cold_rolling')
    const testIdx = template.findIndex((s) => s.key === 'testing')
    const extras = [cold, coat].filter((s): s is StepTemplate => !!s)
    template.splice(testIdx < 0 ? template.length : testIdx, 0, ...extras)
  }
  const fnSites = await siteByFunction(tenantId)
  return db.transaction(async (tx) => {
    // an unpublished draft is replaced rather than stacked
    if (prev && prev.status === 'draft') {
      await tx.delete(processSteps).where(and(eq(processSteps.tenantId, tenantId), eq(processSteps.mapId, prev.id)))
      await tx.delete(processMaps).where(and(eq(processMaps.tenantId, tenantId), eq(processMaps.id, prev.id)))
    }
    const version = prev ? (prev.status === 'draft' ? prev.version : prev.version + 1) : 1
    const [map] = await tx
      .insert(processMaps)
      .values({ tenantId, productId, version, routeTemplate: product.route, status: 'draft' })
      .returning()
    if (!map) throw new Error('insert failed')
    const values = template.map((t, i) =>
      stepValues(tenantId, map.id, i, t, product.defaultDataSet, fnSites.get(t.siteFunction) ?? null),
    )
    if (values.length) await tx.insert(processSteps).values(values)
    return map
  })
}

/**
 * Return a map that may be edited. A draft is returned as-is; an active map is
 * forked into version+1 (draft) with copied steps. `idMap` maps old step ids
 * to the ids in the returned map.
 */
export async function editableMap(
  tenantId: string,
  productId: string,
): Promise<{ map: ProcessMapRow; idMap: Map<string, string>; forked: boolean }> {
  const cur = await latestMap(tenantId, productId)
  if (!cur) {
    const map = await resetFromTemplate(tenantId, productId)
    return { map, idMap: new Map(), forked: true }
  }
  if (cur.status === 'draft') {
    const steps = await mapSteps(tenantId, cur.id)
    return { map: cur, idMap: new Map(steps.map((s) => [s.id, s.id])), forked: false }
  }
  const steps = await mapSteps(tenantId, cur.id)
  return db.transaction(async (tx) => {
    const [map] = await tx
      .insert(processMaps)
      .values({
        tenantId,
        productId,
        version: cur.version + 1,
        routeTemplate: cur.routeTemplate,
        status: 'draft',
      })
      .returning()
    if (!map) throw new Error('insert failed')
    const idMap = new Map<string, string>()
    for (const s of steps) {
      const [copy] = await tx
        .insert(processSteps)
        .values({
          tenantId,
          mapId: map.id,
          position: s.position,
          key: s.key,
          name: s.name,
          nameZh: s.nameZh,
          siteId: s.siteId,
          cadence: s.cadence,
          attributeKeys: s.attributeKeys,
          ownerType: s.ownerType,
          ownerUserId: s.ownerUserId,
          ownerPartyId: s.ownerPartyId,
        })
        .returning({ id: processSteps.id })
      if (copy) idMap.set(s.id, copy.id)
    }
    return { map, idMap, forked: true }
  })
}

export interface StepPatch {
  name: string
  nameZh: string | null
  siteId: string | null
  cadence: Cadence
  attributeKeys: string[]
  ownerType: 'user' | 'party' | null
  ownerUserId: string | null
  ownerPartyId: string | null
}

export async function updateStep(tenantId: string, productId: string, stepId: string, patch: StepPatch) {
  const { map, idMap } = await editableMap(tenantId, productId)
  const target = idMap.get(stepId) ?? stepId
  await db
    .update(processSteps)
    .set(patch)
    .where(and(eq(processSteps.tenantId, tenantId), eq(processSteps.mapId, map.id), eq(processSteps.id, target)))
  return { map, stepId: target }
}

export async function addStep(
  tenantId: string,
  productId: string,
  input: { templateKey?: string; name?: string; nameZh?: string | null; afterStepId?: string | null },
) {
  const product = await getProduct(tenantId, productId)
  if (!product) throw new Error('not_found')
  const { map, idMap } = await editableMap(tenantId, productId)
  const steps = await mapSteps(tenantId, map.id)
  const t = input.templateKey ? OPTIONAL_STEPS.find((s) => s.key === input.templateKey) : undefined
  const afterId = input.afterStepId ? (idMap.get(input.afterStepId) ?? input.afterStepId) : null
  const afterIdx = afterId ? steps.findIndex((s) => s.id === afterId) : -1
  // default: before testing (the last step) for templates, at the end for custom
  const testingIdx = steps.findIndex((s) => s.key === 'testing')
  const insertAt = afterIdx >= 0 ? afterIdx + 1 : t && testingIdx >= 0 ? testingIdx : steps.length
  const fnSites = await siteByFunction(tenantId)
  return db.transaction(async (tx) => {
    for (const s of steps.slice(insertAt)) {
      await tx
        .update(processSteps)
        .set({ position: s.position + 1 })
        .where(and(eq(processSteps.tenantId, tenantId), eq(processSteps.id, s.id)))
    }
    const position = insertAt < steps.length ? (steps[insertAt]?.position ?? insertAt) : steps.length
    const values = t
      ? stepValues(tenantId, map.id, position, t, product.defaultDataSet, fnSites.get(t.siteFunction) ?? null)
      : {
          tenantId,
          mapId: map.id,
          position,
          key: `custom_${Date.now().toString(36)}`,
          name: input.name?.trim() || 'Custom step',
          nameZh: input.nameZh?.trim() || null,
          siteId: null,
          cadence: 'per_heat',
          attributeKeys: [],
          ownerType: null,
          ownerUserId: null,
          ownerPartyId: null,
        }
    const [row] = await tx.insert(processSteps).values(values).returning()
    return { map, step: row }
  })
}

export async function moveStep(tenantId: string, productId: string, stepId: string, dir: -1 | 1) {
  const { map, idMap } = await editableMap(tenantId, productId)
  const steps = await mapSteps(tenantId, map.id)
  const target = idMap.get(stepId) ?? stepId
  const i = steps.findIndex((s) => s.id === target)
  const j = i + dir
  const a = steps[i]
  const b = steps[j]
  if (i < 0 || !a || !b) return { map }
  await db.transaction(async (tx) => {
    await tx
      .update(processSteps)
      .set({ position: b.position })
      .where(and(eq(processSteps.tenantId, tenantId), eq(processSteps.id, a.id)))
    await tx
      .update(processSteps)
      .set({ position: a.position })
      .where(and(eq(processSteps.tenantId, tenantId), eq(processSteps.id, b.id)))
  })
  return { map }
}

export async function removeStep(tenantId: string, productId: string, stepId: string) {
  const { map, idMap } = await editableMap(tenantId, productId)
  const target = idMap.get(stepId) ?? stepId
  await db
    .delete(processSteps)
    .where(and(eq(processSteps.tenantId, tenantId), eq(processSteps.mapId, map.id), eq(processSteps.id, target)))
  const steps = await mapSteps(tenantId, map.id)
  await db.transaction(async (tx) => {
    for (const [i, s] of steps.entries()) {
      if (s.position !== i)
        await tx
          .update(processSteps)
          .set({ position: i })
          .where(and(eq(processSteps.tenantId, tenantId), eq(processSteps.id, s.id)))
    }
  })
  return { map }
}

/** Publish the latest draft: it becomes active, older active versions are superseded. */
export async function publishMap(tenantId: string, productId: string) {
  const cur = await latestMap(tenantId, productId)
  if (!cur) throw new Error('not_found')
  if (cur.status === 'active') return cur
  await db.transaction(async (tx) => {
    await tx
      .update(processMaps)
      .set({ status: 'superseded' })
      .where(
        and(
          eq(processMaps.tenantId, tenantId),
          eq(processMaps.productId, productId),
          eq(processMaps.status, 'active'),
          ne(processMaps.id, cur.id),
        ),
      )
    await tx
      .update(processMaps)
      .set({ status: 'active' })
      .where(and(eq(processMaps.tenantId, tenantId), eq(processMaps.id, cur.id)))
  })
  return { ...cur, status: 'active' }
}

// ─── View model for the editor ───────────────────────────────────────────────

export interface StepView {
  step: ProcessStepRow
  siteName: string | null
  siteNameZh: string | null
  owner:
    | { type: 'user'; id: string; name: string }
    | { type: 'party'; id: string; name: string; nameZh: string | null; kind: OwnerKind }
    | null
  filled: number
  total: number
}

export async function getProcessEditorData(tenantId: string, productId: string) {
  const product = await getProduct(tenantId, productId)
  if (!product) return null
  const map = await latestMap(tenantId, productId)
  const steps = map ? await mapSteps(tenantId, map.id) : []
  const versions = await db
    .select({
      id: processMaps.id,
      version: processMaps.version,
      status: processMaps.status,
      createdAt: processMaps.createdAt,
    })
    .from(processMaps)
    .where(and(eq(processMaps.tenantId, tenantId), eq(processMaps.productId, productId)))
    .orderBy(desc(processMaps.version))

  const siteRows = await db
    .select({ id: sites.id, name: sites.name, nameZh: sites.nameZh, function: sites.function, partyId: sites.partyId })
    .from(sites)
    .where(eq(sites.tenantId, tenantId))
  const partyRows = await db
    .select({
      id: parties.id,
      name: parties.name,
      nameZh: parties.nameZh,
      kind: parties.kind,
      roles: parties.roles,
      tier: parties.tier,
      status: parties.status,
    })
    .from(parties)
    .where(and(eq(parties.tenantId, tenantId), inArray(parties.kind, ['supplier', 'third_party'])))
  const userRows = await db
    .select({ id: users.id, name: users.name, email: users.email, title: users.title })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(and(eq(memberships.tenantId, tenantId), eq(memberships.kind, 'internal')))

  // latest heat → first descendant coil (falls back to the heat itself)
  const [heat] = await db
    .select()
    .from(traceUnits)
    .where(and(eq(traceUnits.tenantId, tenantId), eq(traceUnits.productId, productId), eq(traceUnits.kind, 'heat')))
    .orderBy(desc(traceUnits.producedAt), desc(traceUnits.createdAt))
    .limit(1)
  let resolved: Record<string, unknown> = {}
  if (heat) {
    let leaf = heat.id
    for (let depth = 0; depth < 4; depth++) {
      const [child] = await db
        .select({ id: traceUnits.id })
        .from(traceUnits)
        .where(and(eq(traceUnits.tenantId, tenantId), eq(traceUnits.parentId, leaf)))
        .orderBy(asc(traceUnits.code))
        .limit(1)
      if (!child) break
      leaf = child.id
    }
    const ctx = await productContextSubjects(tenantId, productId)
    resolved = await resolveAttributes(tenantId, { productId, traceUnitId: leaf, ...ctx })
  }

  const siteById = new Map(siteRows.map((s) => [s.id, s]))
  const partyById = new Map(partyRows.map((p) => [p.id, p]))
  const userById = new Map(userRows.map((u) => [u.id, u]))

  const stepViews: StepView[] = steps.map((step) => {
    const site = step.siteId ? siteById.get(step.siteId) : undefined
    let owner: StepView['owner'] = null
    if (step.ownerType === 'party' && step.ownerPartyId) {
      const p = partyById.get(step.ownerPartyId)
      if (p) owner = { type: 'party', id: p.id, name: p.name, nameZh: p.nameZh, kind: partyOwnerKind(p) }
    } else if (step.ownerType === 'user' && step.ownerUserId) {
      const u = userById.get(step.ownerUserId)
      if (u) owner = { type: 'user', id: u.id, name: u.name }
    }
    const filled = step.attributeKeys.filter((k) => k in resolved).length
    return {
      step,
      siteName: site?.name ?? null,
      siteNameZh: site?.nameZh ?? null,
      owner,
      filled,
      total: step.attributeKeys.length,
    }
  })

  const heats = await db
    .select({ id: traceUnits.id, code: traceUnits.code, kind: traceUnits.kind })
    .from(traceUnits)
    .where(and(eq(traceUnits.tenantId, tenantId), eq(traceUnits.productId, productId)))
    .orderBy(desc(traceUnits.producedAt), asc(traceUnits.code))
    .limit(60)

  return {
    product,
    map,
    versions,
    steps: stepViews,
    sites: siteRows,
    parties: partyRows.map((p) => ({ ...p, ownerKind: partyOwnerKind(p) })),
    users: userRows,
    latestHeat: heat ? { id: heat.id, code: heat.code } : null,
    traceUnits: heats,
  }
}

export async function getStep(tenantId: string, stepId: string) {
  const [s] = await db
    .select()
    .from(processSteps)
    .where(and(eq(processSteps.tenantId, tenantId), eq(processSteps.id, stepId)))
    .limit(1)
  return s ?? null
}
