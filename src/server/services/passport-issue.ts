/**
 * Passport body building and signed version issuing.
 *
 * PURE server code: no `next/*`, no `server-only`, no `revalidatePath`. The
 * CORE seed runs this module under tsx (`--conditions=react-server`), and
 * route handlers / server actions call it and revalidate themselves.
 *
 *   buildPassportBody()     → PassportBody (preview; nothing written, nothing signed)
 *   issuePassportVersion()  → resolve → JCS → sign → passport_versions row
 *                             → passports.state='published' → passport_events → audit
 */
import { and, desc, eq, inArray, or } from 'drizzle-orm'
import { db } from '@/server/db/client'
import {
  certificates,
  parties,
  passportEvents,
  passportVersions,
  passports,
  processMaps,
  processSteps,
  products,
  sites,
  tenants,
  traceUnits,
  type DataSetVersion,
  type PassportState,
  type Verification,
} from '@/server/db/schema'
import {
  ATTRIBUTE_BY_KEY,
  DATA_SETS,
  GROUP_LABELS,
  performanceClass,
  type AttrGroup,
  type AttributeDef,
} from '@/domain/datasets'
import {
  PASSPORT_BODY_CONTEXT,
  PASSPORT_BODY_TYPE,
  type AttributeSource,
  type AttributeValue,
  type PassportAttribute,
  type PassportBody,
  type PassportCertificate,
  type PassportSite,
  type PassportSupplyParty,
  type PassportTrailStep,
} from '@/domain/passport-body'
import { resolveAttributesMany, type ResolvedValue } from '@/server/services/datapoints'
import { appendAudit } from '@/server/services/audit'
import { canonicalize, issuerDid, sha256Hex, signBody } from '@/server/trust/sign'

type TraceUnitRow = typeof traceUnits.$inferSelect
type SiteRow = typeof sites.$inferSelect
type ResolvedMap = Record<string, ResolvedValue>

// ─── Trace chain ─────────────────────────────────────────────────────────────

/** The trace unit and its ancestors, nearest first (e.g. [coil, slab, heat]). */
export async function loadTraceChain(tenantId: string, traceUnitId: string | null): Promise<TraceUnitRow[]> {
  const chain: TraceUnitRow[] = []
  let nextId: string | null = traceUnitId
  for (let depth = 0; nextId && depth < 8; depth++) {
    const [row]: TraceUnitRow[] = await db
      .select()
      .from(traceUnits)
      .where(and(eq(traceUnits.tenantId, tenantId), eq(traceUnits.id, nextId)))
      .limit(1)
    if (!row) break
    chain.push(row)
    nextId = row.parentId
  }
  return chain
}

export function codesFromChain(chain: TraceUnitRow[]): {
  heat: string | null
  slab: string | null
  coil: string | null
} {
  const find = (k: string) => chain.find((u) => u.kind === k)?.code ?? null
  const unit = chain[0]
  const coil =
    find('coil') ?? find('bundle') ?? (unit && unit.kind !== 'heat' && unit.kind !== 'slab' ? unit.code : null)
  return { heat: find('heat'), slab: find('slab'), coil }
}

// ─── Attribute resolution ────────────────────────────────────────────────────

function normaliseValue(raw: unknown): AttributeValue {
  if (raw === null || raw === undefined) return null
  if (typeof raw === 'string' || typeof raw === 'number' || typeof raw === 'boolean') return raw
  if (typeof raw === 'object') {
    const o = raw as Record<string, unknown>
    if ('fileId' in o && typeof o.fileId === 'string') {
      return { fileId: o.fileId, name: typeof o.name === 'string' ? o.name : 'file' }
    }
    if ('v' in o) return normaliseValue(o.v)
  }
  return null
}

function isEmptyValue(v: AttributeValue): boolean {
  return v === null || (typeof v === 'string' && v.trim() === '')
}

