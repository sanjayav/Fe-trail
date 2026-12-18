import { getRequestConfig } from 'next-intl/server'
import { APP_TIME_ZONE } from '@/lib/datetime'
import { cookies, headers } from 'next/headers'
import { DEFAULT_LOCALE, LOCALE_COOKIE, NAMESPACES, isLocale, type AppLocale } from './config'

/**
 * Locale: explicit cookie → the browser's most-preferred language → default (zh-CN; the client is in China).
 * Any non-Chinese first choice (de, fr, it, …) gets English: EU buyers scanning a passport QR must not land in Chinese.
 */
export async function resolveLocale(): Promise<AppLocale> {
  const c = (await cookies()).get(LOCALE_COOKIE)?.value
  if (isLocale(c)) return c
  return localeFromAcceptLanguage((await headers()).get('accept-language'))
}

export function localeFromAcceptLanguage(header: string | null): AppLocale {
  const ranked = (header ?? '')
    .split(',')
    .map((part, i) => {
      const [tag = '', ...params] = part.trim().split(';')
      const q = params.map((p) => p.trim()).find((p) => p.startsWith('q='))
      const weight = q ? Number(q.slice(2)) : 1
      return { tag: tag.toLowerCase(), weight: Number.isFinite(weight) ? weight : 0, i }
    })
    .filter((l) => l.tag && l.tag !== '*' && l.weight > 0)
    .sort((a, b) => b.weight - a.weight || a.i - b.i)
  const top = ranked[0]
  if (!top) return DEFAULT_LOCALE
  return top.tag.startsWith('zh') ? 'zh-CN' : 'en'
}

async function load(locale: AppLocale) {
  const entries = await Promise.all(
    NAMESPACES.map(async (ns) => {
      const mod = (await import(`../../messages/${locale}/${ns}.json`)) as { default: Record<string, unknown> }
      return [ns, mod.default] as const
    }),
  )
  return Object.fromEntries(entries)
}

export default getRequestConfig(async () => {
  const locale = await resolveLocale()
  const [messages, fallback] = await Promise.all([load(locale), locale === 'en' ? null : load('en')])
  return {
    locale,
    messages: fallback ? deepMerge(fallback, messages) : messages,
    timeZone: APP_TIME_ZONE,
    onError: () => {},
    getMessageFallback: ({ key, namespace }) => `${namespace ? namespace + '.' : ''}${key}`,
  }
})

function deepMerge(base: Record<string, unknown>, over: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...base }
  for (const [k, v] of Object.entries(over)) {
    const b = out[k]
    out[k] =
      v && typeof v === 'object' && !Array.isArray(v) && b && typeof b === 'object' && !Array.isArray(b)
        ? deepMerge(b as Record<string, unknown>, v as Record<string, unknown>)
        : v
  }
  return out
}
