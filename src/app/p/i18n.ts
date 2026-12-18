/**
 * Public passport i18n. The page must honour `?lang=` independently of the
 * console locale cookie, so it loads its own namespace and formats strings
 * itself (simple `{name}` interpolation — no client runtime).
 */
import en from '@messages/en/passport.json'
import zh from '@messages/zh-CN/passport.json'
import { isLocale, type AppLocale } from '@/i18n/config'
import { resolveLocale } from '@/i18n/request'

export type PT = (key: string, values?: Record<string, string | number>) => string

function lookup(tree: unknown, key: string): string | null {
  let node: unknown = tree
  for (const part of key.split('.')) {
    if (!node || typeof node !== 'object') return null
    node = (node as Record<string, unknown>)[part]
  }
  return typeof node === 'string' ? node : null
}

export function passportT(locale: AppLocale): PT {
  const primary: unknown = locale === 'zh-CN' ? zh : en
  return (key, values) => {
    const raw = lookup(primary, key) ?? lookup(en, key) ?? key
    if (!values) return raw
    return raw.replace(/\{(\w+)\}/g, (m, name: string) => (name in values ? String(values[name]) : m))
  }
}

/** `?lang=` first, else cookie / Accept-Language. */
export async function passportLocale(lang: string | string[] | undefined): Promise<AppLocale> {
  const l = Array.isArray(lang) ? lang[0] : lang
  if (isLocale(l)) return l
  return resolveLocale()
}

export type PassportView = 'public' | 'customer' | 'authority'

export function parseView(v: string | string[] | undefined): PassportView {
  const s = Array.isArray(v) ? v[0] : v
  return s === 'customer' || s === 'authority' ? s : 'public'
}

export function tiersFor(view: PassportView): ('public' | 'legitimate' | 'authority')[] {
  if (view === 'authority') return ['public', 'legitimate', 'authority']
  if (view === 'customer') return ['public', 'legitimate']
  return ['public']
}
