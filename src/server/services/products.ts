/**
 * Product catalogue service — products, families, product admins, data-set
 * choice and the initial process map created from a route template.
 *
 * Every query is tenant-scoped. Every mutation writes an audit event.
 * Permission checks happen in the calling server action (assertCan).
 */
import 'server-only'
import { and, asc, count, desc, eq, inArray, isNotNull, sql } from 'drizzle-orm'
import { db } from '@/server/db/client'
import {
  dataPoints,
  materials,
  memberships,
  parties,
  passports,
  processMaps,
  processSteps,
  productFamilies,
  products,
  roleAssignments,
  sites,
  users,
  type DataSetVersion,
  type ProductForm,
  type Route,
} from '@/server/db/schema'
import { DATA_SETS } from '@/domain/datasets'
import { OPTIONAL_STEPS, ROUTE_TEMPLATES } from '@/domain/process-templates'
import { attributeKeysForStep, templateStepsFor } from '@/app/console/products/_lib/catalog'
import { appendAudit } from '@/server/services/audit'
import { recordPlatformEvent } from '@/server/services/platform-events'

export interface Actor {
  tenantId: string
  userId: string
}

export interface PersonRef {
  userId: string
  name: string
  email: string
}

export interface ProductListItem {
  id: string
  name: string
  nameZh: string | null
  gradeEn: string
  gradeGb: string | null
  standard: string | null
  cnCode: string | null
  form: ProductForm
  route: Route
  defaultDataSet: DataSetVersion
  referencePcf: number | null
  status: string
  familyId: string | null
  familyName: string | null
  familyNameZh: string | null
  passportsTotal: number
  passportsPublished: number
  admins: PersonRef[]
  supplierCount: number
}

// ─── Reads ───────────────────────────────────────────────────────────────────

export async function listFamilies(tenantId: string) {
  return db
    .select()
    .from(productFamilies)
    .where(eq(productFamilies.tenantId, tenantId))
    .orderBy(asc(productFamilies.name))
}

export async function countProducts(tenantId: string): Promise<number> {
  const [row] = await db.select({ n: count() }).from(products).where(eq(products.tenantId, tenantId))
  return row?.n ?? 0
}

async function productAdmins(tenantId: string, productIds: string[]): Promise<Map<string, PersonRef[]>> {
  const out = new Map<string, PersonRef[]>()
  if (productIds.length === 0) return out
  const rows = await db
    .select({ productId: roleAssignments.scopeId, userId: users.id, name: users.name, email: users.email })
    .from(roleAssignments)
    .innerJoin(users, eq(users.id, roleAssignments.userId))
    .where(
      and(
        eq(roleAssignments.tenantId, tenantId),
        eq(roleAssignments.role, 'product_admin'),
        eq(roleAssignments.scopeType, 'product'),
        inArray(roleAssignments.scopeId, productIds),
      ),
    )
    .orderBy(asc(users.name))
  for (const r of rows) {
    if (!r.productId) continue
    const list = out.get(r.productId) ?? []
    if (!list.some((p) => p.userId === r.userId)) list.push({ userId: r.userId, name: r.name, email: r.email })
    out.set(r.productId, list)
  }
  return out
}

/** Supplier parties linked to each product through the owner of its process steps. */
async function productSupplierIds(tenantId: string, productIds: string[]): Promise<Map<string, Set<string>>> {
  const out = new Map<string, Set<string>>()
  if (productIds.length === 0) return out
  const rows = await db
    .selectDistinct({ productId: processMaps.productId, partyId: processSteps.ownerPartyId })
    .from(processSteps)
    .innerJoin(processMaps, eq(processMaps.id, processSteps.mapId))
    .innerJoin(parties, and(eq(parties.id, processSteps.ownerPartyId), eq(parties.tenantId, tenantId)))
    .where(
      and(
        eq(processSteps.tenantId, tenantId),
        eq(processMaps.tenantId, tenantId),
        inArray(processMaps.productId, productIds),
        isNotNull(processSteps.ownerPartyId),
        sql`${parties.kind} <> 'producer'`,
      ),
    )
  for (const r of rows) {
    if (!r.partyId) continue
    const set = out.get(r.productId) ?? new Set<string>()
    set.add(r.partyId)
    out.set(r.productId, set)
  }
  return out
}

