import type { AppLocale } from '@/i18n/config'

/** Pick the localised variant of a bilingual DB field: zh value when locale is zh-CN and present, else en. */
export function pick(locale: AppLocale | string, en: string | null | undefined, zh?: string | null): string {
  if (locale === 'zh-CN' && zh) return zh
  return en ?? zh ?? ''
}
