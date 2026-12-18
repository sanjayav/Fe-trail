/**
 * Turns a locale-agnostic CopilotReport into localised strings. Hook-based so it
 * works in both Server Components (report route) and Client Components (live scan).
 */
import { useLocale, useTranslations } from 'next-intl'
import { pick } from '@/lib/i18n-text'
import type { CheckId, CopilotCheck, CopilotReport, Params } from '@/domain/copilot-script'

export function useCopilotText(report: CopilotReport) {
  const t = useTranslations('copilot')
  const tc = useTranslations('common')
  const locale = useLocale()
  const nf = (v: number, digits = 2) => new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(v)

  const p = report.product
  const base: Record<string, string> = {
    product: pick(locale, p.name, p.nameZh),
    grade: locale === 'zh-CN' ? (p.gradeGb ?? p.gradeEn) : p.gradeEn,
    cn: p.cnCode ?? t('unknown'),
    route: tc(`routes.${p.route}`),
    installation: p.installationId,
    supplier: pick(locale, report.supplier.name, report.supplier.nameZh) || t('unknown'),
    verifier: report.verifier ?? t('unknown'),
    year: String(report.year),
    boundary: t(`boundary.${p.route}`),
  }

  const params = (extra: Params): Record<string, string> => {
    const out: Record<string, string> = { ...base }
    for (const [k, v] of Object.entries(extra)) {
      if (k === 'basis' && typeof v === 'string') out[k] = t(`basis.${v}`)
      else if (k === 'year' || k === 'chapter') out[k] = String(v)
      else out[k] = typeof v === 'number' ? nf(v, k === 'tonnes' ? 1 : 2) : v
    }
    return out
  }

  return {
    locale,
    title: (id: CheckId) => t(`checks.${id}.title`),
    reference: (id: CheckId) => t(`checks.${id}.reference`),
    evidence: (c: CopilotCheck) => t(`checks.${c.id}.evidence`, params(c.params)),
    finding: (c: CopilotCheck) => t(`checks.${c.id}.finding`, params(c.params)),
    reasoning: () => report.reasoning.map((r) => t(`reasoning.${r.key}`, params(r.params))),
    eur: (v: number) =>
      new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(v),
    num: nf,
  }
}

export type CopilotText = ReturnType<typeof useCopilotText>

export function actionHref(action: NonNullable<CopilotCheck['action']>, productId: string): string {
  switch (action) {
    case 'requestPrecursor':
      return `/console/tasks?new=1&productId=${productId}`
    case 'openProcess':
      return `/console/products/${productId}/process`
    case 'exportTemplate':
      return '/api/cbam/export'
    case 'uploadEvidence':
      return '/console/master-data?tab=certificates'
  }
}