export async function listProducts(tenantId: string): Promise<ProductListItem[]> {
  const rows = await db
    .select({ p: products, familyName: productFamilies.name, familyNameZh: productFamilies.nameZh })
    .from(products)
    .leftJoin(productFamilies, and(eq(productFamilies.id, products.familyId), eq(productFamilies.tenantId, tenantId)))
    .where(eq(products.tenantId, tenantId))
    .orderBy(asc(products.createdAt))
  const ids = rows.map((r) => r.p.id)

  const counts = ids.length
    ? await db
        .select({
          productId: passports.productId,
          total: count(),
          published: sql<number>`count(*) filter (where ${passports.state} = 'published')`.mapWith(Number),
        })
        .from(passports)
        .where(and(eq(passports.tenantId, tenantId), inArray(passports.productId, ids)))
        .groupBy(passports.productId)
    : []
  const countBy = new Map(counts.map((c) => [c.productId, c]))
  const [admins, suppliers] = await Promise.all([productAdmins(tenantId, ids), productSupplierIds(tenantId, ids)])

  return rows.map(({ p, familyName, familyNameZh }) => ({
    id: p.id,
    name: p.name,
    nameZh: p.nameZh,
    gradeEn: p.gradeEn,
    gradeGb: p.gradeGb,
    standard: p.standard,
    cnCode: p.cnCode,
    form: p.form,
    route: p.route,
    defaultDataSet: p.defaultDataSet,
    referencePcf: p.referencePcf,
    status: p.status,
    familyId: p.familyId,
    familyName: familyName ?? null,
    familyNameZh: familyNameZh ?? null,
    passportsTotal: countBy.get(p.id)?.total ?? 0,
    passportsPublished: countBy.get(p.id)?.published ?? 0,
    admins: admins.get(p.id) ?? [],
    supplierCount: suppliers.get(p.id)?.size ?? 0,
  }))
}

export async function getProduct(tenantId: string, id: string) {
  const [row] = await db
    .select()
    .from(products)
    .where(and(eq(products.tenantId, tenantId), eq(products.id, id)))
    .limit(1)
  return row ?? null
}

/** Attributes the product record itself answers (no data point needed). */
const DERIVED_FROM_PRODUCT = new Set([
  'identity.model_id',
  'identity.cn_code',
  'identity.operator_id',
  'product.grade',
  'product.standard',
  'product.form',
  'origin.route',
  'origin.country',
])
/** Attributes that are inherently per batch (heat / coil). */
const BATCH_KEYS = new Set([
  'identity.upi',
  'identity.heat_number',
  'origin.manufacturing_date',
  'carbon.performance_class',
])

export interface CoverageSummary {
  mandatory: number
  productLevel: number
  batchLevel: number
  toCollect: number
  /** attribute keys per bucket, for detail rendering */
  productKeys: string[]
  batchKeys: string[]
  collectKeys: string[]
}

export async function productCoverage(
  tenantId: string,
  productId: string,
  version: DataSetVersion,
): Promise<CoverageSummary> {
  const set = DATA_SETS[version]
  const mandatory = set.attributes.filter((a) => a.necessity === 'mandatory')
  const dps = await db
    .selectDistinct({ key: dataPoints.attributeKey })
    .from(dataPoints)
    .where(
      and(
        eq(dataPoints.tenantId, tenantId),
        eq(dataPoints.subjectType, 'product'),
        eq(dataPoints.subjectId, productId),
        sql`${dataPoints.verification} <> 'rejected'`,
      ),
    )
  const have = new Set(dps.map((d) => d.key))
  const perHeatSteps = new Set(
    Object.values(ROUTE_TEMPLATES)
      .flat()
      .concat(OPTIONAL_STEPS)
      .filter((s) => s.cadence === 'per_heat')
      .map((s) => s.key),
  )
  const productKeys: string[] = []
  const batchKeys: string[] = []
  const collectKeys: string[] = []
  for (const a of mandatory) {
    if (have.has(a.key) || DERIVED_FROM_PRODUCT.has(a.key)) productKeys.push(a.key)
    else if (BATCH_KEYS.has(a.key) || (a.defaultStep && perHeatSteps.has(a.defaultStep))) batchKeys.push(a.key)
    else collectKeys.push(a.key)
  }
  return {
    mandatory: mandatory.length,
    productLevel: productKeys.length,
    batchLevel: batchKeys.length,
    toCollect: collectKeys.length,
    productKeys,
    batchKeys,
    collectKeys,
  }
}

