/**
 * Passport lifecycle: create (draft) → in_review → approved → published
 * → (revise | suspend ⇄ reinstate | revoke). Every transition checks RBAC,
 * writes a `passport_events` row and an audit entry. Publishing and revising
 * go through `issuePassportVersion` (sign + version).
 *
 * Callers (server actions / route handlers) revalidate paths themselves.
 */
import { and, count, desc, eq, gte, inArray, or, sql } from 'drizzle-orm'
import { db } from '@/server/db/client'
import {
  brandThemes,
  passportEvents,
  passportScans,
  passportVersions,
  passports,
  products,
  tenants,
  traceUnits,
  users,
  type DataSetVersion,
  type PassportState,
} from '@/server/db/schema'
import type { TenantCtx } from '@/server/auth/session'
import { assertCan } from '@/server/auth/rbac'
import { appendAudit } from '@/server/services/audit'
import {
  codesFromChain,
  computeCompleteness,
  issuePassportVersion,
  loadTraceChain,
  resolvePassportData,
  type CompletenessReport,
} from '@/server/services/passport-issue'
import type { AuditAction } from '@/domain/audit-actions'
import { asPassportBody, type PassportBody } from '@/domain/passport-body'

export type PassportRow = typeof passports.$inferSelect
export type PassportVersionRow = typeof passportVersions.$inferSelect

/** Error codes thrown by this module (actions translate them). */
export type PassportErrorCode =
  | 'forbidden'
  | 'not_found'
  | 'invalid_state'
  | 'incomplete'
  | 'limit_reached'
  | 'trace_unit_required'
  | 'reason_required'

export class PassportError extends Error {
  constructor(public code: PassportErrorCode) {
    super(code)
    this.name = 'PassportError'
  }
}

// ─── UPI ─────────────────────────────────────────────────────────────────────

function sanitiseSegment(s: string | null | undefined): string {
  return (s ?? '')
    .normalize('NFKD')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '')
}

/** `FT-<SLUG3>-<HEAT>-<COIL>` (uppercase, A–Z 0–9 only per segment). */
export function buildUpi(tenantSlug: string, heatCode: string | null, coilCode: string | null): string {
  const slug = (sanitiseSegment(tenantSlug).slice(0, 3) || 'ORG').padEnd(3, 'X')
  const heat = sanitiseSegment(heatCode)
  const coil = sanitiseSegment(coilCode)
  const parts = ['FT', slug]
  if (heat) parts.push(heat)
  if (coil && coil !== heat) parts.push(coil)
  return parts.join('-')
}

// ─── Create ──────────────────────────────────────────────────────────────────

export interface CreatePassportInput {
  tenantId: string
  productId: string
  dataSetVersion: DataSetVersion
  traceUnitId: string
  actorUserId: string
}

export async function createPassport(input: CreatePassportInput): Promise<PassportRow> {
  const { tenantId, productId, dataSetVersion, traceUnitId, actorUserId } = input
  if (!traceUnitId) throw new PassportError('trace_unit_required')

  const [tenant] = await db.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1)
  if (!tenant) throw new PassportError('not_found')
  const [product] = await db
    .select({ id: products.id })
    .from(products)
    .where(and(eq(products.tenantId, tenantId), eq(products.id, productId)))
    .limit(1)
  if (!product) throw new PassportError('not_found')

  // Trial limit.
  const limit = tenant.limits?.passports
  if (typeof limit === 'number') {
    const [row] = await db.select({ n: count() }).from(passports).where(eq(passports.tenantId, tenantId))
    if ((row?.n ?? 0) >= limit) throw new PassportError('limit_reached')
  }

  const chain = await loadTraceChain(tenantId, traceUnitId)
  if (chain.length === 0) throw new PassportError('trace_unit_required')
  // The batch must belong to the chosen product (otherwise product X's passport carries product Y's heat).
  if (chain[0]?.productId && chain[0].productId !== productId) throw new PassportError('trace_unit_required')
  const codes = codesFromChain(chain)
  const unitCode = chain[0]?.code ?? null
  const heatCode = codes.heat
  const coilCode = codes.coil ?? (unitCode !== heatCode ? unitCode : null)

  // Unique UPI (a second passport for the same coil — e.g. after revocation — gets a suffix).
  const base = buildUpi(tenant.slug, heatCode, coilCode ?? unitCode)
  const taken = await db
    .select({ upi: passports.upi })
    .from(passports)
    .where(sql`${passports.upi} = ${base} OR ${passports.upi} LIKE ${base + '-R%'}`)
  const takenSet = new Set(taken.map((t) => t.upi))
  let upi = base
  for (let i = 2; takenSet.has(upi); i++) upi = `${base}-R${i}`

  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(passports)
      .values({
        tenantId,
        productId,
        dataSetVersion,
        traceUnitId,
        heatCode,
        batchCode: coilCode ?? unitCode,
        upi,
        state: 'draft',
        createdBy: actorUserId,
      })
      .returning()
    if (!row) throw new Error('insert_failed')
    await tx.insert(passportEvents).values({
      tenantId,
      passportId: row.id,
      fromState: null,
      toState: 'draft',
      actorUserId,
      note: `data set ${dataSetVersion}`,
    })
    await appendAudit({
      tenantId,
      actorUserId,
      action: 'passport.create',
      entityType: 'passport',
      entityId: row.id,
      data: { upi, productId, dataSetVersion, traceUnitId },
      tx,
    })
    return row
  })
}

