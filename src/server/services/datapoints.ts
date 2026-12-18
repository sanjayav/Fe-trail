/**
 * Data points — the provenance core of Fe Trail.
 *
 * PURE server code: no `next/*`, no `revalidatePath`, no `server-only` import
 * here. The seed (tsx) and the passport issuer call into this module; callers
 * revalidate themselves.
 *
 * Conventions (see CONVENTIONS.md → "Data model conventions"):
 *  - A data point is addressed by (subjectType, subjectId, attributeKey).
 *  - Rows are append-only. A new submission inserts a row whose `supersedesId`
 *    points to the previous current row. Only the verification fields are ever
 *    updated (on review).
 *  - `value` is stored as `{ v }`, or `{ fileId, name }` for file attributes.
 *  - `rowHash` = sha256(JCS(canonical row)), and the canonical row includes the
 *    previous row's hash, so every attribute's history is a hash chain.
 */
import { randomUUID } from 'node:crypto'
import { and, desc, eq, inArray, or, sql, type SQL } from 'drizzle-orm'
import { db } from '@/server/db/client'
import {
  dataPoints,
  files,
  parties,
  passports,
  passportVersions,
  processMaps,
  processSteps,
  products,
  sites,
  tenants,
  traceUnits,
  users,
  type DataSetVersion,
  type SourceKind,
  type Verification,
} from '@/server/db/schema'
import { ATTRIBUTE_BY_KEY, DATA_SETS, type AttrGroup, type AttributeDef } from '@/domain/datasets'
import { canonicalize, sha256Hex } from '@/server/trust/sign'

export type SubjectType = 'product' | 'trace_unit' | 'passport' | 'party' | 'site'
export const SUBJECT_TYPES: SubjectType[] = ['product', 'trace_unit', 'passport', 'party', 'site']

export type DataPointRow = typeof dataPoints.$inferSelect

export interface ResolvedValue {
  /** unwrapped scalar (`{ v }` → v); file attributes keep `{ fileId, name }` */
  value: unknown
  unit: string | null
  sourceKind: SourceKind
  verification: Verification
  subjectType: SubjectType
  subjectId: string
  dataPointId: string
  /** display name of the submitter: user name, else party name */
  submittedBy: string | null
  evidenceFileId: string | null
  recordedAt: Date
  // extras (not part of the minimum contract, handy for UIs)
  attributeKey: string
  submittedByUserId: string | null
  submittedByPartyId: string | null
  taskId: string | null
  rowHash: string
}

export interface ResolveInput {
  passportId?: string | null
  traceUnitId?: string | null
  productId: string
  siteIds?: string[]
  partyIds?: string[]
}

// ─── value helpers ───────────────────────────────────────────────────────────

export type StoredValue = { v: string | number | boolean } | { fileId: string; name: string }

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x)
}

/** Normalise any input into the stored `{ v }` / `{ fileId, name }` shape. */
export function toStoredValue(value: unknown): StoredValue {
  if (isRecord(value)) {
    if (typeof value.fileId === 'string') {
      return { fileId: value.fileId, name: typeof value.name === 'string' ? value.name : 'file' }
    }
    if ('v' in value) {
      const v = value.v
      if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return { v }
      return { v: String(v) }
    }
  }
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return { v: value }
  if (value instanceof Date) return { v: value.toISOString().slice(0, 10) }
  return { v: String(value) }
}

/** Unwrap a stored value for display / resolution. */
export function unwrapValue(stored: unknown): unknown {
  if (isRecord(stored)) {
    if (typeof stored.fileId === 'string') return { fileId: stored.fileId, name: stored.name }
    if ('v' in stored) return stored.v
  }
  return stored
}

/** Human string for a stored value (file → its name). */
export function formatValue(stored: unknown): string {
  const v = unwrapValue(stored)
  if (isRecord(v)) return typeof v.name === 'string' ? v.name : ''
  if (v === null || v === undefined) return ''
  return String(v)
}

export function isFileValue(stored: unknown): stored is { fileId: string; name: string } {
  return isRecord(stored) && typeof stored.fileId === 'string'
}

// ─── trace chain ─────────────────────────────────────────────────────────────

export type TraceUnitRow = typeof traceUnits.$inferSelect

/** The trace unit and its ancestors, nearest first (coil → slab → heat). */
export async function traceChain(tenantId: string, traceUnitId: string): Promise<TraceUnitRow[]> {
  return (await traceChains(tenantId, [traceUnitId])).get(traceUnitId) ?? []
}

const MAX_CHAIN = 12

/**
 * `traceChain` for many trace units at once: one query per tree level instead
 * of one per unit per level. `known` rows (already loaded for this tenant) are
 * used without a round trip.
 */
