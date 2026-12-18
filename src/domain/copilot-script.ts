/**
 * CBAM Copilot (Beta): the scripted pre-audit.
 *
 * The copilot is a pure mock: no model is called. The ten checks, their
 * outcome mix (6 pass · 3 warning · 1 fail), the reasoning narrative and the
 * exposure maths are fixed here. They are personalised with the product's real
 * name, grade, CN code, route, installation and (where present) CBAM figures,
 * so the demo feels real while every finding remains illustrative.
 *
 * The report is locale-agnostic: texts live in `messages/{en,zh-CN}/copilot.json`
 * keyed by check id; the report only carries ids, statuses and parameters. The
 * stored snapshot therefore renders in whichever language the reader uses.
 *
 * Pure module: no `next/*`, no DB.
 */
import type { ProductForm, Route } from '@/server/db/schema'

/** Runs per tenant (demo allowance). */
export const COPILOT_RUN_LIMIT = 10
/** Illustrative EU CBAM certificate price, EUR / t CO2e (assumption, labelled in the UI). */
export const ILLUSTRATIVE_CERT_PRICE_EUR = 75
/** Illustrative carbon price effectively paid under China's national ETS, net of free allocation (assumption). */
export const ILLUSTRATIVE_ETS_PRICE_EUR = 8
/** Volume used when no passport has been published for the product yet (assumption). */
export const ASSUMED_TONNES = 5000
export const COPILOT_MODEL = 'fe-copilot-sim-0.9'

export const CHECK_IDS = [
  'scope',
  'installation',
  'direct',
  'indirect',
  'precursor',
  'monitoring',
  'verification',
  'carbonPrice',
  'period',
  'evidence',
] as const
export type CheckId = (typeof CHECK_IDS)[number]
export type CheckStatus = 'pass' | 'warning' | 'fail'
export type CopilotAction = 'requestPrecursor' | 'openProcess' | 'exportTemplate' | 'uploadEvidence'

export type Params = Record<string, string | number>

export interface CopilotCheck {
  id: CheckId
  status: CheckStatus
  /** check-specific values for the evidence / finding messages */
  params: Params
  action: CopilotAction | null
}

export interface CopilotProductFacts {
  productId: string
  name: string
  nameZh: string | null
  gradeEn: string
  gradeGb: string | null
  cnCode: string | null
  form: ProductForm
  route: Route
  installationId: string | null
  installationName: string | null
  installationNameZh: string | null
  seeDirect: number | null
  seeIndirect: number | null
  seePrecursor: number | null
  valueBasis: 'actual' | 'default' | 'mixed' | null
  /** tonnes covered by published passports (0 when none) */
  tonnes: number
  passports: number
  verifier: string | null
  precursorTotal: number
  precursorMissing: number
  missingSupplierName: string | null
  missingSupplierNameZh: string | null
}

export interface CopilotReport {
  version: 1
  model: string
  generatedAt: string
  product: {
    id: string
    name: string
    nameZh: string | null
    gradeEn: string
    gradeGb: string | null
    cnCode: string | null
    form: ProductForm
    route: Route
    installationId: string
    installationName: string | null
    installationNameZh: string | null
  }
  supplier: { name: string | null; nameZh: string | null }
  verifier: string | null
  score: number
  counts: Record<CheckStatus, number>
  /** in scan order */
  checks: CopilotCheck[]
  exposure: {
    tonnes: number
    tonnesSource: 'passports' | 'assumed'
    seeDirect: number
    seePrecursor: number
    /** t CO2e / t counted for certificates (direct + precursor; indirect excluded for iron & steel) */
    embeddedPerT: number
    totalEmbeddedT: number
    certPriceEur: number
    etsPriceEur: number
    grossEur: number
    deductionEur: number
    netEur: number
  }
  /** narrative lines streamed in the "AI reasoning" panel; text keys under `reasoning.*` */
  reasoning: { key: string; params: Params }[]
  year: number
}

/** Scripted fall-backs when the product has no CBAM figures yet (illustrative only). */
const ROUTE_FALLBACK: Record<Route, { direct: number; indirect: number; precursor: number }> = {
  bf_bof: { direct: 1.92, indirect: 0.16, precursor: 0.31 },
  dri_eaf: { direct: 0.94, indirect: 0.38, precursor: 0.22 },
  scrap_eaf: { direct: 0.14, indirect: 0.36, precursor: 0.05 },
}

const SEVERITY: Record<CheckStatus, number> = { fail: 0, warning: 1, pass: 2 }

const round = (v: number, d = 3) => Math.round(v * 10 ** d) / 10 ** d

/** Sort checks for the findings list: fail → warning → pass, keeping scan order within each. */
export function bySeverity(checks: CopilotCheck[]): CopilotCheck[] {
  return checks
    .map((c, i) => ({ c, i }))
    .sort((a, b) => SEVERITY[a.c.status] - SEVERITY[b.c.status] || a.i - b.i)
    .map((x) => x.c)
}