// ─── Transitions ─────────────────────────────────────────────────────────────

async function loadForCtx(ctx: TenantCtx, passportId: string): Promise<PassportRow> {
  const [row] = await db
    .select()
    .from(passports)
    .where(and(eq(passports.tenantId, ctx.tenantId), eq(passports.id, passportId)))
    .limit(1)
  if (!row) throw new PassportError('not_found')
  return row
}

function guard(ctx: TenantCtx, perm: 'passport.create' | 'passport.approve' | 'passport.publish', p: PassportRow) {
  try {
    assertCan(ctx, perm, { type: 'product', id: p.productId })
  } catch {
    throw new PassportError('forbidden')
  }
}

async function transition(
  ctx: TenantCtx,
  p: PassportRow,
  to: PassportState,
  action: AuditAction,
  note: string | null,
): Promise<void> {
  await db.transaction(async (tx) => {
    const updated = await tx
      .update(passports)
      .set({ state: to, updatedAt: new Date() })
      .where(and(eq(passports.tenantId, ctx.tenantId), eq(passports.id, p.id), eq(passports.state, p.state)))
      .returning({ id: passports.id })
    if (updated.length === 0) throw new PassportError('invalid_state')
    await tx.insert(passportEvents).values({
      tenantId: ctx.tenantId,
      passportId: p.id,
      fromState: p.state,
      toState: to,
      actorUserId: ctx.userId,
      note,
    })
    await appendAudit({
      tenantId: ctx.tenantId,
      actorUserId: ctx.userId,
      action,
      entityType: 'passport',
      entityId: p.id,
      data: { upi: p.upi, from: p.state, to, note },
      tx,
    })
  })
}

/** draft → in_review */
export async function submitForReview(ctx: TenantCtx, passportId: string): Promise<void> {
  const p = await loadForCtx(ctx, passportId)
  guard(ctx, 'passport.create', p)
  if (p.state !== 'draft') throw new PassportError('invalid_state')
  await transition(ctx, p, 'in_review', 'passport.submit', null)
}

/** in_review → draft (send back) */
export async function returnToDraft(ctx: TenantCtx, passportId: string, note: string | null): Promise<void> {
  const p = await loadForCtx(ctx, passportId)
  guard(ctx, 'passport.approve', p)
  if (p.state !== 'in_review') throw new PassportError('invalid_state')
  await transition(ctx, p, 'draft', 'passport.return', note)
}

/** in_review → approved; every mandatory attribute of the data set must be present. */
export async function approvePassport(ctx: TenantCtx, passportId: string, note: string | null): Promise<void> {
  const p = await loadForCtx(ctx, passportId)
  guard(ctx, 'passport.approve', p)
  if (p.state !== 'in_review') throw new PassportError('invalid_state')
  const report = await passportCompleteness(ctx.tenantId, p)
  if (report.missingMandatory.length > 0) throw new PassportError('incomplete')
  await transition(ctx, p, 'approved', 'passport.approve', note)
}

/** approved → published (signs version 1). */
export async function publishPassport(
  ctx: TenantCtx,
  passportId: string,
): Promise<{ version: number; bodySha256: string }> {
  const p = await loadForCtx(ctx, passportId)
  guard(ctx, 'passport.publish', p)
  if (p.state !== 'approved') throw new PassportError('invalid_state')
  return issuePassportVersion({
    tenantId: ctx.tenantId,
    passportId,
    actorUserId: ctx.userId,
    changeReason: p.currentVersion === 0 ? 'Initial issue' : 'Re-issue',
    expectedStates: ['approved'],
  })
}

