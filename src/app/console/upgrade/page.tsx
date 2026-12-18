import { getFormatter, getLocale, getTranslations } from 'next-intl/server'
import { BadgeCheck, Check, Clock, Hourglass, Minus, Sparkles } from 'lucide-react'
import { Badge, Card, PageHeader, Progress, Table, TBody, TD, TH, THead, TR, type Tone } from '@/components/ui'
import { pick } from '@/lib/i18n-text'
import { requireTenant } from '@/server/auth/session'
import { TRIAL_DAYS, TRIAL_LIMITS, findOpenUpgradeLead, getTrialUsage } from '@/server/services/leads'
import { UpgradeCta } from './upgrade-cta'

const DAY = 24 * 60 * 60 * 1000

const ROWS = [
  'products',
  'passports',
  'suppliers',
  'datasets',
  'roles',
  'sso',
  'hosting',
  'residency',
  'api',
  'cbam',
  'verifier',
  'branding',
  'support',
] as const

const LIMIT_ROWS = ['products', 'passports', 'suppliers'] as const
type LimitRow = (typeof LIMIT_ROWS)[number]
const isLimitRow = (r: (typeof ROWS)[number]): r is LimitRow => (LIMIT_ROWS as readonly string[]).includes(r)

function meterTone(used: number, limit: number): Tone {
  if (used >= limit) return 'danger'
  if (used / limit >= 0.8) return 'warning'
  return 'accent'
}

export default async function UpgradePage() {
  const ctx = await requireTenant()
  const [t, format, locale, usage, openLead] = await Promise.all([
    getTranslations('trial.upgrade'),
    getFormatter(),
    getLocale(),
    getTrialUsage(ctx.tenantId),
    findOpenUpgradeLead(ctx.tenantId),
  ])
  const company = pick(locale, ctx.tenant.name, ctx.tenant.nameZh)
  const isFull = ctx.tenant.plan === 'full'
  const limits = ctx.tenant.limits ?? TRIAL_LIMITS
  const endsAt = ctx.tenant.trialEndsAt
  const now = Date.now()
  const daysLeft = endsAt ? Math.ceil((endsAt.getTime() - now) / DAY) : null
  const elapsedDays = daysLeft == null ? 0 : Math.min(TRIAL_DAYS, Math.max(0, TRIAL_DAYS - daysLeft))

  const meters = (['products', 'passports', 'suppliers'] as const).map((k) => ({
    key: k,
    used: usage[k],
    limit: limits[k],
  }))

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={t('eyebrow')}
        title={t('title')}
        description={t('description')}
        meta={
          isFull ? (
            <Badge tone="success" icon={BadgeCheck}>
              {t('compare.full')}
            </Badge>
          ) : (
            <Badge tone="warning" icon={Hourglass}>
              {t('trialTitle')}
            </Badge>
          )
        }
        className="mb-2"
      />

      {isFull ? (
        <Card>
          <div className="flex items-start gap-4">
            <span className="grid size-10 shrink-0 place-items-center rounded-full border border-success/25 bg-success-soft text-success">
              <BadgeCheck className="size-5" aria-hidden />
            </span>
            <div>
              <h2 className="heading-md text-fg">{t('fullTitle')}</h2>
              <p className="mt-1 text-muted">{t('fullBody')}</p>
            </div>
          </div>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <Card title={t('trialTitle')}>
            <div className="flex flex-col gap-4">
              <div className="flex items-baseline gap-2">
                <Clock className="size-4 self-center text-subtle" aria-hidden />
                <p className="kpi text-fg">
                  {daysLeft == null ? '—' : daysLeft <= 0 ? t('expired') : t('daysLeft', { count: daysLeft })}
                </p>
              </div>
              <Progress
                value={elapsedDays}
                max={TRIAL_DAYS}
                tone={daysLeft != null && daysLeft <= 14 ? 'warning' : 'accent'}
                label={t('elapsed')}
              />
              <p className="text-caption text-muted">
                {endsAt ? t('endsOn', { date: format.dateTime(endsAt, { dateStyle: 'long' }) }) : t('noEnd')}
              </p>
            </div>
          </Card>

          <Card title={t('usageTitle')}>
            <ul className="grid gap-5 sm:grid-cols-3">
              {meters.map((m) => {
                const tone = meterTone(m.used, m.limit)
                return (
                  <li key={m.key} className="flex flex-col gap-2">
                    <p className="text-label font-medium text-subtle">{t(`usage.${m.key}`)}</p>
                    <p className="text-[22px] leading-7 text-fg tabular-nums">
                      {t('of', { used: m.used, limit: m.limit })}
                    </p>
                    <Progress value={m.used} max={m.limit} tone={tone} label={t(`usage.${m.key}`)} />
                    {tone !== 'accent' ? (
                      <p className={tone === 'danger' ? 'text-label text-danger' : 'text-label text-warning'}>
                        {tone === 'danger' ? t('atLimit') : t('nearLimit')}
                      </p>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          </Card>
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section className="overflow-hidden card-surface">
          <header className="border-b border-border px-5 py-3.5">
            <h2 className="heading-sm text-fg">{t('compare.title')}</h2>
          </header>
          <Table>
            <THead>
              <TR className="hover:bg-transparent">
                <TH className="w-[30%]">{t('compare.feature')}</TH>
                <TH>{t('compare.trial')}</TH>
                <TH>
                  <span className="inline-flex items-center gap-1.5 text-fg">
                    <Sparkles className="size-3.5 text-accent" aria-hidden />
                    {t('compare.full')}
                  </span>
                </TH>
              </TR>
            </THead>
            <TBody>
              {ROWS.map((r) => {
                const trialText = isLimitRow(r)
                  ? t(`compare.rows.${r}.trial`, { limit: limits[r] })
                  : t(`compare.rows.${r}.trial`)
                return (
                  <TR key={r}>
                    <TD className="font-medium">{t(`compare.rows.${r}.label`)}</TD>
                    <TD className="text-muted">
                      {trialText ? (
                        trialText
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-subtle">
                          <Minus className="size-3.5" aria-hidden />
                          {t('compare.notIncluded')}
                        </span>
                      )}
                    </TD>
                    <TD>
                      <span className="inline-flex items-start gap-1.5">
                        <Check className="mt-1 size-3.5 shrink-0 text-success" aria-label={t('compare.included')} />
                        {t(`compare.rows.${r}.full`)}
                      </span>
                    </TD>
                  </TR>
                )
              })}
            </TBody>
          </Table>
        </section>

        {!isFull ? (
          <div className="lg:sticky lg:top-6">
            <Card title={openLead ? t('cta.alreadyTitle') : t('cta.title')}>
              {openLead ? (
                <div className="flex items-start gap-3">
                  <Hourglass className="mt-0.5 size-4 shrink-0 text-info" aria-hidden />
                  <p className="text-muted">
                    {t('cta.already', { date: format.dateTime(openLead.createdAt, { dateStyle: 'medium' }) })}
                  </p>
                </div>
              ) : (
                <UpgradeCta name={ctx.name} email={ctx.email} company={company} />
              )}
            </Card>
          </div>
        ) : null}
      </div>
    </div>
  )
}