export async function traceChains(
  tenantId: string,
  traceUnitIds: readonly string[],
  known: Iterable<TraceUnitRow> = [],
): Promise<Map<string, TraceUnitRow[]>> {
  const byId = new Map<string, TraceUnitRow>()
  for (const row of known) if (row.tenantId === tenantId) byId.set(row.id, row)
  const absent = new Set<string>()
  const starts = [...new Set(traceUnitIds)]

  const walk = (start: string): { chain: TraceUnitRow[]; pending: string | null } => {
    const chain: TraceUnitRow[] = []
    const seen = new Set<string>()
    let next: string | null = start
    while (next && !seen.has(next) && chain.length < MAX_CHAIN) {
      seen.add(next)
      const row = byId.get(next)
      if (!row) return { chain, pending: absent.has(next) ? null : next }
      chain.push(row)
      next = row.parentId
    }
    return { chain, pending: null }
  }

  for (let level = 0; level < MAX_CHAIN; level++) {
    const pending = new Set<string>()
    for (const start of starts) {
      const { pending: id } = walk(start)
      if (id) pending.add(id)
    }
    if (pending.size === 0) break
    const rows = await db
      .select()
      .from(traceUnits)
      .where(and(eq(traceUnits.tenantId, tenantId), inArray(traceUnits.id, [...pending])))
    for (const row of rows) byId.set(row.id, row)
    for (const id of pending) if (!byId.has(id)) absent.add(id)
  }

  return new Map(starts.map((start) => [start, walk(start).chain]))
}

// ─── resolveAttributes ───────────────────────────────────────────────────────

interface Subject {
  type: SubjectType
  id: string
}

/**
 * Resolve every attribute for a passport context.
 *
 * Per attribute: per subject take the latest non-rejected row (= current, or
 * the last good value when the newest submission was rejected), then pick the
 * first subject by precedence: passport → coil → slab → heat → product → site
 * → party.
 */
export async function resolveAttributes(tenantId: string, input: ResolveInput): Promise<Record<string, ResolvedValue>> {
  const [out] = await resolveAttributesMany(tenantId, [input])
  return out ?? {}
}

/**
 * `resolveAttributes` for many contexts with one data-point query. Pass
 * `chains` (from `traceChains`) when the trace chains are already loaded.
 */
export async function resolveAttributesMany(
  tenantId: string,
  inputs: readonly ResolveInput[],
  opts: { chains?: Map<string, TraceUnitRow[]> } = {},
): Promise<Record<string, ResolvedValue>[]> {
  if (inputs.length === 0) return []
  const traceIds = inputs.map((i) => i.traceUnitId).filter((x): x is string => !!x)
  const missing = traceIds.filter((id) => !opts.chains?.has(id))
  const loaded = missing.length ? await traceChains(tenantId, missing) : new Map<string, TraceUnitRow[]>()
  const chainOf = (id: string) => opts.chains?.get(id) ?? loaded.get(id) ?? []

  const subjectLists = inputs.map((input) => {
    const subjects: Subject[] = []
    if (input.passportId) subjects.push({ type: 'passport', id: input.passportId })
    if (input.traceUnitId) {
      const chain = chainOf(input.traceUnitId)
      for (const tu of chain) subjects.push({ type: 'trace_unit', id: tu.id })
      if (chain.length === 0) subjects.push({ type: 'trace_unit', id: input.traceUnitId })
    }
    subjects.push({ type: 'product', id: input.productId })
    for (const s of input.siteIds ?? []) subjects.push({ type: 'site', id: s })
    for (const p of input.partyIds ?? []) subjects.push({ type: 'party', id: p })
    return subjects
  })

  const union = new Map<string, Subject>()
  for (const list of subjectLists) for (const s of list) union.set(`${s.type}:${s.id}`, s)
  const rows = await currentRowsFor(tenantId, [...union.values()])

  return subjectLists.map((subjects) => {
    const rank = new Map<string, number>()
    subjects.forEach((s, i) => {
      const k = `${s.type}:${s.id}`
      if (!rank.has(k)) rank.set(k, i)
    })
    // pick best (lowest rank) per attribute
    const best = new Map<string, { r: number; row: JoinedRow }>()
    for (const row of rows) {
      const r = rank.get(`${row.dp.subjectType}:${row.dp.subjectId}`)
      if (r === undefined) continue
      const cur = best.get(row.dp.attributeKey)
      if (!cur || r < cur.r) best.set(row.dp.attributeKey, { r, row })
    }
    const out: Record<string, ResolvedValue> = {}
    for (const [key, { row }] of best) out[key] = toResolved(row)
    return out
  })
}

interface JoinedRow {
  dp: DataPointRow
  userName: string | null
  partyName: string | null
}

function toResolved({ dp, userName, partyName }: JoinedRow): ResolvedValue {
  return {
    value: unwrapValue(dp.value),
    unit: dp.unit,
    sourceKind: dp.sourceKind,
    verification: dp.verification,
    subjectType: dp.subjectType as SubjectType,
    subjectId: dp.subjectId,
    dataPointId: dp.id,
    submittedBy: userName ?? partyName ?? null,
    evidenceFileId: dp.evidenceFileId,
    recordedAt: dp.createdAt,
    attributeKey: dp.attributeKey,
    submittedByUserId: dp.submittedByUserId,
    submittedByPartyId: dp.submittedByPartyId,
    taskId: dp.taskId,
    rowHash: dp.rowHash,
  }
}