function toIso(d: Date | string | null | undefined): string | null {
  if (!d) return null
  const date = d instanceof Date ? d : new Date(d)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

export interface PassportSubject {
  tenantId: string
  productId: string
  dataSetVersion: DataSetVersion
  traceUnitId: string | null
  passportId?: string | null
  upi?: string | null
}

export interface ResolvedPassportData {
  attributes: Record<string, PassportAttribute>
  /** raw resolver output (used to find contributing parties) */
  resolved: ResolvedMap
  tenant: typeof tenants.$inferSelect
  product: typeof products.$inferSelect
  chain: TraceUnitRow[]
  siteById: Map<string, SiteRow>
  traceSite: SiteRow | null
  heatSite: SiteRow | null
  stepRows: { step: typeof processSteps.$inferSelect; site: SiteRow | null }[]
  partyIds: string[]
  /** step-owner parties of the process map and their sub-suppliers (empty when the map has no party owners) */
  chainPartyIds: string[]
}

/**
 * Resolve every attribute of the data set for one (product, trace unit, passport),
 * then fill identity/product/origin attributes that are master-data facts
 * (UPI, USCC, CN code, grade, route, heat number…) when no data point exists.
 */
export async function resolvePassportData(subject: PassportSubject): Promise<ResolvedPassportData> {
  const { tenantId, productId, dataSetVersion, traceUnitId } = subject
  // Independent lookups run together; the steps need the map.
  const [[tenant], [product], chain, [map]] = await Promise.all([
    db.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1),
    db
      .select()
      .from(products)
      .where(and(eq(products.tenantId, tenantId), eq(products.id, productId)))
      .limit(1),
    loadTraceChain(tenantId, traceUnitId),
    // Latest active process map for the product (steps + their sites).
    db
      .select()
      .from(processMaps)
      .where(and(eq(processMaps.tenantId, tenantId), eq(processMaps.productId, productId)))
      .orderBy(desc(processMaps.version))
      .limit(1),
  ])
  if (!tenant) throw new Error('tenant_not_found')
  if (!product) throw new Error('product_not_found')

  const steps = map
    ? await db
        .select()
        .from(processSteps)
        .where(and(eq(processSteps.tenantId, tenantId), eq(processSteps.mapId, map.id)))
        .orderBy(processSteps.position)
    : []

  const siteIds = new Set<string>()
  for (const u of chain) if (u.siteId) siteIds.add(u.siteId)
  for (const s of steps) if (s.siteId) siteIds.add(s.siteId)

  // Parties that own steps, plus their sub-suppliers (tier n+1).
  const ownerPartyIds = [...new Set(steps.map((s) => s.ownerPartyId).filter((x): x is string => !!x))]
  const [partyRows, siteRows] = await Promise.all([
    ownerPartyIds.length > 0
      ? db
          .select({ id: parties.id })
          .from(parties)
          .where(and(eq(parties.tenantId, tenantId), inArray(parties.parentPartyId, ownerPartyIds)))
      : db
          .select({ id: parties.id })
          .from(parties)
          .where(and(eq(parties.tenantId, tenantId), inArray(parties.kind, ['supplier', 'third_party']))),
    siteIds.size
      ? db
          .select()
          .from(sites)
          .where(and(eq(sites.tenantId, tenantId), inArray(sites.id, [...siteIds])))
      : Promise.resolve([]),
  ])
  let partyIds: string[]
  let chainPartyIds: string[] = []
  if (ownerPartyIds.length > 0) {
    partyIds = [...new Set([...ownerPartyIds, ...partyRows.map((c) => c.id)])]
    chainPartyIds = partyIds
  } else {
    partyIds = partyRows.map((p) => p.id)
  }
  const siteById = new Map(siteRows.map((s) => [s.id, s]))

  // Reuse the chain already loaded (it is complete when shorter than its depth cap).
  const chains = traceUnitId && chain.length < 8 ? new Map([[traceUnitId, chain]]) : undefined
  const [resolved = {}] = await resolveAttributesMany(
    tenantId,
    [
      {
        passportId: subject.passportId ?? undefined,
        traceUnitId: traceUnitId ?? undefined,
        productId,
        siteIds: [...siteIds],
        partyIds,
      },
    ],
    { chains },
  )

  const unit = chain[0] ?? null
  const heat = chain.find((u) => u.kind === 'heat') ?? null
  const traceSite = (unit?.siteId && siteById.get(unit.siteId)) || (heat?.siteId && siteById.get(heat.siteId)) || null
  const heatSite = (heat?.siteId && siteById.get(heat.siteId)) || traceSite

  const defs = DATA_SETS[dataSetVersion].attributes
  const attributes: Record<string, PassportAttribute> = {}

  for (const def of defs) {
    const r = (resolved as Record<string, ResolvedMap[string] | undefined>)[def.key]
    if (!r) continue
    const value = normaliseValue(r.value)
    if (isEmptyValue(value)) continue
    if ((r.verification as Verification) === 'rejected') continue
    attributes[def.key] = {
      value,
      unit: r.unit ?? def.unit ?? null,
      tier: def.tier,
      group: def.group,
      source: r.sourceKind as AttributeSource,
      verification: r.verification as Verification,
      dataPointId: r.dataPointId,
      subjectType: r.subjectType,
      recordedAt: toIso(r.recordedAt),
    }
  }

  // Master-data derived values (only when no data point supplied the attribute).
  const derived = (key: string, value: AttributeValue, source: AttributeSource = 'master_data') => {
    const def = ATTRIBUTE_BY_KEY[key]
    if (!def || attributes[key] || isEmptyValue(value)) return
    if (!defs.some((d) => d.key === key)) return
    attributes[key] = {
      value,
      unit: def.unit ?? null,
      tier: def.tier,
      group: def.group,
      source,
      verification: 'self_declared',
      dataPointId: null,
      subjectType: 'master',
      recordedAt: null,
    }
  }
  const codes = codesFromChain(chain)
  derived('identity.upi', subject.upi ?? null)
  derived('identity.model_id', product.gtin ?? `${product.gradeEn} · ${product.form.toUpperCase()}`)
  derived('identity.cn_code', product.cnCode)
  derived('identity.operator_id', tenant.uscc)
  derived('identity.facility_id', traceSite?.bpns ?? tenant.bpnl)
  derived('identity.heat_number', codes.heat)
  derived('product.grade', product.gradeGb ? `${product.gradeEn} / ${product.gradeGb}` : product.gradeEn)
  derived('product.standard', product.standard)
  derived('product.form', product.form)
  derived('origin.route', product.route)
  derived('origin.country', traceSite?.country ?? tenant.country)
  derived('origin.melt_pour_country', heatSite?.country ?? tenant.country)
  derived('origin.manufacturing_date', toIso(unit?.producedAt ?? heat?.producedAt ?? null)?.slice(0, 10) ?? null)
  derived('cbam.installation_id', heatSite?.cbamInstallationId ?? traceSite?.cbamInstallationId ?? null)
  const pcf = attributes['carbon.pcf']?.value
  const pcfNum = typeof pcf === 'number' ? pcf : typeof pcf === 'string' ? Number(pcf) : NaN
  if (Number.isFinite(pcfNum)) derived('carbon.performance_class', performanceClass(pcfNum), 'calculation')

  const stepRows = steps.map((step) => ({ step, site: (step.siteId && siteById.get(step.siteId)) || null }))

  return {
    attributes,
    resolved,
    tenant,
    product,
    chain,
    siteById,
    traceSite,
    heatSite,
    stepRows,
    partyIds,
    chainPartyIds,
  }
}

