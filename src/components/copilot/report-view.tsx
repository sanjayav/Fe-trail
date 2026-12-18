/**
 * The findings + exposure view of a CBAM Copilot report. Shared by the live
 * results stage and the print-friendly report route (works as a Server or
 * Client Component: no state, no effects).
 */
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { ArrowUpRight, Download, FlaskConical, ListChecks, Workflow, FileUp } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Badge, buttonClasses } from '@/components/ui'
import { cn } from '@/lib/cn'
import { bySeverity, type CopilotAction, type CopilotReport } from '@/domain/copilot-script'
import { STATUS_SOFT, StatusIcon } from './status-icon'
import { actionHref, useCopilotText } from './use-copilot-text'

const ACTION_ICON: Record<CopilotAction, LucideIcon> = {
  requestPrecursor: ListChecks,
  openProcess: Workflow,
  exportTemplate: Download,
  uploadEvidence: FileUp,
}

export function ReportFindings({ report, print = false }: { report: CopilotReport; print?: boolean }) {
  const t = useTranslations('copilot')
  const tx = useCopilotText(report)
  const sorted = bySeverity(report.checks)
  const open = sorted.filter((c) => c.status !== 'pass')
  const passed = sorted.filter((c) => c.status === 'pass')

  return (
    <div className="grid gap-3">
      {open.map((c) => {
        const Icon = c.action ? ACTION_ICON[c.action] : null
        const href = c.action ? actionHref(c.action, report.product.id) : null
        return (
          <article
            key={c.id}
            className="cp-print-break grid gap-3 rounded-card border border-border bg-surface p-4 shadow-xs sm:p-5"
          >
            <header className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-2.5">
                <StatusIcon status={c.status} className="mt-0.5" />
                <h3 className="heading-sm text-fg">{tx.title(c.id)}</h3>
              </div>
              <span
                className={cn(
                  'inline-flex h-[22px] items-center rounded-full border px-2 text-label font-medium',
                  STATUS_SOFT[c.status],
                )}
              >
                {t(`scan.status.${c.status}`)}
              </span>
            </header>
            <p className="text-body text-muted">{tx.finding(c)}</p>
            <p className="rounded-control bg-sunken px-3 py-2 font-mono text-[12px] leading-5 text-muted">
              {tx.evidence(c)}
            </p>
            <footer className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-label text-subtle">
                {t('results.reference')} · <span className="text-muted">{tx.reference(c.id)}</span>
              </p>
              {Icon && href && !print ? (
                c.action === 'exportTemplate' ? (
                  <a href={href} download className={buttonClasses({ variant: 'secondary', size: 'sm' })}>
                    <Icon aria-hidden />
                    {t(`actions.${c.action}`)}
                  </a>
                ) : (
                  <Link href={href} className={buttonClasses({ variant: 'secondary', size: 'sm' })}>
                    <Icon aria-hidden />
                    {t(`actions.${c.action}`)}
                    <ArrowUpRight aria-hidden className="!size-3.5 text-subtle" />
                  </Link>
                )
              ) : null}
              {c.action && print ? (
                <p className="text-label text-muted">
                  {t('results.recommended')} · {t(`actions.${c.action}`)}
                </p>
              ) : null}
            </footer>
          </article>
        )
      })}

      <section className="cp-print-break rounded-card border border-border bg-surface shadow-xs">
        <ul className="divide-y divide-border">
          {passed.map((c) => (
            <li key={c.id} className="grid gap-1 px-4 py-3 sm:px-5">
              <div className="flex items-center gap-2.5">
                <StatusIcon status="pass" />
                <span className="text-body font-medium text-fg">{tx.title(c.id)}</span>
              </div>
              <p className="pl-[26px] font-mono text-[12px] leading-5 text-subtle">{tx.evidence(c)}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

export function ExposureCard({ report }: { report: CopilotReport }) {
  const t = useTranslations('copilot')
  const tx = useCopilotText(report)
  const e = report.exposure
  return (
    <section className="cp-print-break grid gap-4 rounded-card border border-border bg-surface p-5 shadow-xs">
      <header className="flex items-center justify-between gap-2">
        <h3 className="heading-sm text-fg">{t('exposure.title')}</h3>
        <Badge tone="warning" icon={FlaskConical}>
          {t('exposure.label')}
        </Badge>
      </header>
      <div>
        <p className="text-label text-subtle">{t('exposure.net')}</p>
        <p className="mt-1 kpi text-fg">{tx.eur(e.netEur)}</p>
        <p className="mt-1 text-label text-subtle">{t('exposure.perYear')}</p>
      </div>
      <dl className="grid gap-2.5 border-t border-border pt-4 text-caption">
        <Row
          label={t('exposure.tonnes')}
          hint={e.tonnesSource === 'passports' ? t('exposure.tonnesPassports') : t('exposure.tonnesAssumed')}
          value={`${tx.num(e.tonnes, 1)} t`}
        />
        <Row
          label={t('exposure.embedded')}
          hint={t('exposure.embeddedHint', { direct: tx.num(e.seeDirect), precursor: tx.num(e.seePrecursor) })}
          value={`${tx.num(e.totalEmbeddedT, 0)} t CO₂e`}
        />
        <Row label={t('exposure.gross', { price: e.certPriceEur })} value={tx.eur(e.grossEur)} />
        <Row label={t('exposure.deduction', { price: e.etsPriceEur })} value={`− ${tx.eur(e.deductionEur)}`} />
      </dl>
      <p className="text-label leading-5 text-subtle">
        {t('exposure.assumptions', { cert: e.certPriceEur, ets: e.etsPriceEur })}
      </p>
    </section>
  )
}

function Row({ label, hint, value }: { label: string; hint?: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="min-w-0">
        <span className="text-muted">{label}</span>
        {hint ? <span className="block text-label text-subtle">{hint}</span> : null}
      </dt>
      <dd className="shrink-0 font-medium text-fg tabular-nums">{value}</dd>
    </div>
  )
}
