/**
 * The signed passport body — the payload of a `passport_versions` row.
 *
 * Built by `buildPassportBody` in `src/server/services/passport-issue.ts`,
 * canonicalised with RFC 8785 JCS, hashed (SHA-256) and signed (Ed25519).
 * Read by the public page `/p/[id]`, the verify endpoint and machine readers
 * (`/api/passports/[id]/body.json`).
 *
 * Rules
 *  - JSON-safe only: no `undefined`, no `Date` (ISO strings instead), so the
 *    stored jsonb re-canonicalises to exactly the bytes that were signed.
 *  - Presentation (brand theme, logo, accent) is NEVER part of the body; a
 *    brand change must not change the signature.
 *  - Every attribute is pinned to its data point (`dataPointId`) or marked as
 *    derived from master data (`source: 'master_data'`, `dataPointId: null`).
 */
import type { AccessTier, AttrGroup } from '@/domain/datasets'
import type { DataSetVersion, ProductForm, Route, SourceKind, Verification } from '@/server/db/schema'

export const PASSPORT_BODY_CONTEXT = [
  'https://www.w3.org/ns/credentials/v2',
  'https://fetrail.com/ns/steel-dpp/v1',
] as const

export const PASSPORT_BODY_TYPE = 'SteelProductPassport' as const

/** Where an attribute value came from. `master_data` = derived from catalogue / organisation records. */
export type AttributeSource = SourceKind | 'master_data'

/** Value of an attribute: a scalar, or a file reference for file-typed attributes. */
export type AttributeValue = string | number | boolean | { fileId: string; name: string } | null

export interface PassportAttribute {
  value: AttributeValue
  unit: string | null
  tier: AccessTier
  group: AttrGroup
  source: AttributeSource
  verification: Verification
  dataPointId: string | null
  /** subject the value was recorded against: passport | trace_unit | product | site | party | master */
  subjectType: string
  recordedAt: string | null
}

export interface PassportIssuer {
  did: string
  name: string
  nameZh: string | null
  uscc: string | null
  bpnl: string | null
  eori: string | null
  address: string | null
  city: string | null
  country: string
  website: string | null
}

export interface PassportProduct {
  id: string
  name: string
  nameZh: string | null
  gradeEn: string
  gradeGb: string | null
  standard: string | null
  cnCode: string | null
  form: ProductForm
  route: Route
  gtin: string | null
  description: string | null
  descriptionZh: string | null
}

export interface PassportSite {
  name: string
  nameZh: string | null
  bpns: string | null
  function: string
  city: string | null
  country: string
  cbamInstallationId: string | null
}

export interface PassportTrace {
  heat: string | null
  slab: string | null
  coil: string | null
  /** kind of the unit this passport covers (coil for flat, heat / bundle for long products) */
  unitKind: string | null
  quantityT: number | null
  producedAt: string | null
  site: PassportSite | null
}

/** One stop on the origin trail (mine → pellet plant → BF → BOF → … → coil). */
export interface PassportTrailStep {
  key: string
  name: string
  nameZh: string | null
  /** 'supply' = upstream party site, 'process' = a step of the product's process map */
  kind: 'supply' | 'process'
  siteName: string | null
  siteNameZh: string | null
  bpns: string | null
  city: string | null
  country: string | null
  /** supply-chain tier for upstream stops (1 = direct supplier, 2 = sub-supplier) */
  tier: number | null
}

export interface PassportCertificate {
  kind: string
  reference: string
  issuer: string | null
  validFrom: string | null
  validUntil: string | null
  subject: 'tenant' | 'product' | 'site'
}

/** Supply-chain party — names and countries only (no contacts, no identifiers). */
export interface PassportSupplyParty {
  name: string
  nameZh: string | null
  country: string
  tier: number
}

export interface PassportBody {
  '@context': readonly string[]
  /** UPI */
  id: string
  type: typeof PASSPORT_BODY_TYPE
  /** data-set label, e.g. '1.5' — the attribute list is `DATA_SETS[dataSet]` */
  dataSet: DataSetVersion
  version: number
  issuedAt: string
  issuer: PassportIssuer
  product: PassportProduct
  trace: PassportTrace
  trail: PassportTrailStep[]
  attributes: Record<string, PassportAttribute>
  certificates: PassportCertificate[]
  supplyChain: PassportSupplyParty[]
  /** previous signed version (hash chain across versions); null for version 1 */
  previous: { version: number; bodySha256: string } | null
  changeReason: string | null
}

/** Proof stored next to the body in `passport_versions`. */
export interface PassportProof {
  type: 'Ed25519Signature2020'
  verificationMethod: string
  keyId: string
  bodySha256: string
  signature: string
  created: string
}

/** Narrow a jsonb body coming back from the database. */
export function asPassportBody(raw: unknown): PassportBody | null {
  if (!raw || typeof raw !== 'object') return null
  const b = raw as Partial<PassportBody>
  if (b.type !== PASSPORT_BODY_TYPE || typeof b.id !== 'string' || !b.attributes || !b.product) return null
  return b as PassportBody
}

/** Read a scalar attribute value as a number (null when missing or non-numeric). */
export function attrNumber(body: PassportBody, key: string): number | null {
  const v = body.attributes[key]?.value
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v)
    return Number.isFinite(n) ? n : null
  }
  return null
}

/** Read a scalar attribute value as display text (null when missing). */
export function attrText(body: PassportBody, key: string): string | null {
  const v = body.attributes[key]?.value
  if (v === null || v === undefined) return null
  if (typeof v === 'object') return v.name
  return String(v)
}