// ─── Completeness ────────────────────────────────────────────────────────────

export interface CompletenessReport {
  dataSet: DataSetVersion
  total: number
  filled: number
  mandatoryTotal: number
  mandatoryFilled: number
  /** 0–100, share of mandatory attributes present */
  percent: number
  missingMandatory: string[]
  missingOther: string[]
  /** present but not yet reviewed / verified */
  unverified: string[]
  byGroup: { group: AttrGroup; total: number; filled: number }[]
}

export function computeCompleteness(
  dataSet: DataSetVersion,
  attributes: Record<string, PassportAttribute>,
): CompletenessReport {
  const defs: AttributeDef[] = DATA_SETS[dataSet].attributes
  const mandatory = defs.filter((d) => d.necessity === 'mandatory')
  const missingMandatory = mandatory.filter((d) => !attributes[d.key]).map((d) => d.key)
  const missingOther = defs.filter((d) => d.necessity !== 'mandatory' && !attributes[d.key]).map((d) => d.key)
  const unverified = defs
    .filter((d) => {
      const a = attributes[d.key]
      return a && a.source !== 'master_data' && (a.verification === 'unverified' || a.verification === 'self_declared')
    })
    .map((d) => d.key)
  const groups = Object.keys(GROUP_LABELS) as AttrGroup[]
  const byGroup = groups
    .map((group) => {
      const inGroup = defs.filter((d) => d.group === group)
      return { group, total: inGroup.length, filled: inGroup.filter((d) => attributes[d.key]).length }
    })
    .filter((g) => g.total > 0)
  const mandatoryFilled = mandatory.length - missingMandatory.length
  return {
    dataSet,
    total: defs.length,
    filled: defs.filter((d) => attributes[d.key]).length,
    mandatoryTotal: mandatory.length,
    mandatoryFilled,
    percent: mandatory.length === 0 ? 100 : Math.round((mandatoryFilled / mandatory.length) * 100),
    missingMandatory,
    missingOther,
    unverified,
    byGroup,
  }
}

