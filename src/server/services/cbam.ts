/**
 * CBAM view — embedded emissions per product and installation.
 *
 * Source of truth: the signed passport bodies (values pinned at publication)
 * for exported tonnage; live-resolved product data for products that have no
 * published passport yet. Definitive CBAM period applies since 1 Jan 2026
 * (Regulation (EU) 2023/956).
 */
import { and, desc, eq, inArray, sql } from 'drizzle-orm'
import { db } from '@/server/db/client'
import { parties, passportVersions, passports, products, tasks, type Route } from '@/server/db/schema'
import { productContextSubjects, resolveAttributes } from '@/server/services/datapoints'
import { asPassportBody, attrNumber, attrText, type PassportBody } from '@/domain/passport-body'
import { csvCell } from '@/lib/csv'

export interface CbamRow {
  productId: string
  productName: string
  productNameZh: string | null
  cnCode: string | null
  route: Route
  installationId: string | null
  installationName: string | null
  installationNameZh: string | null
  country: string | null
  /** t CO2e / t */
  seeDirect: number | null
  seeIndirect: number | null
  seePrecursor: number | null
  valueBasis: 'actual' | 'default' | 'mixed' | null
  tonnes: number
  passports: number
  /** t CO2e = tonnes × (direct + indirect + precursor) */
  totalEmbedded: number | null
  period: string
  verifier: string | null
  /** true when computed from published passports, false = model-level estimate */
  fromPassports: boolean
}

export interface PrecursorStatus {
  partyId: string | null
  partyName: string
  partyNameZh: string | null
  country: string | null
  taskTitle: string | null
  taskTitleZh: string | null
  status: string
  dueAt: Date | null
}

function num(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v)
  return null
}

function weighted(values: { v: number | null; w: number }[]): number | null {
  const present = values.filter((x): x is { v: number; w: number } => x.v !== null)
  if (present.length === 0) return null
  const wSum = present.reduce((s, x) => s + x.w, 0)
  if (wSum <= 0) return present.reduce((s, x) => s + x.v, 0) / present.length
  return present.reduce((s, x) => s + x.v * x.w, 0) / wSum
}

function yearOf(iso: string | null): number | null {
  if (!iso) return null
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : d.getUTCFullYear()
}

function verifierOf(body: PassportBody): string | null {
  const cert =
    body.certificates.find((c) => c.kind === 'cbam_verification') ??
    body.certificates.find((c) => c.kind === 'pcf_verification')
  return cert?.issuer ?? null
}