/**
 * For each (subject, attribute) return the latest non-rejected row.
 * Rows come back newest first; the first non-rejected per key wins.
 */
async function currentRowsFor(tenantId: string, subjects: Subject[]): Promise<JoinedRow[]> {
  if (subjects.length === 0) return []
  const byType = new Map<SubjectType, string[]>()
  for (const s of subjects) byType.set(s.type, [...(byType.get(s.type) ?? []), s.id])
  const clauses: SQL[] = []
  for (const [type, ids] of byType) {
    const c = and(eq(dataPoints.subjectType, type), inArray(dataPoints.subjectId, ids))
    if (c) clauses.push(c)
  }
  const rows = await db
    .select({ dp: dataPoints, userName: users.name, partyName: parties.name })
    .from(dataPoints)
    .leftJoin(users, eq(users.id, dataPoints.submittedByUserId))
    .leftJoin(parties, eq(parties.id, dataPoints.submittedByPartyId))
    .where(and(eq(dataPoints.tenantId, tenantId), or(...clauses)))
    .orderBy(desc(dataPoints.createdAt))

  const seen = new Set<string>()
  const out: JoinedRow[] = []
  for (const row of rows) {
    const k = `${row.dp.subjectType}:${row.dp.subjectId}:${row.dp.attributeKey}`
    if (seen.has(k)) continue
    if (row.dp.verification === 'rejected') continue
    seen.add(k)
    out.push(row)
  }
  return out
}

// ─── recordDataPoint ─────────────────────────────────────────────────────────

export interface RecordDataPointInput {
  tenantId: string
  subjectType: SubjectType
  subjectId: string
  attributeKey: string
  /** scalar, `{ v }` or `{ fileId, name }` */
  value: unknown
  unit?: string | null
  sourceKind: SourceKind
  taskId?: string | null
  submittedByUserId?: string | null
  submittedByPartyId?: string | null
  evidenceFileId?: string | null
  /** default by source: lab → third_party_verified, supplier → self_declared, else unverified */
  verification?: Verification
  locale?: 'en' | 'zh-CN' | null
  /** override the timestamp (seed back-dating). Defaults to now. */
  recordedAt?: Date
}

export function defaultVerification(sourceKind: SourceKind): Verification {
  if (sourceKind === 'lab') return 'third_party_verified'
  if (sourceKind === 'supplier') return 'self_declared'
  return 'unverified'
}

/** Canonical form hashed into `rowHash`. Exported so the registry can re-verify rows. */
export function canonicalRow(row: {
  id: string
  tenantId: string
  subjectType: string
  subjectId: string
  attributeKey: string
  value: unknown
  unit: string | null
  sourceKind: string
  taskId: string | null
  submittedByUserId: string | null
  submittedByPartyId: string | null
  supersedesId: string | null
  evidenceFileId: string | null
  createdAt: Date
  prevHash: string | null
}): string {
  return canonicalize({
    id: row.id,
    tenantId: row.tenantId,
    subjectType: row.subjectType,
    subjectId: row.subjectId,
    attributeKey: row.attributeKey,
    value: row.value,
    unit: row.unit,
    sourceKind: row.sourceKind,
    taskId: row.taskId,
    submittedByUserId: row.submittedByUserId,
    submittedByPartyId: row.submittedByPartyId,
    supersedesId: row.supersedesId,
    evidenceFileId: row.evidenceFileId,
    createdAt: row.createdAt.toISOString(),
    prevHash: row.prevHash,
  })
}

/** Append a new data point, superseding the current row for the same subject + key. */
export async function recordDataPoint(input: RecordDataPointInput): Promise<DataPointRow> {
  const [current] = await db
    .select({ id: dataPoints.id, rowHash: dataPoints.rowHash, unit: dataPoints.unit })
    .from(dataPoints)
    .where(
      and(
        eq(dataPoints.tenantId, input.tenantId),
        eq(dataPoints.subjectType, input.subjectType),
        eq(dataPoints.subjectId, input.subjectId),
        eq(dataPoints.attributeKey, input.attributeKey),
      ),
    )
    .orderBy(desc(dataPoints.createdAt))
    .limit(1)

  const id = randomUUID()
  const createdAt = input.recordedAt ?? new Date()
  const value = toStoredValue(input.value)
  const unit = input.unit ?? ATTRIBUTE_BY_KEY[input.attributeKey]?.unit ?? null
  const base = {
    id,
    tenantId: input.tenantId,
    subjectType: input.subjectType,
    subjectId: input.subjectId,
    attributeKey: input.attributeKey,
    value,
    unit,
    sourceKind: input.sourceKind,
    taskId: input.taskId ?? null,
    submittedByUserId: input.submittedByUserId ?? null,
    submittedByPartyId: input.submittedByPartyId ?? null,
    supersedesId: current?.id ?? null,
    evidenceFileId: input.evidenceFileId ?? null,
    createdAt,
  }
  const rowHash = sha256Hex(canonicalRow({ ...base, prevHash: current?.rowHash ?? null }))

  const [row] = await db
    .insert(dataPoints)
    .values({
      ...base,
      locale: input.locale ?? null,
      verification: input.verification ?? defaultVerification(input.sourceKind),
      rowHash,
    })
    .returning()
  if (!row) throw new Error('data point insert failed')
  return row
}

