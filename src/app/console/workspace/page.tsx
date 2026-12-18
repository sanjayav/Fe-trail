import type { ReactNode } from 'react'
import { redirect } from 'next/navigation'
import { getFormatter, getLocale, getTranslations } from 'next-intl/server'
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Building2,
  CalendarClock,
  Eye,
  FlaskConical,
  Sparkles,
  UserRound,
} from 'lucide-react'
import { Avatar, Badge, ButtonLink, Card, Mono, PageHeader, Progress } from '@/components/ui'
import { ROLE_BY_KEY } from '@/domain/roles'
import { pick } from '@/lib/i18n-text'
import { listPersonas } from '@/server/auth/perspective'
import { can } from '@/server/auth/rbac'
import { isWorkspaceExpired, requireTenant } from '@/server/auth/session'
import { SANDBOX_DAYS, workspaceOverview } from '@/server/services/sandbox'
import { DangerButton, SampleDataControls, ViewAsButton } from './_components/controls'

const DAY = 24 * 60 * 60 * 1000

type SearchParams = Promise<Record<string, string | string[] | undefined>>

export default async function WorkspacePage({ searchParams }: { searchParams: SearchParams }) {
  const ctx = await requireTenant()
  if (ctx.tenant.kind !== 'sandbox' && ctx.tenant.kind !== 'pilot') redirect('/console')
  const sp = await searchParams
  const [t, format, locale, data, personas] = await Promise.all([
    getTranslations('workspace'),
    getFormatter(),
    getLocale(),
    workspaceOverview(ctx),
    listPersonas(ctx),
  ])
  const isSandbox = ctx.tenant.kind === 'sandbox'
  const expired = isWorkspaceExpired(ctx.tenant)
  const canManage = can(ctx, 'org.manage', { type: 'org' }) && !ctx.actingAs
  const loaded = Boolean(ctx.tenant.sampleDataLoadedAt)
  const now = Date.now()
  const expiresAt = ctx.tenant.expiresAt
  const daysLeft = expiresAt ? Math.max(0, Math.ceil((expiresAt.getTime() - now) / DAY)) : null
  const ownerType = data.tenant?.sandboxOwnerType ?? null
  const industry = data.tenant?.industryRole ?? null
  const dash = <span className="text-subtle">—</span>
  const fmtDate = (d: Date) => format.dateTime(d, { dateStyle: 'long' })

  const facts: { label: string; value: ReactNode }[] = [
    {
      label: t('overview.type'),
      value: (
        <Badge tone={isSandbox ? 'accent' : 'info'} icon={isSandbox ? FlaskConical : BadgeCheck}>
          {t(`kind.${ctx.tenant.kind}`)}
        </Badge>
      ),
    },
    {
      label: t('overview.ownerType'),
      value: ownerType ? (
        <span className="inline-flex items-center gap-1.5">
          {ownerType === 'individual' ? (
            <UserRound className="size-3.5 text-subtle" aria-hidden />
          ) : (
            <Building2 className="size-3.5 text-subtle" aria-hidden />
          )}
          {t(`ownerType.${ownerType}`)}
        </span>
      ) : (
        dash
      ),
    },
    { label: t('overview.industry'), value: industry ? t(`industry.${industry}`) : dash },
    {
      label: t('overview.owner'),
      value: data.owners.length ? data.owners.map((o) => o.name).join(t('listSeparator')) : dash,
    },
    {
      label: t('overview.created'),
      value: data.tenant ? <span className="tabular-nums">{fmtDate(data.tenant.createdAt)}</span> : dash,
    },
    { label: t('overview.id'), value: <Mono>{ctx.tenant.slug}</Mono> },
  ]

  const sampleSummary = [
    { key: 'products', n: data.sampleCounts.products ?? 0 },
    { key: 'parties', n: data.sampleCounts.parties ?? 0 },
    { key: 'passports', n: data.sampleCounts.passports ?? 0 },
    { key: 'dataPoints', n: data.sampleCounts.data_points ?? 0 },
  ] as const

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={t('eyebrow')}
        title={t('title')}
        description={t('description')}
        actions={
          <ButtonLink href="/console/upgrade" variant={expired ? 'primary' : 'secondary'}>
            <Sparkles aria-hidden />
            {t('upgrade.cta')}
          </ButtonLink>
        }
      />

      {expired ? (
        <section
          role="alert"
          className="flex flex-col gap-4 rounded-card border border-warning/30 bg-warning-soft/60 p-5 sm:flex-row sm:items-center"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-control border border-warning/30 bg-surface text-warning">
            <AlertTriangle className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="heading-sm text-fg">{t('expired.title')}</h2>
            <p className="mt-0.5 text-caption text-muted">{t('expired.body')}</p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <ButtonLink href="/console/upgrade">
              {t('expired.upgrade')}
              <ArrowRight aria-hidden />
            </ButtonLink>
            {canManage && isSandbox ? <DangerButton kind="delete" slug={ctx.tenant.slug} /> : null}
          </div>
        </section>
      ) : null}

      {sp.sample === 'failed' ? (
        <p
          role="status"
          className="rounded-control border border-warning/25 bg-warning-soft px-3 py-2.5 text-[13px] text-warning"
        >
          {t('sample.failedNotice')}
        </p>
      ) : null}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card title={t('overview.title')} description={pick(locale, ctx.tenant.name, ctx.tenant.nameZh)}>
            <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
              {facts.map((f) => (
                <div key={f.label} className="flex min-w-0 flex-col gap-1">
                  <dt className="text-label text-subtle">{f.label}</dt>
                  <dd className="min-w-0 text-sm text-fg">{f.value}</dd>
                </div>
              ))}
            </dl>
            {isSandbox && expiresAt ? (
              <div className="mt-5 flex flex-col gap-2 border-t border-border pt-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2 text-[13px]">
                  <span className="inline-flex items-center gap-1.5 font-medium text-fg">
                    <CalendarClock className="size-3.5 text-subtle" aria-hidden />
                    {expired ? t('overview.expiredOn') : t('overview.daysLeft', { days: daysLeft ?? 0 })}
                  </span>
                  <span className="text-caption text-muted tabular-nums">
                    {t('overview.expiresAt', { date: fmtDate(expiresAt) })}
                  </span>
                </div>
                <Progress
                  value={Math.max(0, SANDBOX_DAYS - (daysLeft ?? 0))}
                  max={SANDBOX_DAYS}
                  tone={expired ? 'danger' : (daysLeft ?? 0) <= 5 ? 'warning' : 'accent'}
                />
              </div>
            ) : null}
          </Card>

          <section id="sample-data" className="scroll-mt-24">
            <Card
              title={t('sample.title')}
              description={t('sample.description')}
              actions={canManage && !expired ? <SampleDataControls loaded={loaded} /> : null}
            >
              <div className="flex flex-col gap-4">
                <p className="flex flex-wrap items-center gap-2 text-[13px]">
                  {loaded ? (
                    <Badge tone="success" dot>
                      {t('sample.statusLoaded')}
                    </Badge>
                  ) : (
                    <Badge dot>{t('sample.statusEmpty')}</Badge>
                  )}
                  {loaded && ctx.tenant.sampleDataLoadedAt ? (
                    <span className="text-caption text-muted tabular-nums">
                      {t('sample.loadedAt', { date: fmtDate(ctx.tenant.sampleDataLoadedAt) })}
                    </span>
                  ) : null}
                </p>
                {loaded ? (
                  <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {sampleSummary.map((s) => (
                      <div key={s.key} className="rounded-control border border-border bg-surface-2/50 px-3 py-2.5">
                        <dt className="text-label text-subtle">{t(`sample.counts.${s.key}`)}</dt>
                        <dd className="mt-0.5 text-lg font-semibold text-fg tabular-nums">{format.number(s.n)}</dd>
                      </div>
                    ))}
                  </dl>
                ) : (
                  <p className="text-caption text-muted">{t('sample.emptyHint')}</p>
                )}
                <p className="text-label text-subtle">{t('sample.fictional')}</p>
              </div>
            </Card>
          </section>

          <Card title={t('personas.title')} description={t('personas.description')} padded={personas.length === 0}>
            {personas.length ? (
              <ul className="divide-y divide-border">
                {personas.map((p) => {
                  const role = ROLE_BY_KEY[p.roleKey]
                  return (
                    <li key={p.userId} className="flex items-center gap-3 px-5 py-3">
                      <Avatar name={p.name} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-fg">{p.name}</p>
                        <p className="truncate text-caption text-muted">
                          {role ? pick(locale, role.label, role.labelZh) : p.roleKey}
                          {p.partyName ? ` · ${p.partyName}` : ''}
                        </p>
                      </div>
                      <Badge>{t(`personas.side.${p.membershipKind}`)}</Badge>
                      <ViewAsButton userId={p.userId} />
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className="flex items-start gap-2 text-caption text-muted">
                <Eye className="mt-0.5 size-3.5 shrink-0 text-subtle" aria-hidden />
                {loaded ? t('personas.notAllowed') : t('personas.empty')}
              </p>
            )}
          </Card>

          {isSandbox && canManage ? (
            <Card title={t('danger.title')} description={t('danger.description')}>
              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-fg">{t('danger.reset')}</p>
                    <p className="text-caption text-muted">{t('danger.resetHint')}</p>
                  </div>
                  <DangerButton kind="reset" slug={ctx.tenant.slug} disabled={expired} />
                </div>
                <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-fg">{t('danger.delete')}</p>
                    <p className="text-caption text-muted">{t('danger.deleteHint')}</p>
                  </div>
                  <DangerButton kind="delete" slug={ctx.tenant.slug} />
                </div>
              </div>
            </Card>
          ) : null}
        </div>

        <aside className="flex flex-col gap-6 lg:sticky lg:top-6">
          <Card title={t('upgrade.title')}>
            <div className="flex flex-col gap-4">
              <p className="text-caption text-muted">{t('upgrade.body')}</p>
              <ul className="flex flex-col gap-2 text-[13px] text-fg">
                {(['data', 'team', 'support'] as const).map((k) => (
                  <li key={k} className="flex items-start gap-2">
                    <BadgeCheck className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden />
                    {t(`upgrade.points.${k}`)}
                  </li>
                ))}
              </ul>
              <ButtonLink href="/console/upgrade" className="w-full">
                {t('upgrade.cta')}
                <ArrowRight aria-hidden />
              </ButtonLink>
            </div>
          </Card>
          <Card title={t('inside.title')}>
            <ul className="flex flex-col gap-2 text-caption text-muted">
              {(['producer', 'suppliers', 'products', 'passports', 'tasks'] as const).map((k) => (
                <li key={k} className="flex items-start gap-2">
                  <span className="mt-1.5 size-1 shrink-0 rounded-full bg-strong" aria-hidden />
                  {t(`inside.${k}`)}
                </li>
              ))}
            </ul>
          </Card>
        </aside>
      </div>
    </div>
  )
}