export interface ProcessSummaryStep {
  id: string
  position: number
  key: string
  name: string
  nameZh: string | null
  cadence: string
  attributeCount: number
  siteName: string | null
  siteNameZh: string | null
  ownerType: 'user' | 'party' | null
  ownerName: string | null
  ownerNameZh: string | null
}

export async function productProcessSummary(tenantId: string, productId: string) {
  const [map] = await db
    .select()
    .from(processMaps)
    .where(and(eq(processMaps.tenantId, tenantId), eq(processMaps.productId, productId)))
    .orderBy(desc(processMaps.version))
    .limit(1)
  if (!map) return null
  const steps = await db
    .select({
      s: processSteps,
      siteName: sites.name,
      siteNameZh: sites.nameZh,
      userName: users.name,
      partyName: parties.name,
      partyNameZh: parties.nameZh,
    })
    .from(processSteps)
    .leftJoin(sites, and(eq(sites.id, processSteps.siteId), eq(sites.tenantId, tenantId)))
    .leftJoin(users, eq(users.id, processSteps.ownerUserId))
    .leftJoin(parties, and(eq(parties.id, processSteps.ownerPartyId), eq(parties.tenantId, tenantId)))
    .where(and(eq(processSteps.tenantId, tenantId), eq(processSteps.mapId, map.id)))
    .orderBy(asc(processSteps.position))
  const out: ProcessSummaryStep[] = steps.map(({ s, siteName, siteNameZh, userName, partyName, partyNameZh }) => ({
    id: s.id,
    position: s.position,
    key: s.key,
    name: s.name,
    nameZh: s.nameZh,
    cadence: s.cadence,
    attributeCount: s.attributeKeys.length,
    siteName: siteName ?? null,
    siteNameZh: siteNameZh ?? null,
    ownerType: s.ownerType ?? null,
    ownerName: s.ownerType === 'party' ? (partyName ?? null) : s.ownerType === 'user' ? (userName ?? null) : null,
    ownerNameZh: s.ownerType === 'party' ? (partyNameZh ?? null) : null,
  }))
  return { map, steps: out }
}

export async function productSuppliers(tenantId: string, productId: string) {
  const ids = [...((await productSupplierIds(tenantId, [productId])).get(productId) ?? new Set<string>())]
  if (ids.length === 0) return []
  const [ps, mats, stepRows] = await Promise.all([
    db
      .select()
      .from(parties)
      .where(and(eq(parties.tenantId, tenantId), inArray(parties.id, ids)))
      .orderBy(asc(parties.tier), asc(parties.name)),
    db
      .select()
      .from(materials)
      .where(and(eq(materials.tenantId, tenantId), inArray(materials.supplierPartyId, ids))),
    db
      .select({ partyId: processSteps.ownerPartyId, name: processSteps.name, nameZh: processSteps.nameZh })
      .from(processSteps)
      .innerJoin(processMaps, eq(processMaps.id, processSteps.mapId))
      .where(
        and(
          eq(processSteps.tenantId, tenantId),
          eq(processMaps.productId, productId),
          inArray(processSteps.ownerPartyId, ids),
        ),
      ),
  ])
  return ps.map((p) => ({
    party: p,
    materials: mats.filter((m) => m.supplierPartyId === p.id),
    steps: stepRows.filter((s) => s.partyId === p.id).map((s) => ({ name: s.name, nameZh: s.nameZh })),
  }))
}

export async function productPassports(tenantId: string, productId: string) {
  return db
    .select()
    .from(passports)
    .where(and(eq(passports.tenantId, tenantId), eq(passports.productId, productId)))
    .orderBy(desc(passports.createdAt))
}

export async function productAdminList(tenantId: string, productId: string) {
  return db
    .select({
      assignmentId: roleAssignments.id,
      userId: users.id,
      name: users.name,
      email: users.email,
      title: users.title,
      createdAt: roleAssignments.createdAt,
      validUntil: roleAssignments.validUntil,
    })
    .from(roleAssignments)
    .innerJoin(users, eq(users.id, roleAssignments.userId))
    .where(
      and(
        eq(roleAssignments.tenantId, tenantId),
        eq(roleAssignments.role, 'product_admin'),
        eq(roleAssignments.scopeType, 'product'),
        eq(roleAssignments.scopeId, productId),
      ),
    )
    .orderBy(asc(users.name))
}