/** Full version history for one subject + attribute, newest first. */
export async function dataPointHistory(
  tenantId: string,
  subjectType: string,
  subjectId: string,
  attributeKey: string,
): Promise<JoinedRow[]> {
  return db
    .select({ dp: dataPoints, userName: users.name, partyName: parties.name })
    .from(dataPoints)
    .leftJoin(users, eq(users.id, dataPoints.submittedByUserId))
    .leftJoin(parties, eq(parties.id, dataPoints.submittedByPartyId))
    .where(
      and(
        eq(dataPoints.tenantId, tenantId),
        eq(dataPoints.subjectType, subjectType),
        eq(dataPoints.subjectId, subjectId),
        eq(dataPoints.attributeKey, attributeKey),
      ),
    )
    .orderBy(desc(dataPoints.createdAt))
}

// ─── completeness ────────────────────────────────────────────────────────────

export interface GroupCompleteness {
  total: number
  filled: number
  verified: number
}

export interface Completeness {
  total: number
  filled: number
  verified: number
  missingMandatory: AttributeDef[]
  missing: AttributeDef[]
  byGroup: Partial<Record<AttrGroup, GroupCompleteness>>
  /** attribute keys satisfied from catalogue / trace records rather than data points */
  derived: string[]
  resolved: Record<string, ResolvedValue>
}

export interface CompletenessInput {
  productId: string
  dataSetVersion: DataSetVersion
  traceUnitId?: string | null
  passportId?: string | null
}

/**
 * Sites and parties linked to a product through its current process map
 * (step sites + party owners). Used as the site/party sources for resolution.
 */
export async function productContextSubjects(
  tenantId: string,
  productId: string,
): Promise<{ siteIds: string[]; partyIds: string[] }> {
  return (await productContextSubjectsMany(tenantId, [productId])).get(productId) ?? { siteIds: [], partyIds: [] }
}

/** `productContextSubjects` for many products in two queries. */
export async function productContextSubjectsMany(
  tenantId: string,
  productIds: readonly string[],
): Promise<Map<string, { siteIds: string[]; partyIds: string[] }>> {
  const ids = [...new Set(productIds)]
  const out = new Map<string, { siteIds: string[]; partyIds: string[] }>()
  for (const id of ids) out.set(id, { siteIds: [], partyIds: [] })
  if (ids.length === 0) return out
  const maps = await db
    .select({ id: processMaps.id, productId: processMaps.productId })
    .from(processMaps)
    .where(and(eq(processMaps.tenantId, tenantId), inArray(processMaps.productId, ids)))
    .orderBy(desc(processMaps.version))
  // latest version per product
  const mapByProduct = new Map<string, string>()
  for (const m of maps) if (!mapByProduct.has(m.productId)) mapByProduct.set(m.productId, m.id)
  if (mapByProduct.size === 0) return out
  const steps = await db
    .select({ mapId: processSteps.mapId, siteId: processSteps.siteId, ownerPartyId: processSteps.ownerPartyId })
    .from(processSteps)
    .where(and(eq(processSteps.tenantId, tenantId), inArray(processSteps.mapId, [...mapByProduct.values()])))
  for (const [productId, mapId] of mapByProduct) {
    const own = steps.filter((st) => st.mapId === mapId)
    out.set(productId, {
      siteIds: [...new Set(own.map((st) => st.siteId).filter((x): x is string => !!x))],
      partyIds: [...new Set(own.map((st) => st.ownerPartyId).filter((x): x is string => !!x))],
    })
  }
  return out
}

interface DerivedSources {
  products: Map<string, typeof products.$inferSelect>
  tenant: typeof tenants.$inferSelect | undefined
  sites: Map<string, { bpns: string | null }>
}

async function loadDerivedSources(
  tenantId: string,
  productIds: readonly string[],
  siteIds: readonly string[],
): Promise<DerivedSources> {
  const pIds = [...new Set(productIds)]
  const sIds = [...new Set(siteIds)]
  const [productRows, [tenant], siteRows] = await Promise.all([
    pIds.length
      ? db
          .select()
          .from(products)
          .where(and(eq(products.tenantId, tenantId), inArray(products.id, pIds)))
      : Promise.resolve([]),
    db.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1),
    sIds.length
      ? db
          .select({ id: sites.id, bpns: sites.bpns })
          .from(sites)
          .where(and(eq(sites.tenantId, tenantId), inArray(sites.id, sIds)))
      : Promise.resolve([]),
  ])
  return {
    products: new Map(productRows.map((p) => [p.id, p])),
    tenant,
    sites: new Map(siteRows.map((s) => [s.id, { bpns: s.bpns }])),
  }
}

