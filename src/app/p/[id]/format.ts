/** Formatting helpers for the public passport (server-only usage, no runtime deps). */
import { ATTRIBUTE_BY_KEY } from '@/domain/datasets'
import type { PassportAttribute } from '@/domain/passport-body'
import type { AppLocale } from '@/i18n/config'
import type { PT } from '../i18n'
import { APP_TIME_ZONE } from '@/lib/datetime'

export function fmtNumber(locale: AppLocale, n: number, maxDigits = 3, minDigits = 0): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: maxDigits, minimumFractionDigits: minDigits }).format(n)
}

export function fmtDate(locale: AppLocale, iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return new Intl.DateTimeFormat(locale, {
    timeZone: APP_TIME_ZONE,
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(d)
}

export function fmtDateTime(locale: AppLocale, iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return new Intl.DateTimeFormat(locale, {
    timeZone: APP_TIME_ZONE,
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(d)
}

export function countryName(locale: AppLocale, code: string | null | undefined): string {
  if (!code) return '—'
  const c = code.trim().toUpperCase()
  if (!/^[A-Z]{2}$/.test(c)) return code
  try {
    return new Intl.DisplayNames([locale], { type: 'region' }).of(c) ?? c
  } catch {
    return c
  }
}

export function asNumber(v: PassportAttribute['value'] | undefined): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v)
  return null
}

/** Display text for an attribute value, localised (enum labels, countries, dates, numbers + unit). */
export function fmtAttr(key: string, attr: PassportAttribute | undefined, locale: AppLocale, t: PT): string {
  if (!attr || attr.value === null) return '—'
  const def = ATTRIBUTE_BY_KEY[key]
  const v = attr.value
  if (typeof v === 'object') return v.name
  if (typeof v === 'boolean') return v ? '✓' : '—'
  if (key === 'product.form') return t(`forms.${String(v)}`)
  if (key === 'origin.route') return t(`routes.${String(v)}`)
  if (key === 'origin.country' || key === 'origin.melt_pour_country') return countryName(locale, String(v))
  if (def?.type === 'date') return fmtDate(locale, String(v))
  if (def?.options) {
    const opt = def.options.find((o) => o.value === String(v))
    if (opt) return locale === 'zh-CN' ? opt.labelZh : opt.label
  }
  const n = asNumber(v)
  if (n !== null && (def?.type === 'number' || def?.type === 'percent')) {
    const unit = attr.unit ?? def.unit ?? null
    const s = fmtNumber(locale, n, def.type === 'percent' ? 1 : 3)
    if (!unit) return s
    return unit === '%' ? `${s}%` : `${s} ${unit}`
  }
  return String(v)
}

export function attrLabel(key: string, locale: AppLocale): string {
  const def = ATTRIBUTE_BY_KEY[key]
  if (!def) return key
  return locale === 'zh-CN' ? def.labelZh : def.label
}

/** Only allow a #RRGGBB accent from the database into the inline style. */
export function safeAccent(accent: string | null | undefined): string | null {
  return accent && /^#[0-9a-fA-F]{6}$/.test(accent) ? accent : null
}
