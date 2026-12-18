export const LOCALES = ['en', 'zh-CN'] as const
export type AppLocale = (typeof LOCALES)[number]
export const DEFAULT_LOCALE: AppLocale = 'zh-CN'
export const LOCALE_COOKIE = 'NEXT_LOCALE'

/** Message namespaces — one JSON file per namespace per locale in /messages/<locale>/. */
export const NAMESPACES = [
  'common',
  'auth',
  'landing',
  'shell',
  'home',
  'org',
  'team',
  'brand',
  'products',
  'masterdata',
  'suppliers',
  'process',
  'tasks',
  'registry',
  'production',
  'passports',
  'passport',
  'portal',
  'admin',
  'trial',
  'audit',
  'guide',
  'sandbox',
  'workspace',
  'access',
  'copilot',
] as const

export function isLocale(v: string | undefined | null): v is AppLocale {
  return v === 'en' || v === 'zh-CN'
}
