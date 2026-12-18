import type { PresetSummary } from '@/lib/api'

/**
 * Display facts for a simulator preset.
 *
 * The `/api/v1/presets/` payload currently ships `carbon.valueKgCo2ePerKg`
 * and `carbon.industryAverageKgCo2ePerKg`, while the TS `PresetSummary`
 * type still declares the legacy per-tonne fields (and `brand`), so reading
 * the typed fields directly yields `undefined` / NaN. This narrows the
 * payload defensively and returns only values that are actually present —
 * never a computed stand-in.
 */
export interface PresetFacts {
  /** Product name to show (trade name → grade code → label). */
  name: string
  /** Cradle-to-gate PCF, kg CO₂e per kg, or null when absent. */
  pcfKgPerKg: number | null
  /** Industry average for the same metal/form, kg CO₂e per kg, or null. */
  industryKgPerKg: number | null
  /** Recycled content %, or null when absent. */
  recycledPct: number | null
  /** Human form, e.g. "ingot 25kg". */
  form: string
}

function num(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}

function field(obj: unknown, key: string): unknown {
  return typeof obj === 'object' && obj !== null ? (obj as Record<string, unknown>)[key] : undefined
}

export function presetFacts(p: PresetSummary): PresetFacts {
  const raw: unknown = p
  const carbon = field(raw, 'carbon')
  const perTonne = num(field(carbon, 'valueKgCo2ePerTonne'))
  const avgPerTonne = num(field(carbon, 'industryAverageKgCo2ePerTonne'))
  const pcf =
    num(field(raw, 'pcfKgCo2ePerKg')) ??
    num(field(carbon, 'valueKgCo2ePerKg')) ??
    (perTonne !== null ? perTonne / 1000 : null)
  const avg =
    num(field(raw, 'industryAverageKgCo2ePerKg')) ??
    num(field(carbon, 'industryAverageKgCo2ePerKg')) ??
    (avgPerTonne !== null ? avgPerTonne / 1000 : null)
  const recycled = num(field(field(raw, 'recycledContent'), 'totalPercent'))
  const str = (k: string): string | null => {
    const v = field(raw, k)
    return typeof v === 'string' && v.length > 0 ? v : null
  }
  const formRaw = str('form')
  return {
    name: str('tradeName') ?? str('gradeCode') ?? str('brand') ?? p.label,
    pcfKgPerKg: pcf,
    industryKgPerKg: avg,
    recycledPct: recycled,
    form: formRaw ? formRaw.replace(/_/g, ' ') : '—',
  }
}

/** "0.95" / "3.4" — up to two decimals, no trailing zeros. */
export function fmtPcf(v: number | null): string {
  if (v === null) return '—'
  return v.toLocaleString(undefined, { maximumFractionDigits: 2 })
}
