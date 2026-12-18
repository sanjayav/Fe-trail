/**
 * Pure, client-safe catalogue helpers (no db / server imports) shared by the
 * product service and the "New product" wizard preview.
 */
import type { DataSetVersion, ProductForm, Route } from '@/server/db/schema'
import { ATTRIBUTES, DATA_SETS } from '@/domain/datasets'
import { OPTIONAL_STEPS, ROUTE_TEMPLATES, type StepTemplate } from '@/domain/process-templates'

export const PRODUCT_FORMS = [
  'hrc',
  'crc',
  'hdg',
  'plate',
  'rebar',
  'wire_rod',
  'section',
] as const satisfies readonly ProductForm[]
export const ROUTES = ['bf_bof', 'dri_eaf', 'scrap_eaf'] as const satisfies readonly Route[]
export const DATA_SET_OPTIONS = ['1.0', '1.5', '2.0'] as const satisfies readonly DataSetVersion[]

/** Downstream steps a product form needs on top of the route template. */
function downstreamFor(form: ProductForm): StepTemplate[] {
  const keys: string[] =
    form === 'hdg' ? ['pickling', 'cold_rolling', 'coating'] : form === 'crc' ? ['pickling', 'cold_rolling'] : []
  return keys.map((k) => OPTIONAL_STEPS.find((s) => s.key === k)).filter((s): s is StepTemplate => Boolean(s))
}

export function templateStepsFor(route: Route, form: ProductForm): StepTemplate[] {
  const base = ROUTE_TEMPLATES[route]
  const extra = downstreamFor(form)
  if (extra.length === 0) return base
  const testIdx = base.findIndex((s) => s.key === 'testing')
  if (testIdx < 0) return [...base, ...extra]
  return [...base.slice(0, testIdx), ...extra, ...base.slice(testIdx)]
}

/** Attribute keys a step supplies under a data set (from ATTRIBUTES[].defaultStep). */
export function attributeKeysForStep(stepKey: string, version: DataSetVersion): string[] {
  const inSet = new Set(DATA_SETS[version].attributes.map((a) => a.key))
  return ATTRIBUTES.filter((a) => a.defaultStep === stepKey && inSet.has(a.key)).map((a) => a.key)
}

export interface DataSetStats {
  total: number
  mandatory: number
  added: number
  byTier: { public: number; legitimate: number; authority: number }
}

export function dataSetStats(version: DataSetVersion): DataSetStats {
  const attrs = DATA_SETS[version].attributes
  return {
    total: attrs.length,
    mandatory: attrs.filter((a) => a.necessity === 'mandatory').length,
    added: attrs.filter((a) => a.since === version).length,
    byTier: {
      public: attrs.filter((a) => a.tier === 'public').length,
      legitimate: attrs.filter((a) => a.tier === 'legitimate').length,
      authority: attrs.filter((a) => a.tier === 'authority').length,
    },
  }
}

/** CN code: 4–8 digits (HS heading → CN subheading). */
export const CN_CODE_RE = /^\d{4,8}$/