export async function cbamOverview(tenantId: string): Promise<{ rows: CbamRow[]; precursors: PrecursorStatus[] }> {
  const productRows = await db.select().from(products).where(eq(products.tenantId, tenantId)).orderBy(products.name)

  const published = await db
    .select({ p: passports })
    .from(passports)
    .where(and(eq(passports.tenantId, tenantId), inArray(passports.state, ['published', 'suspended'])))
  const ids = published.map((r) => r.p.id)
  const versions = ids.length
    ? await db
        .select()
        .from(passportVersions)
        .where(and(eq(passportVersions.tenantId, tenantId), inArray(passportVersions.passportId, ids)))
        .orderBy(desc(passportVersions.version))
    : []
  const latestBody = new Map<string, PassportBody>()
  for (const v of versions) {
    if (latestBody.has(v.passportId)) continue
    const body = asPassportBody(v.body)
    if (body) latestBody.set(v.passportId, body)
  }

  // Group published passports by (product, installation).
  type Acc = { product: (typeof productRows)[number]; bodies: PassportBody[] }
  const groups = new Map<string, Acc>()
  for (const { p } of published) {
    const body = latestBody.get(p.id)
    const product = productRows.find((x) => x.id === p.productId)
    if (!body || !product) continue
    const inst = attrText(body, 'cbam.installation_id') ?? body.trace.site?.cbamInstallationId ?? '—'
    const key = `${p.productId}::${inst}`
    const acc = groups.get(key) ?? { product, bodies: [] }
    acc.bodies.push(body)
    groups.set(key, acc)
  }

  const rows: CbamRow[] = []
  for (const [key, { product, bodies }] of groups) {
    const inst = key.split('::')[1] ?? '—'
    const items = bodies.map((b) => ({ b, w: b.trace.quantityT ?? 0 }))
    const tonnes = items.reduce((s, x) => s + x.w, 0)
    const seeDirect = weighted(items.map((x) => ({ v: attrNumber(x.b, 'cbam.direct_see'), w: x.w })))
    const seeIndirect = weighted(items.map((x) => ({ v: attrNumber(x.b, 'cbam.indirect_see'), w: x.w })))
    const seePrecursor = weighted(items.map((x) => ({ v: attrNumber(x.b, 'cbam.precursor_see'), w: x.w })))
    const bases = new Set(bodies.map((b) => attrText(b, 'cbam.value_basis')).filter((x): x is string => !!x))
    const years = bodies.map((b) => yearOf(b.trace.producedAt ?? b.issuedAt)).filter((y): y is number => y !== null)
    const minY = years.length ? Math.min(...years) : new Date().getUTCFullYear()
    const maxY = years.length ? Math.max(...years) : minY
    const site = bodies[0]?.trace.site ?? null
    const see =
      seeDirect === null && seeIndirect === null && seePrecursor === null
        ? null
        : (seeDirect ?? 0) + (seeIndirect ?? 0) + (seePrecursor ?? 0)
    rows.push({
      productId: product.id,
      productName: product.name,
      productNameZh: product.nameZh,
      cnCode: product.cnCode,
      route: product.route,
      installationId: inst === '—' ? null : inst,
      installationName: site?.name ?? null,
      installationNameZh: site?.nameZh ?? null,
      country: site?.country ?? null,
      seeDirect,
      seeIndirect,
      seePrecursor,
      valueBasis: bases.size === 0 ? null : bases.size > 1 ? 'mixed' : ([...bases][0] as 'actual' | 'default'),
      tonnes,
      passports: bodies.length,
      totalEmbedded: see === null ? null : see * tonnes,
      period: minY === maxY ? String(minY) : `${minY}–${maxY}`,
      verifier: bodies.map(verifierOf).find((x) => !!x) ?? null,
      fromPassports: true,
    })
  }

  // Products without a published passport: model-level resolved values, 0 t exported.
  const covered = new Set(rows.map((r) => r.productId))
  for (const product of productRows) {
    if (covered.has(product.id)) continue
    const ctx = await productContextSubjects(tenantId, product.id)
    const resolved = await resolveAttributes(tenantId, {
      productId: product.id,
      siteIds: ctx.siteIds,
      partyIds: ctx.partyIds,
    })
    const seeDirect = num(resolved['cbam.direct_see']?.value)
    const seeIndirect = num(resolved['cbam.indirect_see']?.value)
    const seePrecursor = num(resolved['cbam.precursor_see']?.value)
    const basis = resolved['cbam.value_basis']?.value
    rows.push({
      productId: product.id,
      productName: product.name,
      productNameZh: product.nameZh,
      cnCode: product.cnCode,
      route: product.route,
      installationId:
        typeof resolved['cbam.installation_id']?.value === 'string'
          ? (resolved['cbam.installation_id'].value as string)
          : null,
      installationName: null,
      installationNameZh: null,
      country: null,
      seeDirect,
      seeIndirect,
      seePrecursor,
      valueBasis: basis === 'actual' || basis === 'default' ? basis : null,
      tonnes: 0,
      passports: 0,
      totalEmbedded: 0,
      period: String(new Date().getUTCFullYear()),
      verifier: null,
      fromPassports: false,
    })
  }

  rows.sort(
    (a, b) =>
      a.productName.localeCompare(b.productName) || (a.installationId ?? '').localeCompare(b.installationId ?? ''),
  )

  // Precursor data from suppliers: tasks asking for precursor emissions.
  const taskRows = await db
    .select({ t: tasks, party: parties })
    .from(tasks)
    .leftJoin(parties, eq(parties.id, tasks.assigneePartyId))
    .where(
      and(
        eq(tasks.tenantId, tenantId),
        sql`${tasks.attributeKeys} && ARRAY['cbam.precursor_see', 'cbam.direct_see', 'cbam.indirect_see']::text[]`,
      ),
    )
    .orderBy(desc(tasks.updatedAt))
  const precursors: PrecursorStatus[] = taskRows
    .filter((r) => r.t.assigneeType === 'party')
    .map((r) => ({
      partyId: r.party?.id ?? null,
      partyName: r.party?.name ?? '—',
      partyNameZh: r.party?.nameZh ?? null,
      country: r.party?.country ?? null,
      taskTitle: r.t.title,
      taskTitleZh: r.t.titleZh,
      status: r.t.status,
      dueAt: r.t.dueAt,
    }))

  // Precursor suppliers that have never been asked.
  const asked = new Set(precursors.map((p) => p.partyId))
  const precursorParties = await db
    .select()
    .from(parties)
    .where(and(eq(parties.tenantId, tenantId), sql`'precursor_supplier' = ANY(${parties.roles})`))
  for (const p of precursorParties) {
    if (asked.has(p.id)) continue
    precursors.push({
      partyId: p.id,
      partyName: p.name,
      partyNameZh: p.nameZh,
      country: p.country,
      taskTitle: null,
      taskTitleZh: null,
      status: 'not_requested',
      dueAt: null,
    })
  }

  return { rows, precursors }
}

/** CSV cell escaping (RFC 4180). */
const cell = (v: string | number | null) => csvCell(v, { decimals: 4 })

const ROUTE_CSV: Record<Route, string> = {
  bf_bof: 'Basic oxygen steel (BF-BOF)',
  dri_eaf: 'Electric arc furnace steel (DRI-EAF)',
  scrap_eaf: 'Electric arc furnace steel (scrap-EAF)',
}

/**
 * Summary of the EU Commission's CBAM operator communication template
 * (installation → goods → SEE). Mapping to the official Excel template v2.1
 * sheets is the next step.
 */
export function cbamCsv(rows: CbamRow[]): string {
  const header = [
    'Installation',
    'Installation name',
    'Country',
    'CN code',
    'Goods',
    'Production route',
    'Quantity (t)',
    'SEE direct (tCO2e/t)',
    'SEE indirect (tCO2e/t)',
    'Precursor SEE (tCO2e/t)',
    'Total embedded emissions (tCO2e)',
    'Actual/default',
    'Reporting period',
    'Verifier',
  ]
  const lines = [header.map((h) => cell(h)).join(',')]
  for (const r of rows) {
    lines.push(
      [
        r.installationId,
        r.installationName,
        r.country,
        r.cnCode,
        r.productName,
        ROUTE_CSV[r.route],
        Number(r.tonnes.toFixed(3)),
        r.seeDirect,
        r.seeIndirect,
        r.seePrecursor,
        r.totalEmbedded === null ? null : Number(r.totalEmbedded.toFixed(3)),
        r.valueBasis,
        r.period,
        r.verifier,
      ]
        .map((v) => cell(v))
        .join(','),
    )
  }
  return lines.join('\r\n') + '\r\n'
}