/** Internal members of the tenant (for "assign existing member" pickers). */
export async function listInternalMembers(tenantId: string) {
  return db
    .select({ userId: users.id, name: users.name, email: users.email, title: users.title })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(and(eq(memberships.tenantId, tenantId), eq(memberships.kind, 'internal'), eq(memberships.status, 'active')))
    .orderBy(asc(users.name))
}

// ─── Mutations ───────────────────────────────────────────────────────────────

export interface CreateProductInput {
  familyId: string | null
  newFamilyName: string | null
  newFamilyNameZh: string | null
  name: string
  nameZh: string | null
  gradeEn: string
  gradeGb: string | null
  standard: string | null
  cnCode: string
  form: ProductForm
  route: Route
  gtin: string | null
  description: string | null
  descriptionZh: string | null
  referencePcf: number | null
  defaultDataSet: DataSetVersion
  createProcessMap: boolean
}

export async function createProduct(
  actor: Actor,
  input: CreateProductInput,
): Promise<{ id: string; mapId: string | null }> {
  const result = await db.transaction(async (tx) => {
    let familyId = input.familyId
    if (familyId) {
      const [fam] = await tx
        .select({ id: productFamilies.id })
        .from(productFamilies)
        .where(and(eq(productFamilies.tenantId, actor.tenantId), eq(productFamilies.id, familyId)))
        .limit(1)
      if (!fam) familyId = null
    }
    if (!familyId && input.newFamilyName) {
      const [fam] = await tx
        .insert(productFamilies)
        .values({
          tenantId: actor.tenantId,
          name: input.newFamilyName,
          nameZh: input.newFamilyNameZh,
          form: input.form,
        })
        .returning({ id: productFamilies.id })
      familyId = fam?.id ?? null
    }

    const [p] = await tx
      .insert(products)
      .values({
        tenantId: actor.tenantId,
        familyId,
        name: input.name,
        nameZh: input.nameZh,
        gradeEn: input.gradeEn,
        gradeGb: input.gradeGb,
        standard: input.standard,
        cnCode: input.cnCode,
        form: input.form,
        route: input.route,
        gtin: input.gtin,
        description: input.description,
        descriptionZh: input.descriptionZh,
        referencePcf: input.referencePcf,
        defaultDataSet: input.defaultDataSet,
      })
      .returning({ id: products.id })
    if (!p) throw new Error('insert_failed')

    let mapId: string | null = null
    if (input.createProcessMap) {
      const [map] = await tx
        .insert(processMaps)
        .values({ tenantId: actor.tenantId, productId: p.id, version: 1, routeTemplate: input.route })
        .returning({ id: processMaps.id })
      mapId = map?.id ?? null
      if (mapId) {
        const tenantSites = await tx
          .select({ id: sites.id, fn: sites.function })
          .from(sites)
          .where(eq(sites.tenantId, actor.tenantId))
          .orderBy(asc(sites.createdAt))
        const steps = templateStepsFor(input.route, input.form)
        await tx.insert(processSteps).values(
          steps.map((s, i) => ({
            tenantId: actor.tenantId,
            mapId: mapId as string,
            position: i + 1,
            key: s.key,
            name: s.name,
            nameZh: s.nameZh,
            siteId: tenantSites.find((x) => x.fn === s.siteFunction)?.id ?? null,
            cadence: s.cadence,
            attributeKeys: attributeKeysForStep(s.key, input.defaultDataSet),
          })),
        )
      }
    }
    return { id: p.id, mapId, familyId }
  })

  await appendAudit({
    tenantId: actor.tenantId,
    actorUserId: actor.userId,
    action: 'product.created',
    entityType: 'product',
    entityId: result.id,
    data: {
      name: input.name,
      gradeEn: input.gradeEn,
      route: input.route,
      dataSet: input.defaultDataSet,
      familyId: result.familyId,
      processMapId: result.mapId,
    },
  })
  if (result.mapId) {
    await appendAudit({
      tenantId: actor.tenantId,
      actorUserId: actor.userId,
      action: 'process_map.created',
      entityType: 'process_map',
      entityId: result.mapId,
      data: { productId: result.id, routeTemplate: input.route },
    })
  }
  await recordPlatformEvent({
    tenantId: actor.tenantId,
    actorUserId: actor.userId,
    type: 'product.created',
    summary: `Product created: ${input.name} (${input.gradeEn})`,
    data: { productId: result.id, route: input.route, dataSet: input.defaultDataSet },
  })
  return { id: result.id, mapId: result.mapId }
}