function derivedKeysFrom(
  src: DerivedSources,
  productId: string,
  chain: TraceUnitRow[],
  hasPassport: boolean,
): string[] {
  const product = src.products.get(productId)
  const tenant = src.tenant
  const keys: string[] = []
  if (product) {
    keys.push('identity.model_id', 'product.form', 'origin.route')
    if (product.cnCode) keys.push('identity.cn_code')
    if (product.gradeEn) keys.push('product.grade')
    if (product.standard) keys.push('product.standard')
  }
  if (tenant) {
    if (tenant.uscc) keys.push('identity.operator_id')
    if (tenant.country) keys.push('origin.country')
  }
  const heat = chain.find((t) => t.kind === 'heat')
  if (heat) keys.push('identity.heat_number')
  if (hasPassport || chain.length > 0) keys.push('identity.upi')
  if (chain.some((t) => t.producedAt)) keys.push('origin.manufacturing_date')
  const siteId = chain.find((t) => t.siteId)?.siteId
  if (siteId && src.sites.get(siteId)?.bpns) keys.push('identity.facility_id')
  return keys
}

/**
 * Attributes that come from catalogue / organisation / trace records rather
 * than data points (the passport issuer fills them the same way).
 */
export async function derivedAttributeKeys(
  tenantId: string,
  productId: string,
  chain: TraceUnitRow[],
  hasPassport: boolean,
): Promise<string[]> {
  const siteId = chain.find((t) => t.siteId)?.siteId
  const src = await loadDerivedSources(tenantId, [productId], siteId ? [siteId] : [])
  return derivedKeysFrom(src, productId, chain, hasPassport)
}

/** Data-set completeness for a product (optionally a trace unit / passport). */
export async function completeness(tenantId: string, input: CompletenessInput): Promise<Completeness> {
  const [out] = await completenessMany(tenantId, [input])
  if (!out) throw new Error('completeness: no result')
  return out
}

/**
 * `completeness` for many inputs with a fixed number of queries, whatever the
 * input count. `known` trace-unit rows (already loaded) skip their lookups.
 */
export async function completenessMany(
  tenantId: string,
  inputs: readonly CompletenessInput[],
  opts: { known?: Iterable<TraceUnitRow> } = {},
): Promise<Completeness[]> {
  if (inputs.length === 0) return []
  const traceIds = inputs.map((i) => i.traceUnitId).filter((x): x is string => !!x)
  const [chains, ctxByProduct] = await Promise.all([
    traceChains(tenantId, traceIds, opts.known),
    productContextSubjectsMany(
      tenantId,
      inputs.map((i) => i.productId),
    ),
  ])
  const chainOf = (input: CompletenessInput) => (input.traceUnitId ? (chains.get(input.traceUnitId) ?? []) : [])

  const resolveInputs: ResolveInput[] = inputs.map((input) => {
    const ctxSubjects = ctxByProduct.get(input.productId) ?? { siteIds: [], partyIds: [] }
    const siteIds = [...ctxSubjects.siteIds]
    for (const t of chainOf(input)) if (t.siteId && !siteIds.includes(t.siteId)) siteIds.push(t.siteId)
    return {
      passportId: input.passportId ?? null,
      traceUnitId: input.traceUnitId ?? null,
      productId: input.productId,
      siteIds,
      partyIds: ctxSubjects.partyIds,
    }
  })
  const chainSiteIds = inputs.map((i) => chainOf(i).find((t) => t.siteId)?.siteId).filter((x): x is string => !!x)

  const [resolvedAll, src] = await Promise.all([
    resolveAttributesMany(tenantId, resolveInputs, { chains }),
    loadDerivedSources(
      tenantId,
      inputs.map((i) => i.productId),
      chainSiteIds,
    ),
  ])

  return inputs.map((input, idx) => {
    const resolved = resolvedAll[idx] ?? {}
    const derived = derivedKeysFrom(src, input.productId, chainOf(input), !!input.passportId)
    return summarise(input.dataSetVersion, resolved, derived)
  })
}