export function buildCopilotReport(f: CopilotProductFacts, now: Date = new Date()): CopilotReport {
  const fb = ROUTE_FALLBACK[f.route]
  const direct = f.seeDirect ?? fb.direct
  const indirect = f.seeIndirect ?? fb.indirect
  const precursorSee = f.seePrecursor ?? fb.precursor
  const year = now.getUTCFullYear()
  const cn = f.cnCode ?? '7208 39 00'
  const chapter = cn.replace(/\D/g, '').slice(0, 2) || '72'
  const installationId = f.installationId ?? 'CN-INST-0001'

  // Precursor coverage: real counts when there is a gap, otherwise the scripted "2 of 3".
  const total = Math.max(3, f.precursorTotal)
  const missing = Math.max(1, f.precursorMissing)
  const provided = Math.max(0, total - missing)

  const defaultShare = f.valueBasis === 'default' ? 100 : f.valueBasis === 'actual' ? 18 : 35
  // Part of the tonnage is scripted onto default values, so only a pure-default basis is shown as such.
  const basis = f.valueBasis === 'default' ? 'default' : 'mixed'

  const checks: CopilotCheck[] = [
    { id: 'scope', status: 'pass', params: { chapter }, action: null },
    { id: 'installation', status: 'pass', params: {}, action: null },
    { id: 'direct', status: 'warning', params: { direct: round(direct), defaultShare, basis }, action: 'openProcess' },
    { id: 'indirect', status: 'pass', params: { indirect: round(indirect) }, action: null },
    { id: 'precursor', status: 'fail', params: { provided, total }, action: 'requestPrecursor' },
    { id: 'monitoring', status: 'pass', params: {}, action: null },
    {
      id: 'verification',
      status: 'warning',
      params: { hasVerifier: f.verifier ? 'yes' : 'no' },
      action: 'exportTemplate',
    },
    { id: 'carbonPrice', status: 'warning', params: {}, action: 'uploadEvidence' },
    { id: 'period', status: 'pass', params: { year }, action: null },
    { id: 'evidence', status: 'pass', params: { passports: Math.max(1, f.passports) }, action: null },
  ]

  const counts: Record<CheckStatus, number> = { pass: 0, warning: 0, fail: 0 }
  for (const c of checks) counts[c.status] += 1
  const score = Math.max(0, 100 - counts.warning * 6 - counts.fail * 10)

  const tonnesSource = f.tonnes > 0 ? 'passports' : 'assumed'
  const tonnes = f.tonnes > 0 ? round(f.tonnes, 1) : ASSUMED_TONNES
  const embeddedPerT = round(direct + precursorSee)
  const totalEmbeddedT = round(tonnes * embeddedPerT, 1)
  const grossEur = Math.round(totalEmbeddedT * ILLUSTRATIVE_CERT_PRICE_EUR)
  const deductionEur = Math.round(tonnes * direct * ILLUSTRATIVE_ETS_PRICE_EUR)
  const netEur = Math.max(0, grossEur - deductionEur)

  return {
    version: 1,
    model: COPILOT_MODEL,
    generatedAt: now.toISOString(),
    product: {
      id: f.productId,
      name: f.name,
      nameZh: f.nameZh,
      gradeEn: f.gradeEn,
      gradeGb: f.gradeGb,
      cnCode: cn,
      form: f.form,
      route: f.route,
      installationId,
      installationName: f.installationName,
      installationNameZh: f.installationNameZh,
    },
    supplier: { name: f.missingSupplierName, nameZh: f.missingSupplierNameZh },
    verifier: f.verifier,
    score,
    counts,
    checks,
    exposure: {
      tonnes,
      tonnesSource,
      seeDirect: round(direct),
      seePrecursor: round(precursorSee),
      embeddedPerT,
      totalEmbeddedT,
      certPriceEur: ILLUSTRATIVE_CERT_PRICE_EUR,
      etsPriceEur: ILLUSTRATIVE_ETS_PRICE_EUR,
      grossEur,
      deductionEur,
      netEur,
    },
    reasoning: [
      { key: 'read', params: {} },
      { key: 'scope', params: {} },
      { key: 'route', params: {} },
      { key: 'precursor', params: { provided, total } },
      { key: 'verify', params: {} },
      { key: 'exposure', params: { tonnes, price: ILLUSTRATIVE_CERT_PRICE_EUR, score } },
    ],
    year,
  }
}

/** Narrow an unknown jsonb snapshot back to a report (stored snapshots only ever come from `buildCopilotReport`). */
export function asCopilotReport(v: unknown): CopilotReport | null {
  if (!v || typeof v !== 'object') return null
  const r = v as Partial<CopilotReport>
  if (r.version !== 1 || !Array.isArray(r.checks) || !r.product || !r.exposure) return null
  return r as CopilotReport
}