/** published → published (new signed version with a reason). */
export async function revisePassport(
  ctx: TenantCtx,
  passportId: string,
  changeReason: string,
): Promise<{ version: number; bodySha256: string }> {
  const p = await loadForCtx(ctx, passportId)
  guard(ctx, 'passport.publish', p)
  if (p.state !== 'published') throw new PassportError('invalid_state')
  if (!changeReason.trim()) throw new PassportError('reason_required')
  return issuePassportVersion({
    tenantId: ctx.tenantId,
    passportId,
    actorUserId: ctx.userId,
    changeReason: changeReason.trim(),
    expectedStates: ['published'],
  })
}

/** published → suspended */
export async function suspendPassport(ctx: TenantCtx, passportId: string, reason: string): Promise<void> {
  const p = await loadForCtx(ctx, passportId)
  guard(ctx, 'passport.publish', p)
  if (p.state !== 'published') throw new PassportError('invalid_state')
  if (!reason.trim()) throw new PassportError('reason_required')
  await transition(ctx, p, 'suspended', 'passport.suspend', reason.trim())
}

/** suspended → published (no new version) */
export async function reinstatePassport(ctx: TenantCtx, passportId: string): Promise<void> {
  const p = await loadForCtx(ctx, passportId)
  guard(ctx, 'passport.publish', p)
  if (p.state !== 'suspended') throw new PassportError('invalid_state')
  await transition(ctx, p, 'published', 'passport.reinstate', null)
}

/** published | suspended → revoked (terminal) */
export async function revokePassport(ctx: TenantCtx, passportId: string, reason: string): Promise<void> {
  const p = await loadForCtx(ctx, passportId)
  guard(ctx, 'passport.publish', p)
  if (p.state !== 'published' && p.state !== 'suspended') throw new PassportError('invalid_state')
  if (!reason.trim()) throw new PassportError('reason_required')
  await transition(ctx, p, 'revoked', 'passport.revoke', reason.trim())
}

/** Allowed actions for a state (UI shows these, still filtered by RBAC). */
export const STATE_ACTIONS: Record<
  PassportState,
  ('submit' | 'return' | 'approve' | 'publish' | 'revise' | 'suspend' | 'reinstate' | 'revoke')[]
> = {
  draft: ['submit'],
  in_review: ['approve', 'return'],
  approved: ['publish'],
  published: ['revise', 'suspend', 'revoke'],
  suspended: ['reinstate', 'revoke'],
  revoked: [],
}

// ─── Scans ───────────────────────────────────────────────────────────────────

export async function recordScan(input: {
  passportId: string
  tenantId: string
  locale: string | null
  audience: string | null
}): Promise<void> {
  await db.insert(passportScans).values({
    passportId: input.passportId,
    tenantId: input.tenantId,
    locale: input.locale,
    audience: input.audience,
  })
}

// ─── Queries ─────────────────────────────────────────────────────────────────

export async function passportCompleteness(tenantId: string, p: PassportRow): Promise<CompletenessReport> {
  const data = await resolvePassportData({
    tenantId,
    productId: p.productId,
    dataSetVersion: p.dataSetVersion,
    traceUnitId: p.traceUnitId,
    passportId: p.id,
    upi: p.upi,
  })
  return computeCompleteness(p.dataSetVersion, data.attributes)
}

export interface PassportListItem {
  id: string
  upi: string
  state: PassportState
  dataSetVersion: DataSetVersion
  currentVersion: number
  heatCode: string | null
  batchCode: string | null
  publishedAt: Date | null
  createdAt: Date
  productId: string
  productName: string
  productNameZh: string | null
  gradeEn: string
  gradeGb: string | null
  scans: number
  completeness: number
}