function summarise(
  dataSetVersion: DataSetVersion,
  resolved: Record<string, ResolvedValue>,
  derived: string[],
): Completeness {
  const set = DATA_SETS[dataSetVersion]
  const derivedSet = new Set(derived)

  let filled = 0
  let verified = 0
  const missingMandatory: AttributeDef[] = []
  const missing: AttributeDef[] = []
  const byGroup: Partial<Record<AttrGroup, GroupCompleteness>> = {}
  for (const attr of set.attributes) {
    const g = byGroup[attr.group] ?? { total: 0, filled: 0, verified: 0 }
    g.total += 1
    const r = resolved[attr.key]
    const isFilled = !!r || derivedSet.has(attr.key)
    const isVerified = r
      ? r.verification === 'reviewed' || r.verification === 'third_party_verified'
      : derivedSet.has(attr.key)
    if (isFilled) {
      filled += 1
      g.filled += 1
    } else {
      missing.push(attr)
      if (attr.necessity === 'mandatory') missingMandatory.push(attr)
    }
    if (isVerified) {
      verified += 1
      g.verified += 1
    }
    byGroup[attr.group] = g
  }
  return {
    total: set.attributes.length,
    filled,
    verified,
    missingMandatory,
    missing,
    byGroup,
    derived: [...derivedSet].filter((k) => set.attributes.some((a) => a.key === k)),
    resolved,
  }
}

// ─── registry & lineage ──────────────────────────────────────────────────────

export interface RegistryFilter {
  subjectType?: SubjectType
  group?: AttrGroup
  verification?: Verification
  sourceKind?: SourceKind
  q?: string
}

export interface RegistryRow {
  id: string
  attributeKey: string
  attr: AttributeDef | null
  subjectType: SubjectType
  subjectId: string
  subjectCode: string | null
  subjectName: string | null
  subjectNameZh: string | null
  subjectKind: string | null
  value: unknown
  unit: string | null
  sourceKind: SourceKind
  verification: Verification
  submittedBy: string | null
  submittedByParty: string | null
  evidenceFileId: string | null
  createdAt: Date
  versions: number
  rowHash: string
}

/** Current (non-superseded) data points across the tenant, decorated for the registry table. */
export async function listRegistry(tenantId: string, filter: RegistryFilter = {}): Promise<RegistryRow[]> {
  const rows = await db
    .select({ dp: dataPoints, userName: users.name, partyName: parties.name })
    .from(dataPoints)
    .leftJoin(users, eq(users.id, dataPoints.submittedByUserId))
    .leftJoin(parties, eq(parties.id, dataPoints.submittedByPartyId))
    .where(
      and(
        eq(dataPoints.tenantId, tenantId),
        filter.subjectType ? eq(dataPoints.subjectType, filter.subjectType) : undefined,
        filter.sourceKind ? eq(dataPoints.sourceKind, filter.sourceKind) : undefined,
      ),
    )
    .orderBy(desc(dataPoints.createdAt))
    .limit(5000)

  const versions = new Map<string, number>()
  const current: JoinedRow[] = []
  for (const r of rows) {
    const k = `${r.dp.subjectType}:${r.dp.subjectId}:${r.dp.attributeKey}`
    const n = versions.get(k) ?? 0
    versions.set(k, n + 1)
    if (n === 0) current.push(r)
  }

  const filtered = current.filter((r) => {
    const attr = ATTRIBUTE_BY_KEY[r.dp.attributeKey]
    if (filter.group && attr?.group !== filter.group) return false
    if (filter.verification && r.dp.verification !== filter.verification) return false
    return true
  })

  const labels = await subjectLabels(
    tenantId,
    filtered.map((r) => ({ type: r.dp.subjectType as SubjectType, id: r.dp.subjectId })),
  )

  const q = filter.q?.trim().toLowerCase()
  const out: RegistryRow[] = filtered.map((r) => {
    const attr = ATTRIBUTE_BY_KEY[r.dp.attributeKey] ?? null
    const lab = labels.get(`${r.dp.subjectType}:${r.dp.subjectId}`)
    return {
      id: r.dp.id,
      attributeKey: r.dp.attributeKey,
      attr,
      subjectType: r.dp.subjectType as SubjectType,
      subjectId: r.dp.subjectId,
      subjectCode: lab?.code ?? null,
      subjectName: lab?.name ?? null,
      subjectNameZh: lab?.nameZh ?? null,
      subjectKind: lab?.kind ?? null,
      value: r.dp.value,
      unit: r.dp.unit,
      sourceKind: r.dp.sourceKind,
      verification: r.dp.verification,
      submittedBy: r.userName,
      submittedByParty: r.partyName,
      evidenceFileId: r.dp.evidenceFileId,
      createdAt: r.dp.createdAt,
      versions: versions.get(`${r.dp.subjectType}:${r.dp.subjectId}:${r.dp.attributeKey}`) ?? 1,
      rowHash: r.dp.rowHash,
    }
  })
  if (q) {
    return out.filter((r) =>
      [
        r.attributeKey,
        r.attr?.label,
        r.attr?.labelZh,
        r.subjectCode,
        r.subjectName,
        r.subjectNameZh,
        formatValue(r.value),
        r.submittedBy,
        r.submittedByParty,
      ]
        .filter((x): x is string => !!x)
        .some((x) => x.toLowerCase().includes(q)),
    )
  }
  return out
}

