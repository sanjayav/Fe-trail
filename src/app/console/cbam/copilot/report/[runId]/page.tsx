import '@/components/copilot/copilot.css'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { ArrowLeft, Sparkles } from 'lucide-react'
import { z } from 'zod'
import { Badge, Mono } from '@/components/ui'
import { ExposureCard, ReportFindings } from '@/components/copilot/report-view'
import { PrintButton } from '@/components/copilot/print-button'
import { ScoreRing } from '@/components/copilot/score-ring'
import { requireTenant } from '@/server/auth/session'
import { can } from '@/server/auth/rbac'
import { getCopilotRun } from '@/server/services/copilot'
import { pick } from '@/lib/i18n-text'
import { APP_TIME_ZONE } from '@/lib/datetime'

export default async function CopilotReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ runId: string }>
  searchParams: Promise<{ print?: string }>
}) {
  const ctx = await requireTenant()
  if (!can(ctx, 'compliance.view')) redirect('/console')
  const [{ runId }, sp, t, tc, locale] = await Promise.all([
    params,
    searchParams,
    getTranslations('copilot'),
    getTranslations('common'),
    getLocale(),
  ])
  if (!z.uuid().safeParse(runId).success) notFound()
  const run = await getCopilotRun(ctx.tenantId, runId)
  if (!run || !can(ctx, 'compliance.view', { type: 'product', id: run.productId })) notFound()
  const { report } = run
  const p = report.product
  const band = report.score >= 85 ? 'high' : report.score >= 60 ? 'mid' : 'low'
  const date = new Intl.DateTimeFormat(locale, {
    timeZone: APP_TIME_ZONE,
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(run.createdAt)

  const meta: [string, string][] = [
    [t('report.grade'), [p.gradeEn, p.gradeGb].filter(Boolean).join(' / ')],
    [t('report.cn'), p.cnCode ?? '—'],
    [t('report.route'), tc(`routes.${p.route}`)],
    [t('report.installation'), p.installationId],
  ]

  return (
    <div className="mx-auto grid max-w-[960px] gap-6">
      <div className="cp-no-print flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/console/cbam/copilot"
          className="inline-flex items-center gap-1.5 text-caption text-muted transition-colors hover:text-fg"
        >
          <ArrowLeft aria-hidden className="size-3.5" />
          {t('report.back')}
        </Link>
        <PrintButton label={t('report.print')} auto={sp.print === '1'} />
      </div>

      <article id="copilot-report" className="grid gap-6">
        <header className="grid gap-5 rounded-card border border-border bg-surface p-6 shadow-xs sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="eyebrow">{t('report.eyebrow')}</p>
                <Badge tone="accent" icon={Sparkles}>
                  {t('beta')}
                </Badge>
              </div>
              <h1 className="mt-2 page-title text-fg">{pick(locale, p.name, p.nameZh)}</h1>
              <dl className="mt-4 grid grid-cols-2 gap-x-8 gap-y-2 text-caption sm:grid-cols-4">
                {meta.map(([k, v]) => (
                  <div key={k} className="min-w-0">
                    <dt className="text-label text-subtle">{k}</dt>
                    <dd className="truncate font-mono text-[12.5px] text-fg">{v}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="flex items-center gap-4">
              <ScoreRing value={report.score} size={112} label={t('results.readiness')} />
              <div>
                <p className="text-label text-subtle">{t('results.readiness')}</p>
                <p className="mt-0.5 heading-sm text-fg">{t(`results.scoreBand.${band}`)}</p>
                <p className="mt-1 text-label text-muted">{t('results.summary', report.counts)}</p>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4 text-label text-subtle">
            <span>{t('results.generatedAt', { date })}</span>
            <span className="inline-flex items-center gap-1.5">
              {t('results.runId')} <Mono>{run.id.slice(0, 8)}</Mono> · <span className="font-mono">{report.model}</span>
            </span>
          </div>
        </header>

        <div className="grid gap-6 lg:grid-cols-12 print:grid-cols-1">
          <section className="lg:col-span-8" aria-label={t('results.title')}>
            <h2 className="mb-3 heading-md text-fg">{t('results.title')}</h2>
            <ReportFindings report={report} print />
          </section>
          <aside className="lg:col-span-4">
            <ExposureCard report={report} />
          </aside>
        </div>

        <footer className="rounded-card border border-border bg-surface-2 px-5 py-4 text-label leading-5 text-muted">
          {t('report.footer')}
        </footer>
      </article>
    </div>
  )
}