export interface UpdateProductInput {
  name: string
  nameZh: string | null
  gradeEn: string
  gradeGb: string | null
  standard: string | null
  cnCode: string
  gtin: string | null
  description: string | null
  descriptionZh: string | null
  referencePcf: number | null
}

export async function updateProduct(actor: Actor, id: string, input: UpdateProductInput): Promise<boolean> {
  const rows = await db
    .update(products)
    .set(input)
    .where(and(eq(products.tenantId, actor.tenantId), eq(products.id, id)))
    .returning({ id: products.id })
  if (rows.length === 0) return false
  await appendAudit({
    tenantId: actor.tenantId,
    actorUserId: actor.userId,
    action: 'product.updated',
    entityType: 'product',
    entityId: id,
    data: { ...input },
  })
  return true
}

export async function setDefaultDataSet(actor: Actor, id: string, version: DataSetVersion): Promise<boolean> {
  const current = await getProduct(actor.tenantId, id)
  if (!current) return false
  if (current.defaultDataSet === version) return true
  await db
    .update(products)
    .set({ defaultDataSet: version })
    .where(and(eq(products.tenantId, actor.tenantId), eq(products.id, id)))
  await appendAudit({
    tenantId: actor.tenantId,
    actorUserId: actor.userId,
    action: 'product.data_set_changed',
    entityType: 'product',
    entityId: id,
    data: { from: current.defaultDataSet, to: version },
  })
  return true
}

export async function assignProductAdmin(
  actor: Actor,
  productId: string,
  userId: string,
): Promise<'ok' | 'exists' | 'not_member'> {
  const [member] = await db
    .select({ id: memberships.id })
    .from(memberships)
    .where(
      and(eq(memberships.tenantId, actor.tenantId), eq(memberships.userId, userId), eq(memberships.kind, 'internal')),
    )
    .limit(1)
  if (!member) return 'not_member'
  const [existing] = await db
    .select({ id: roleAssignments.id })
    .from(roleAssignments)
    .where(
      and(
        eq(roleAssignments.tenantId, actor.tenantId),
        eq(roleAssignments.userId, userId),
        eq(roleAssignments.role, 'product_admin'),
        eq(roleAssignments.scopeType, 'product'),
        eq(roleAssignments.scopeId, productId),
      ),
    )
    .limit(1)
  if (existing) return 'exists'
  const [row] = await db
    .insert(roleAssignments)
    .values({
      tenantId: actor.tenantId,
      userId,
      role: 'product_admin',
      scopeType: 'product',
      scopeId: productId,
      grantedBy: actor.userId,
    })
    .returning({ id: roleAssignments.id })
  await appendAudit({
    tenantId: actor.tenantId,
    actorUserId: actor.userId,
    action: 'role.granted',
    entityType: 'role_assignment',
    entityId: row?.id,
    data: { userId, role: 'product_admin', scopeType: 'product', scopeId: productId },
  })
  return 'ok'
}

export async function removeProductAdmin(actor: Actor, productId: string, assignmentId: string): Promise<boolean> {
  const rows = await db
    .delete(roleAssignments)
    .where(
      and(
        eq(roleAssignments.tenantId, actor.tenantId),
        eq(roleAssignments.id, assignmentId),
        eq(roleAssignments.role, 'product_admin'),
        eq(roleAssignments.scopeId, productId),
      ),
    )
    .returning({ id: roleAssignments.id, userId: roleAssignments.userId })
  const row = rows[0]
  if (!row) return false
  await appendAudit({
    tenantId: actor.tenantId,
    actorUserId: actor.userId,
    action: 'role.revoked',
    entityType: 'role_assignment',
    entityId: row.id,
    data: { userId: row.userId, role: 'product_admin', scopeType: 'product', scopeId: productId },
  })
  return true
}