/** Resolve + completeness for a (product, data set, trace unit) — used by the wizard preview. */
export async function previewPassport(subject: PassportSubject): Promise<{
  attributes: Record<string, PassportAttribute>
  completeness: CompletenessReport
}> {
  const data = await resolvePassportData(subject)
  return { attributes: data.attributes, completeness: computeCompleteness(subject.dataSetVersion, data.attributes) }
}

// ─── Body ────────────────────────────────────────────────────────────────────

function siteOut(s: SiteRow | null): PassportSite | null {
  if (!s) return null
  return {
    name: s.name,
    nameZh: s.nameZh,
    bpns: s.bpns,
    function: s.function,
    city: s.city,
    country: s.country,
    cbamInstallationId: s.cbamInstallationId,
  }
}

/** Remove `undefined` and coerce to plain JSON so the stored jsonb re-canonicalises identically. */
function jsonSafe<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T
}

export interface BuildPassportBodyInput {
  tenantId: string
  passportId: string
  /** defaults to currentVersion + 1 */
  version?: number
  changeReason?: string | null
  previous?: { version: number; bodySha256: string } | null
  issuedAt?: Date
}

/** Build the (unsigned) body for a passport. Nothing is written. */
export async function buildPassportBody(input: BuildPassportBodyInput): Promise<PassportBody> {
  const { tenantId, passportId } = input
  const [passport] = await db
    .select()
    .from(passports)
    .where(and(eq(passports.tenantId, tenantId), eq(passports.id, passportId)))
    .limit(1)
  if (!passport) throw new Error('passport_not_found')

  const data = await resolvePassportData({
    tenantId,
    productId: passport.productId,
    dataSetVersion: passport.dataSetVersion,
    traceUnitId: passport.traceUnitId,
    passportId: passport.id,
    upi: passport.upi,
  })
  const { tenant, product, chain, traceSite, stepRows, attributes } = data

  // Supply chain: parties that appear as the subject or submitter of a resolved value.
  const resolvedEntries = Object.values(data.resolved as Record<string, ResolvedMap[string] | undefined>).filter(
    (r): r is ResolvedMap[string] => !!r,
  )
  const contributing = new Set<string>()
  for (const r of resolvedEntries) {
    if (r.subjectType === 'party') contributing.add(r.subjectId)
    if (r.submittedByPartyId) contributing.add(r.submittedByPartyId)
  }
  // Parties that own steps of the process map (and their sub-suppliers) are resolution sources too.
  for (const id of data.chainPartyIds) contributing.add(id)
  let partyRows = contributing.size
    ? await db
        .select()
        .from(parties)
        .where(and(eq(parties.tenantId, tenantId), inArray(parties.id, [...contributing])))
    : []
  partyRows = partyRows.filter((p) => p.kind === 'supplier' && p.tier <= 2)
  // Include the tier-1 parent of any tier-2 contributor so the chain reads top-down.
  const parentIds = partyRows
    .map((p) => p.parentPartyId)
    .filter((x): x is string => !!x && !partyRows.some((p) => p.id === x))
  if (parentIds.length) {
    const parents = await db
      .select()
      .from(parties)
      .where(and(eq(parties.tenantId, tenantId), inArray(parties.id, parentIds)))
    partyRows = [...partyRows, ...parents.filter((p) => p.kind === 'supplier')]
  }
  partyRows.sort((a, b) => a.tier - b.tier || a.name.localeCompare(b.name))
  const supplyChain: PassportSupplyParty[] = partyRows.map((p) => ({
    name: p.name,
    nameZh: p.nameZh,
    country: p.country,
    tier: p.tier,
  }))

  // Origin trail: upstream party sites (deepest tier first), then the process map.
  const partySites = partyRows.length
    ? await db
        .select()
        .from(sites)
        .where(
          and(
            eq(sites.tenantId, tenantId),
            inArray(
              sites.partyId,
              partyRows.map((p) => p.id),
            ),
          ),
        )
    : []
  const tierOf = new Map(partyRows.map((p) => [p.id, p.tier]))
  const supplyTrail: PassportTrailStep[] = partySites
    .map((s) => ({
      key: s.function,
      name: s.name,
      nameZh: s.nameZh,
      kind: 'supply' as const,
      siteName: s.name,
      siteNameZh: s.nameZh,
      bpns: s.bpns,
      city: s.city,
      country: s.country,
      tier: (s.partyId && tierOf.get(s.partyId)) || null,
    }))
    .sort((a, b) => (b.tier ?? 0) - (a.tier ?? 0))
  const processTrail: PassportTrailStep[] = stepRows.map(({ step, site }) => ({
    key: step.key,
    name: step.name,
    nameZh: step.nameZh,
    kind: 'process' as const,
    siteName: site?.name ?? null,
    siteNameZh: site?.nameZh ?? null,
    bpns: site?.bpns ?? null,
    city: site?.city ?? null,
    country: site?.country ?? null,
    tier: null,
  }))

  // Certificates of the organisation, the product and the producing site.
  const certConds = [
    eq(certificates.subjectType, 'tenant'),
    and(eq(certificates.subjectType, 'product'), eq(certificates.subjectId, product.id)),
  ]
  if (traceSite) certConds.push(and(eq(certificates.subjectType, 'site'), eq(certificates.subjectId, traceSite.id)))
  const certRows = await db
    .select()
    .from(certificates)
    .where(and(eq(certificates.tenantId, tenantId), or(...certConds)))
  const certs: PassportCertificate[] = certRows
    .filter((c) => c.subjectType !== 'tenant' || !c.subjectId || c.subjectId === tenantId)
    .map((c) => ({
      kind: c.kind,
      reference: c.reference,
      issuer: c.issuer,
      validFrom: toIso(c.validFrom),
      validUntil: toIso(c.validUntil),
      subject: c.subjectType as PassportCertificate['subject'],
    }))
    .sort((a, b) => a.kind.localeCompare(b.kind))

  const unit = chain[0] ?? null
  const heat = chain.find((u) => u.kind === 'heat') ?? null
  const codes = codesFromChain(chain)

  const body: PassportBody = {
    '@context': [...PASSPORT_BODY_CONTEXT],
    id: passport.upi,
    type: PASSPORT_BODY_TYPE,
    dataSet: passport.dataSetVersion,
    version: input.version ?? passport.currentVersion + 1,
    issuedAt: (input.issuedAt ?? new Date()).toISOString(),
    issuer: {
      did: issuerDid(),
      name: tenant.name,
      nameZh: tenant.nameZh,
      uscc: tenant.uscc,
      bpnl: tenant.bpnl,
      eori: tenant.eori,
      address: tenant.address,
      city: tenant.city,
      country: tenant.country,
      website: tenant.website,
    },
    product: {
      id: product.id,
      name: product.name,
      nameZh: product.nameZh,
      gradeEn: product.gradeEn,
      gradeGb: product.gradeGb,
      standard: product.standard,
      cnCode: product.cnCode,
      form: product.form,
      route: product.route,
      gtin: product.gtin,
      description: product.description,
      descriptionZh: product.descriptionZh,
    },
    trace: {
      heat: codes.heat ?? passport.heatCode,
      slab: codes.slab,
      coil: codes.coil ?? passport.batchCode,
      unitKind: unit?.kind ?? null,
      quantityT: unit?.quantityT ?? null,
      producedAt: toIso(unit?.producedAt ?? heat?.producedAt ?? null),
      site: siteOut(traceSite),
    },
    trail: [...supplyTrail, ...processTrail],
    attributes,
    certificates: certs,
    supplyChain,
    previous: input.previous ?? null,
    changeReason: input.changeReason ?? null,
  }
  return jsonSafe(body)
}