export interface SubjectInfo {
  code: string | null
  name: string | null
  nameZh: string | null
  kind: string | null
}

/** Human labels for data-point subjects. */
export async function subjectLabels(
  tenantId: string,
  subjects: { type: SubjectType; id: string }[],
): Promise<Map<string, SubjectInfo>> {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  const ids = (t: SubjectType) =>
    [...new Set(subjects.filter((s) => s.type === t).map((s) => s.id))].filter((x) => uuid.test(x))
  const out = new Map<string, SubjectInfo>()
  const tu = ids('trace_unit')
  const pr = ids('product')
  const pa = ids('party')
  const si = ids('site')
  const pp = ids('passport')
  const [tuRows, prRows, paRows, siRows, ppRows] = await Promise.all([
    tu.length
      ? db
          .select({ id: traceUnits.id, code: traceUnits.code, kind: traceUnits.kind })
          .from(traceUnits)
          .where(and(eq(traceUnits.tenantId, tenantId), inArray(traceUnits.id, tu)))
      : [],
    pr.length
      ? db
          .select({ id: products.id, name: products.name, nameZh: products.nameZh, grade: products.gradeEn })
          .from(products)
          .where(and(eq(products.tenantId, tenantId), inArray(products.id, pr)))
      : [],
    pa.length
      ? db
          .select({ id: parties.id, name: parties.name, nameZh: parties.nameZh, bpnl: parties.bpnl })
          .from(parties)
          .where(and(eq(parties.tenantId, tenantId), inArray(parties.id, pa)))
      : [],
    si.length
      ? db
          .select({ id: sites.id, name: sites.name, nameZh: sites.nameZh, bpns: sites.bpns })
          .from(sites)
          .where(and(eq(sites.tenantId, tenantId), inArray(sites.id, si)))
      : [],
    pp.length
      ? db
          .select({ id: passports.id, upi: passports.upi })
          .from(passports)
          .where(and(eq(passports.tenantId, tenantId), inArray(passports.id, pp)))
      : [],
  ])
  for (const r of tuRows) out.set(`trace_unit:${r.id}`, { code: r.code, name: null, nameZh: null, kind: r.kind })
  for (const r of prRows) out.set(`product:${r.id}`, { code: r.grade, name: r.name, nameZh: r.nameZh, kind: null })
  for (const r of paRows) out.set(`party:${r.id}`, { code: r.bpnl, name: r.name, nameZh: r.nameZh, kind: null })
  for (const r of siRows) out.set(`site:${r.id}`, { code: r.bpns, name: r.name, nameZh: r.nameZh, kind: null })
  for (const r of ppRows) out.set(`passport:${r.id}`, { code: r.upi, name: null, nameZh: null, kind: null })
  return out
}

export interface LineageVersion {
  id: string
  value: unknown
  unit: string | null
  sourceKind: SourceKind
  verification: Verification
  verifiedAt: Date | null
  verifiedByName: string | null
  submittedBy: string | null
  submittedByParty: string | null
  evidenceFileId: string | null
  evidenceName: string | null
  taskId: string | null
  supersedesId: string | null
  rowHash: string
  /** recomputed hash matches the stored one (needs the previous row's hash) */
  hashOk: boolean
  createdAt: Date
}

export interface LineagePassport {
  passportId: string
  upi: string
  state: string
  version: number | null
  pinned: boolean
}

