import Link from 'next/link'
import { getFormatter, getLocale, getTranslations } from 'next-intl/server'
import { AlertTriangle, ArrowRight, Inbox } from 'lucide-react'
import { ButtonLink, Card, EmptyState, PageHeader, Progress, Stat, StatusBadge } from '@/components/ui'
import { requirePlatform } from '@/server/auth/session'
import { LEAD_STATUSES, getOverview } from '@/server/services/admin'
import { ActivityFeed, LeadSparkline, PartnerBanner } from './_components/admin-ui'

export default async function AdminOverviewPage() {
  const user = await requirePlatform()
  const [t, format, locale, data] = await Promise.all([
    getTranslations('admin.overview'),
    getFormatter(),
    getLocale(),
    getOverview(user),
  ])
  const now = Date.now()
  const peak = Math.max(0, ...data.series.map((s) => s.n))
  const sparkTotal = data.series.reduce((a, s) => a + s.n, 0)
  const statusMax = Math.max(1, ...Object.values(data.statusCounts))
  const n = (v: number) => format.number(v)

  return (
    <div className="flex flex-col gap-6">
      <PartnerBanner scope={data.scope} />
      <PageHeader
        eyebrow={t('eyebrow')}
        title={t('title')}
        description={t('description')}
        className="mb-2"
        actions={
          <>
            <ButtonLink href="/admin/tenants" variant="secondary">
              {t('viewTenants')}
            </ButtonLink>
            <ButtonLink href="/admin/leads">
              {t('viewLeads')}
              <ArrowRight aria-hidden />
            </ButtonLink>
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Hero metric: leads in the last 30 days */}
        <Card className="lg:col-span-2">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end">
            <div className="flex shrink-0 flex-col gap-1.5 sm:w-52">
              <p className="text-label font-medium text-subtle">{t('leads30')}</p>
              <p className="display-lg text-fg tabular-nums">{n(data.leads.d30)}</p>
              <ul className="mt-1 flex flex-col gap-0.5 text-caption text-muted">
                <li>{t('leads7', { count: data.leads.d7 })}</li>
                <li>{t('leadsTotal', { count: data.leads.total })}</li>
                <li>{t('fullPlatformLeads', { count: data.leads.fullPlatform })}</li>
              </ul>
            </div>
            <div className="min-w-0 flex-1">
              <LeadSparkline
                series={data.series}
                label={t('sparkLabel', { total: sparkTotal, peak })}
                startLabel={t('sparkStart')}
                endLabel={t('sparkEnd')}
              />
            </div>
          </div>
        </Card>

        <Card
          title={t('pipeline')}
          actions={
            <Link href="/admin/leads" className="text-caption text-muted hover:text-fg">
              {t('viewAll')}
            </Link>
          }
        >
          {data.leads.total === 0 ? (
            <p className="text-caption text-muted">{t('pipelineEmpty')}</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {LEAD_STATUSES.map((s) => (
                <li key={s} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5">
                  <Link href={`/admin/leads?view=table&status=${s}`} className="min-w-0 rounded-full">
                    <StatusBadge status={s} />
                  </Link>
                  <span className="text-sm text-fg tabular-nums">{n(data.statusCounts[s])}</span>
                  <Progress
                    value={data.statusCounts[s]}
                    max={statusMax}
                    tone="neutral"
                    className="col-span-2 h-1"
                    label={s}
                  />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={t('tenants')}>
          <div className="grid grid-cols-3 gap-4">
            <Stat label={t('trialTenants')} value={n(data.tenants.trial)} />
            <Stat label={t('fullTenants')} value={n(data.tenants.full)} />
            <Stat
              label={t('expiring')}
              value={
                <span className={data.tenants.expiring > 0 ? 'inline-flex items-center gap-2 text-warning' : undefined}>
                  {data.tenants.expiring > 0 ? <AlertTriangle className="size-5" aria-hidden /> : null}
                  {n(data.tenants.expiring)}
                </span>
              }
              hint={data.tenants.expired > 0 ? `${t('expired')}: ${n(data.tenants.expired)}` : undefined}
            />
          </div>
        </Card>
        <Card title={t('usage')}>
          <div className="grid grid-cols-3 gap-4">
            <Stat
              label={t('published')}
              value={n(data.passports.published)}
              hint={t('publishedHint', { total: data.passports.total })}
            />
            <Stat label={t('scans')} value={n(data.scans30d)} />
            <Stat label={t('activeUsers')} value={n(data.activeUsers7d)} />
          </div>
        </Card>
      </div>

      <Card
        title={t('activity')}
        actions={
          <Link href="/admin/activity" className="text-caption text-muted hover:text-fg">
            {t('viewAll')}
          </Link>
        }
      >
        {data.activity.length ? (
          <ActivityFeed items={data.activity} now={now} locale={locale} />
        ) : (
          <EmptyState icon={Inbox} title={t('activityEmpty')} className="border-0 py-8" />
        )}
      </Card>
    </div>
  )
}