// ─── Issue (sign + publish) ──────────────────────────────────────────────────

export interface IssuePassportVersionInput {
  tenantId: string
  passportId: string
  actorUserId: string | null
  changeReason: string | null
  /**
   * States the caller validated before calling. Re-checked under the row lock so a
   * concurrent suspend / revoke can't be overwritten by this publish (TOCTOU).
   */
  expectedStates?: PassportState[]
  /** Sample-data loader only: flag the version + event rows `isSample` so "clear sample data" removes them. */
  isSample?: boolean
  /** Sample-data loader only: back-date the issue (body `issuedAt`, version / event `createdAt`, `publishedAt`). */
  issuedAt?: Date
}

/**
 * Build, canonicalise (JCS), sign (Ed25519) and publish the next version of a
 * passport. Runs in one transaction: the passport row is locked, the version
 * is currentVersion + 1, and the state becomes `published`.
 */
export async function issuePassportVersion(
  input: IssuePassportVersionInput,
): Promise<{ version: number; bodySha256: string }> {
  const { tenantId, passportId, actorUserId, changeReason, expectedStates } = input
  const isSample = input.isSample ?? false

  return db.transaction(async (tx) => {
    const [locked] = await tx
      .select()
      .from(passports)
      .where(and(eq(passports.tenantId, tenantId), eq(passports.id, passportId)))
      .limit(1)
      .for('update')
    if (!locked) throw new Error('passport_not_found')
    if (locked.state === 'revoked') throw new Error('passport_revoked')
    if (expectedStates && !expectedStates.includes(locked.state)) throw new Error('passport_state_changed')

    const version = locked.currentVersion + 1
    const [prev] =
      locked.currentVersion > 0
        ? await tx
            .select({ version: passportVersions.version, bodySha256: passportVersions.bodySha256 })
            .from(passportVersions)
            .where(
              and(
                eq(passportVersions.tenantId, tenantId),
                eq(passportVersions.passportId, passportId),
                eq(passportVersions.version, locked.currentVersion),
              ),
            )
            .limit(1)
        : []

    const now = input.issuedAt ?? new Date()
    const body = await buildPassportBody({
      tenantId,
      passportId,
      version,
      changeReason,
      previous: prev ?? null,
      issuedAt: now,
    })

    const signed = await signBody(body)
    // Defence in depth: the stored hash must be the hash of the canonical body.
    const bodySha256 = signed.bodySha256 || sha256Hex(canonicalize(body))

    await tx.insert(passportVersions).values({
      tenantId,
      passportId,
      version,
      body: body as unknown as Record<string, unknown>,
      bodySha256,
      signature: signed.signature,
      keyId: signed.keyId,
      changeReason,
      createdBy: actorUserId,
      isSample,
      ...(input.issuedAt ? { createdAt: now } : {}),
    })

    await tx
      .update(passports)
      .set({
        state: 'published',
        currentVersion: version,
        publishedAt: locked.publishedAt ?? now,
        updatedAt: now,
      })
      .where(and(eq(passports.tenantId, tenantId), eq(passports.id, passportId)))

    await tx.insert(passportEvents).values({
      tenantId,
      passportId,
      fromState: locked.state,
      toState: 'published',
      actorUserId,
      note: changeReason ?? `v${version}`,
      isSample,
      ...(input.issuedAt ? { createdAt: now } : {}),
    })

    await appendAudit({
      tenantId,
      actorUserId,
      action: version === 1 ? 'passport.publish' : 'passport.revise',
      entityType: 'passport',
      entityId: passportId,
      data: { upi: locked.upi, version, bodySha256, keyId: signed.keyId, changeReason },
      tx,
    })

    return { version, bodySha256 }
  })
}