/** Everything the lineage sheet needs for one data point. */
export async function dataPointLineage(tenantId: string, dataPointId: string) {
  const [dp] = await db
    .select()
    .from(dataPoints)
    .where(and(eq(dataPoints.tenantId, tenantId), eq(dataPoints.id, dataPointId)))
    .limit(1)
  if (!dp) return null
  const history = await dataPointHistory(tenantId, dp.subjectType, dp.subjectId, dp.attributeKey)
  const verifierIds = [...new Set(history.map((h) => h.dp.verifiedBy).filter((x): x is string => !!x))]
  const fileIds = [...new Set(history.map((h) => h.dp.evidenceFileId).filter((x): x is string => !!x))]
  const [verifiers, fileRows] = await Promise.all([
    verifierIds.length
      ? db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, verifierIds))
      : [],
    fileIds.length ? db.select({ id: files.id, name: files.name }).from(files).where(inArray(files.id, fileIds)) : [],
  ])
  const vName = new Map(verifiers.map((v) => [v.id, v.name]))
  const fName = new Map(fileRows.map((f) => [f.id, f.name]))
  const byId = new Map(history.map((h) => [h.dp.id, h.dp]))

  const versions: LineageVersion[] = history.map(({ dp: row, userName, partyName }) => {
    const prev = row.supersedesId ? byId.get(row.supersedesId) : undefined
    const recomputed = sha256Hex(
      canonicalRow({
        id: row.id,
        tenantId: row.tenantId,
        subjectType: row.subjectType,
        subjectId: row.subjectId,
        attributeKey: row.attributeKey,
        value: row.value,
        unit: row.unit,
        sourceKind: row.sourceKind,
        taskId: row.taskId,
        submittedByUserId: row.submittedByUserId,
        submittedByPartyId: row.submittedByPartyId,
        supersedesId: row.supersedesId,
        evidenceFileId: row.evidenceFileId,
        createdAt: row.createdAt,
        prevHash: prev?.rowHash ?? null,
      }),
    )
    return {
      id: row.id,
      value: row.value,
      unit: row.unit,
      sourceKind: row.sourceKind,
      verification: row.verification,
      verifiedAt: row.verifiedAt,
      verifiedByName: row.verifiedBy ? (vName.get(row.verifiedBy) ?? null) : null,
      submittedBy: userName,
      submittedByParty: partyName,
      evidenceFileId: row.evidenceFileId,
      evidenceName: row.evidenceFileId ? (fName.get(row.evidenceFileId) ?? null) : null,
      taskId: row.taskId,
      supersedesId: row.supersedesId,
      rowHash: row.rowHash,
      hashOk: recomputed === row.rowHash,
      createdAt: row.createdAt,
    }
  })

  // Passports that pinned any version of this value…
  const versionIds = history.map((h) => h.dp.id)
  const pinnedRows = versionIds.length
    ? await db
        .select({
          passportId: passportVersions.passportId,
          version: passportVersions.version,
          upi: passports.upi,
          state: passports.state,
        })
        .from(passportVersions)
        .innerJoin(passports, eq(passports.id, passportVersions.passportId))
        .where(
          and(
            eq(passportVersions.tenantId, tenantId),
            sql`exists (select 1 from jsonb_each(coalesce(${passportVersions.body}->'attributes', '{}'::jsonb)) as a(k, v) where a.v->>'dataPointId' in (${sql.join(
              versionIds.map((v) => sql`${v}`),
              sql`, `,
            )}))`,
          ),
        )
        .orderBy(desc(passportVersions.version))
    : []
  const out = new Map<string, LineagePassport>()
  for (const p of pinnedRows) {
    if (!out.has(p.passportId))
      out.set(p.passportId, { passportId: p.passportId, upi: p.upi, state: p.state, version: p.version, pinned: true })
  }
  // …plus passports whose subject chain includes this data point's subject.
  let candidates: { id: string; upi: string; state: string; currentVersion: number }[] = []
  if (dp.subjectType === 'trace_unit') {
    const descendantsIds = await traceDescendants(tenantId, dp.subjectId)
    candidates = await db
      .select({
        id: passports.id,
        upi: passports.upi,
        state: passports.state,
        currentVersion: passports.currentVersion,
      })
      .from(passports)
      .where(and(eq(passports.tenantId, tenantId), inArray(passports.traceUnitId, [dp.subjectId, ...descendantsIds])))
  } else if (dp.subjectType === 'product') {
    candidates = await db
      .select({
        id: passports.id,
        upi: passports.upi,
        state: passports.state,
        currentVersion: passports.currentVersion,
      })
      .from(passports)
      .where(and(eq(passports.tenantId, tenantId), eq(passports.productId, dp.subjectId)))
  } else if (dp.subjectType === 'passport') {
    candidates = await db
      .select({
        id: passports.id,
        upi: passports.upi,
        state: passports.state,
        currentVersion: passports.currentVersion,
      })
      .from(passports)
      .where(and(eq(passports.tenantId, tenantId), eq(passports.id, dp.subjectId)))
  }
  for (const c of candidates) {
    if (!out.has(c.id))
      out.set(c.id, { passportId: c.id, upi: c.upi, state: c.state, version: c.currentVersion || null, pinned: false })
  }

  const labels = await subjectLabels(tenantId, [{ type: dp.subjectType as SubjectType, id: dp.subjectId }])
  const chain = dp.subjectType === 'trace_unit' ? await traceChain(tenantId, dp.subjectId) : []
  return {
    current: dp,
    attr: ATTRIBUTE_BY_KEY[dp.attributeKey] ?? null,
    subject: labels.get(`${dp.subjectType}:${dp.subjectId}`) ?? null,
    traceChain: chain.map((c) => ({ id: c.id, code: c.code, kind: c.kind })),
    versions,
    passports: [...out.values()],
  }
}

export type DataPointLineage = NonNullable<Awaited<ReturnType<typeof dataPointLineage>>>

async function traceDescendants(tenantId: string, id: string): Promise<string[]> {
  const out: string[] = []
  let frontier = [id]
  for (let d = 0; d < 6 && frontier.length; d++) {
    const rows = await db
      .select({ id: traceUnits.id })
      .from(traceUnits)
      .where(and(eq(traceUnits.tenantId, tenantId), inArray(traceUnits.parentId, frontier)))
    frontier = rows.map((r) => r.id)
    out.push(...frontier)
  }
  return out
}