export async function listPassports(tenantId: string): Promise<PassportListItem[]> {
  const rows = await db
    .select({
      p: passports,
      productName: products.name,
      productNameZh: products.nameZh,
      gradeEn: products.gradeEn,
      gradeGb: products.gradeGb,
    })
    .from(passports)
    .innerJoin(products, eq(products.id, passports.productId))
    .where(eq(passports.tenantId, tenantId))
    .orderBy(desc(passports.updatedAt))

  const ids = rows.map((r) => r.p.id)
  const versionedIds = rows.filter((r) => r.p.currentVersion > 0).map((r) => r.p.id)
  const [scanRows, latestRows] = await Promise.all([
    ids.length
      ? db
          .select({ passportId: passportScans.passportId, n: count() })
          .from(passportScans)
          .where(and(eq(passportScans.tenantId, tenantId), inArray(passportScans.passportId, ids)))
          .groupBy(passportScans.passportId)
      : Promise.resolve([]),
    // latest version per passport, one query
    versionedIds.length
      ? db
          .selectDistinctOn([passportVersions.passportId], {
            passportId: passportVersions.passportId,
            body: passportVersions.body,
          })
          .from(passportVersions)
          .where(and(eq(passportVersions.tenantId, tenantId), inArray(passportVersions.passportId, versionedIds)))
          .orderBy(passportVersions.passportId, desc(passportVersions.version))
      : Promise.resolve([]),
  ])
  const scans = new Map(scanRows.map((s) => [s.passportId, Number(s.n)]))
  const latestBody = new Map(latestRows.map((v) => [v.passportId, v.body]))

  // Completeness: published versions read from the signed body; others resolve live.
  const completeness = await Promise.all(
    rows.map(async ({ p }) => {
      try {
        if (p.currentVersion > 0) {
          const raw = latestBody.get(p.id)
          const body = raw ? asPassportBody(raw) : null
          if (body) return computeCompleteness(p.dataSetVersion, body.attributes).percent
        }
        return (await passportCompleteness(tenantId, p)).percent
      } catch {
        return 0
      }
    }),
  )

  return rows.map((r, i) => ({
    id: r.p.id,
    upi: r.p.upi,
    state: r.p.state,
    dataSetVersion: r.p.dataSetVersion,
    currentVersion: r.p.currentVersion,
    heatCode: r.p.heatCode,
    batchCode: r.p.batchCode,
    publishedAt: r.p.publishedAt,
    createdAt: r.p.createdAt,
    productId: r.p.productId,
    productName: r.productName,
    productNameZh: r.productNameZh,
    gradeEn: r.gradeEn,
    gradeGb: r.gradeGb,
    scans: scans.get(r.p.id) ?? 0,
    completeness: completeness[i] ?? 0,
  }))
}

export async function getPassport(tenantId: string, passportId: string) {
  const [row] = await db
    .select({ p: passports, product: products })
    .from(passports)
    .innerJoin(products, eq(products.id, passports.productId))
    .where(and(eq(passports.tenantId, tenantId), eq(passports.id, passportId)))
    .limit(1)
  return row ?? null
}

export async function latestVersion(tenantId: string, passportId: string): Promise<PassportVersionRow | null> {
  const [v] = await db
    .select()
    .from(passportVersions)
    .where(and(eq(passportVersions.tenantId, tenantId), eq(passportVersions.passportId, passportId)))
    .orderBy(desc(passportVersions.version))
    .limit(1)
  return v ?? null
}

export async function listVersions(tenantId: string, passportId: string): Promise<PassportVersionRow[]> {
  return db
    .select()
    .from(passportVersions)
    .where(and(eq(passportVersions.tenantId, tenantId), eq(passportVersions.passportId, passportId)))
    .orderBy(desc(passportVersions.version))
}

export async function listEvents(tenantId: string, passportId: string) {
  return db
    .select({ e: passportEvents, actorName: users.name })
    .from(passportEvents)
    .leftJoin(users, eq(users.id, passportEvents.actorUserId))
    .where(and(eq(passportEvents.tenantId, tenantId), eq(passportEvents.passportId, passportId)))
    .orderBy(desc(passportEvents.createdAt))
}

export async function scanStats(tenantId: string, passportId: string): Promise<{ total: number; last30: number }> {
  const since = new Date(Date.now() - 30 * 86_400_000)
  const [all] = await db
    .select({ n: count() })
    .from(passportScans)
    .where(and(eq(passportScans.tenantId, tenantId), eq(passportScans.passportId, passportId)))
  const [recent] = await db
    .select({ n: count() })
    .from(passportScans)
    .where(
      and(
        eq(passportScans.tenantId, tenantId),
        eq(passportScans.passportId, passportId),
        gte(passportScans.createdAt, since),
      ),
    )
  return { total: Number(all?.n ?? 0), last30: Number(recent?.n ?? 0) }
}

/** Keys whose value/unit/verification differ between two bodies. */
export function diffBodies(
  a: PassportBody | null,
  b: PassportBody | null,
): { added: string[]; removed: string[]; changed: string[] } {
  const ak = a?.attributes ?? {}
  const bk = b?.attributes ?? {}
  const added = Object.keys(bk).filter((k) => !(k in ak))
  const removed = Object.keys(ak).filter((k) => !(k in bk))
  const changed = Object.keys(bk).filter((k) => {
    const x = ak[k]
    const y = bk[k]
    if (!x || !y) return false
    return JSON.stringify([x.value, x.unit, x.verification]) !== JSON.stringify([y.value, y.unit, y.verification])
  })
  return { added, removed, changed }
}

/** Heats with their coil / slab / bundle descendants, for the batch picker. */
export async function listTraceTree(tenantId: string, productId?: string) {
  const rows = await db
    .select()
    .from(traceUnits)
    .where(eq(traceUnits.tenantId, tenantId))
    .orderBy(desc(traceUnits.producedAt), traceUnits.code)
  const byParent = new Map<string, typeof rows>()
  for (const r of rows) {
    if (!r.parentId) continue
    byParent.set(r.parentId, [...(byParent.get(r.parentId) ?? []), r])
  }
  const descendants = (id: string): typeof rows => {
    const kids = byParent.get(id) ?? []
    return kids.flatMap((k) => [k, ...descendants(k.id)])
  }
  return rows
    .filter((r) => r.kind === 'heat' && (!productId || !r.productId || r.productId === productId))
    .map((heat) => ({
      heat,
      units: descendants(heat.id).filter((u) => u.kind === 'coil' || u.kind === 'bundle'),
      slabs: descendants(heat.id).filter((u) => u.kind === 'slab'),
    }))
}

// ─── Public (no auth) ────────────────────────────────────────────────────────

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Route params arrive decoded already; tolerate stray % instead of throwing (→ 404, not 500). */
function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}

/**
 * Load a passport for the public page / API by UPI (or uuid). Returns null for
 * unknown passports and for passports that were never published.
 */
export async function getPublicPassport(idOrUpi: string) {
  const key = safeDecode(idOrUpi).trim()
  const where = UUID_RE.test(key)
    ? eq(passports.id, key)
    : or(eq(passports.upi, key), eq(passports.upi, key.toUpperCase()))
  const [p] = await db.select().from(passports).where(where).limit(1)
  if (!p || p.currentVersion === 0) return null
  if (p.state !== 'published' && p.state !== 'suspended' && p.state !== 'revoked') return null
  const [version] = await db
    .select()
    .from(passportVersions)
    .where(and(eq(passportVersions.tenantId, p.tenantId), eq(passportVersions.passportId, p.id)))
    .orderBy(desc(passportVersions.version))
    .limit(1)
  if (!version) return null
  const body = asPassportBody(version.body)
  if (!body) return null
  const [tenant] = await db
    .select({
      id: tenants.id,
      slug: tenants.slug,
      name: tenants.name,
      nameZh: tenants.nameZh,
      website: tenants.website,
    })
    .from(tenants)
    .where(eq(tenants.id, p.tenantId))
    .limit(1)
  const [brand] = await db.select().from(brandThemes).where(eq(brandThemes.tenantId, p.tenantId)).limit(1)
  return { passport: p, version, body, tenant: tenant ?? null, brand: brand ?? null }
}

/** UPI for a passport id or UPI (any state) — used by the QR route; encodes a URL only. */
export async function findPassportUpi(idOrUpi: string): Promise<string | null> {
  const key = safeDecode(idOrUpi).trim()
  const where = UUID_RE.test(key)
    ? eq(passports.id, key)
    : or(eq(passports.upi, key), eq(passports.upi, key.toUpperCase()))
  const [p] = await db.select({ upi: passports.upi }).from(passports).where(where).limit(1)
  return p?.upi ?? null
}

/** Absolute public URL of a passport page. */
export function publicPassportUrl(upi: string, origin?: string): string {
  const base = (process.env.PUBLIC_BASE_URL ?? origin ?? 'http://localhost:3100').replace(/\/+$/, '')
  return `${base}/p/${encodeURIComponent(upi)}`
}

/** Products a passport can be created for (wizard step 1). */
export async function listProductsBrief(tenantId: string) {
  return db
    .select({
      id: products.id,
      name: products.name,
      nameZh: products.nameZh,
      gradeEn: products.gradeEn,
      gradeGb: products.gradeGb,
      standard: products.standard,
      cnCode: products.cnCode,
      form: products.form,
      route: products.route,
      defaultDataSet: products.defaultDataSet,
      status: products.status,
    })
    .from(products)
    .where(eq(products.tenantId, tenantId))
    .orderBy(products.name)
}

/** Existing (non-revoked) passports keyed by trace unit — the picker marks covered coils. */
export async function passportsByTraceUnit(
  tenantId: string,
): Promise<Map<string, { id: string; upi: string; state: PassportState }>> {
  const rows = await db
    .select({ id: passports.id, upi: passports.upi, state: passports.state, traceUnitId: passports.traceUnitId })
    .from(passports)
    .where(eq(passports.tenantId, tenantId))
  const out = new Map<string, { id: string; upi: string; state: PassportState }>()
  for (const r of rows)
    if (r.traceUnitId && r.state !== 'revoked') out.set(r.traceUnitId, { id: r.id, upi: r.upi, state: r.state })
  return out
}
