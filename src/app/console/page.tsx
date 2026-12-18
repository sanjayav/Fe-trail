import Link from 'next/link'
import { getLocale, getTranslations } from 'next-intl/server'
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  FilePlus2,
  FileCheck2,
  Hourglass,
  ListChecks,
  Palette,
  QrCode,
  Sparkles,
  Truck,
  UserPlus,
  Activity as ActivityIcon,
} from 'lucide-react'
import { DotBackground } from '@/components/motion/backgrounds'
import { NumberTicker } from '@/components/motion/number-ticker'
import { Avatar, ButtonLink, Card, EmptyState, PageHeader, Progress, RadialProgress, Stat } from '@/components/ui'
import { auditActionLabel } from '@/domain/audit-actions'
import { pick } from '@/lib/i18n-text'
import { cn } from '@/lib/cn'
import { requireTenant } from '@/server/auth/session'
import { can } from '@/server/auth/rbac'
import { getDashboard } from '@/server/services/dashboard'
import type { PassportState } from '@/server/db/schema'
import { APP_TIME_ZONE } from '@/lib/datetime'
import { SupplyMap } from './_dashboard/supply-map'
import { TourButton } from './_dashboard/tour-button'

const STATE_BAR: { state: PassportState; cls: string }[] = [
  { state: 'published', cls: 'bg-success' },
  { state: 'approved', cls: 'bg-info' },
  { state: 'in_review', cls: 'bg-warning' },
  { state: 'draft', cls: 'bg-strong' },
  { state: 'suspended', cls: 'bg-warning/50' },
  { state: 'revoked', cls: 'bg-danger' },
]

function greetingKey(): 'morning' | 'afternoon' | 'evening' {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: APP_TIME_ZONE }).format(new Date()),
  )
  return hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'
}

function relTime(locale: string, date: Date, now: number): string {
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'short' })
  const s = Math.round((date.getTime() - now) / 1000)
  const abs = Math.abs(s)
  if (abs < 60) return rtf.format(s, 'second')
  if (abs < 3600) return rtf.format(Math.round(s / 60), 'minute')
  if (abs < 86_400) return rtf.format(Math.round(s / 3600), 'hour')
  if (abs < 86_400 * 30) return rtf.format(Math.round(s / 86_400), 'day')
  return new Intl.DateTimeFormat(locale, { timeZone: APP_TIME_ZONE, month: 'short', day: 'numeric' }).format(date)
}

export default async function ConsoleHome() {
  const ctx = await requireTenant()
  const [t, tc, ta, locale, d] = await Promise.all([
    getTranslations('home'),
    getTranslations('common'),
    getTranslations('audit'),
    getLocale(),
    getDashboard(ctx.tenantId),
  ])
  const now = Date.now()
  const firstName = ctx.name.split(/\s+/)[0] ?? ctx.name
  const tenantName = pick(locale, ctx.tenant.name, ctx.tenant.nameZh)
  const doneSteps = d.checklist.filter((c) => c.done).length
  const pbs = d.passportsByState
  const today = new Intl.DateTimeFormat(locale, {
    timeZone: APP_TIME_ZONE,
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  }).format(new Date(now))
  const fmtTime = (date: Date) =>
    new Intl.DateTimeFormat(locale, {
      timeZone: APP_TIME_ZONE,
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date)
  // one label source with the audit trail (`audit.actions`)
  const actionLabel = (action: string) => auditActionLabel(ta, action)
  const scanDelta =
    d.scansPrev30d > 0 ? Math.round(((d.scans30d - d.scansPrev30d) / d.scansPrev30d) * 100) : d.scans30d > 0 ? null : 0
  const v = d.verification
  const readiness = v.total > 0 ? Math.round((v.verified / v.total) * 100) : 0

  const quick = [
    can(ctx, 'passport.create') && { href: '/console/passports/new', icon: FilePlus2, label: t('quick.newPassport') },
    can(ctx, 'supplier.invite') && { href: '/console/suppliers', icon: Truck, label: t('quick.inviteSupplier') },
    can(ctx, 'task.assign') && { href: '/console/tasks', icon: ListChecks, label: t('quick.tasks') },
    can(ctx, 'compliance.view') && { href: '/console/cbam/copilot', icon: Sparkles, label: t('quick.copilot') },
    can(ctx, 'team.manage') && { href: '/console/team', icon: UserPlus, label: t('quick.inviteTeam') },
    can(ctx, 'brand.manage') && { href: '/console/brand', icon: Palette, label: t('quick.brand') },
  ].filter((x): x is { href: string; icon: typeof FilePlus2; label: string } => !!x)

  const countryName = (code: string) => {
    try {
      return new Intl.DisplayNames([locale], { type: 'region' }).of(code) ?? code
    } catch {
      return code
    }
  }
  const node = (p: { id: string; name: string; nameZh: string | null; country: string }, tier: string) => ({
    id: p.id,
    name: pick(locale, p.name, p.nameZh),
    sub: `${tier} · ${countryName(p.country)}`,
  })

  return (
    <div className="grid gap-6">
      <PageHeader
        tourId="home-hero"
        display
        eyebrow={`${tenantName} · ${today}`}
        title={t(`greeting.${greetingKey()}`, { name: firstName })}
        description={t('subtitle')}
        className="mb-2"
        actions={
          can(ctx, 'passport.create') ? (
            <>
              <ButtonLink href="/console/passports" variant="secondary">
                <FileCheck2 aria-hidden />
                {tc('actions.seeAll')}
              </ButtonLink>
              <ButtonLink href="/console/passports/new">
                <FilePlus2 aria-hidden />
                {t('quick.newPassport')}
              </ButtonLink>
            </>
          ) : null
        }
      />

      {/* ── Trial strip ──────────────────────────────────────────────── */}
      {d.trial.plan === 'trial' ? (
        <section className="gradient-border relative overflow-hidden rounded-card bg-surface/70 px-5 py-4 shadow-sm [--gb-from:color-mix(in_oklab,var(--accent)_40%,transparent)]">
          <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-accent-soft text-accent ring-1 ring-accent/15 ring-inset">
                <Hourglass aria-hidden className="size-4" />
              </span>
              <div className="min-w-0">
                <p className="heading-sm text-fg">
                  {d.trial.daysLeft === null ? t('trial.title') : t('trial.daysLeft', { count: d.trial.daysLeft })}
                </p>
                <p className="text-caption text-muted">{t('trial.body')}</p>
              </div>
            </div>
            <div className="flex flex-1 flex-wrap items-center justify-end gap-x-8 gap-y-3">
              {d.trial.limits ? (
                <dl className="grid min-w-[280px] flex-1 grid-cols-3 gap-6 sm:max-w-[460px]">
                  {(['products', 'passports', 'suppliers'] as const).map((k) => (
                    <div key={k}>
                      <dt className="flex items-baseline justify-between gap-2 text-label text-subtle">
                        {t(`trial.${k}`)}
                        <span className="text-fg tabular-nums">
                          {d.trial.usage[k]}
                          <span className="text-subtle">/{d.trial.limits?.[k]}</span>
                        </span>
                      </dt>
                      <dd className="mt-1.5">
                        <Progress
                          value={d.trial.usage[k]}
                          max={d.trial.limits?.[k] ?? 1}
                          tone={d.trial.usage[k] >= (d.trial.limits?.[k] ?? 0) ? 'warning' : 'accent'}
                          label={t(`trial.${k}`)}
                        />
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : null}
              <ButtonLink href="/console/upgrade" variant="secondary" size="sm">
                {t('trial.unlock')}
                <ArrowUpRight aria-hidden />
              </ButtonLink>
            </div>
          </div>
        </section>
      ) : null}

      {/* ── KPIs ─────────────────────────────────────────────────────── */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card interactive>
          <Stat
            icon={FileCheck2}
            label={t('kpi.published')}
            value={<NumberTicker value={pbs.published} />}
            sparkline={d.series.passports}
            hint={t('kpi.pipeline', { review: pbs.in_review + pbs.approved, draft: pbs.draft })}
          />
        </Card>
        <Card interactive>
          <Stat
            icon={QrCode}
            label={t('kpi.scans')}
            value={<NumberTicker value={d.scans30d} />}
            delta={scanDelta}
            sparkline={d.series.scans}
            sparklineTone="info"
            hint={t('kpi.scansHint')}
          />
        </Card>
        <Card interactive>
          <Stat
            icon={Truck}
            label={t('kpi.suppliers')}
            value={<NumberTicker value={d.suppliers.active} />}
            sparkline={d.series.suppliers}
            sparklineTone="success"
            hint={t('kpi.suppliersHint', { onboarding: d.suppliers.onboarding + d.suppliers.invited })}
          />
        </Card>
        <Card interactive>
          <Stat
            icon={ListChecks}
            label={t('kpi.tasks')}
            value={<NumberTicker value={d.tasks.open + d.tasks.submitted} />}
            sparkline={d.series.tasks}
            sparklineTone="warning"
            hint={t('kpi.tasksHint', { open: d.tasks.open, review: d.tasks.submitted })}
          />
        </Card>
      </div>

      {/* ── Bento: supply chain + readiness ──────────────────────────── */}
      <div className="grid gap-4 lg:grid-cols-12">
        <section
          data-theme="dark"
          className="grain relative overflow-hidden rounded-card bg-canvas text-fg shadow-lg ring-1 ring-border lg:col-span-8"
        >
          <DotBackground size={16} className="opacity-50" />
          <div className="pointer-events-none absolute -top-24 right-0 h-64 w-[420px] bg-[radial-gradient(closest-side,color-mix(in_oklab,var(--accent)_24%,transparent),transparent)]" />
          <div className="relative flex flex-wrap items-start justify-between gap-3 px-5 pt-5">
            <div>
              <h2 className="heading-sm text-fg">{t('chain.title')}</h2>
              <p className="mt-0.5 text-caption text-muted">{t('chain.description')}</p>
            </div>
            <Link
              href="/console/suppliers"
              className="inline-flex items-center gap-1 text-caption font-medium text-accent hover:underline"
            >
              {t('chain.open')}
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </div>
          <div className="relative px-5 pt-6 pb-6">
            {d.chain.tier1.length === 0 ? (
              <div className="flex flex-col items-start gap-3 py-8">
                <p className="text-muted">{t('chain.empty')}</p>
                {can(ctx, 'supplier.invite') ? (
                  <ButtonLink href="/console/suppliers" size="sm">
                    {t('chain.invite')}
                  </ButtonLink>
                ) : null}
              </div>
            ) : (
              <SupplyMap
                tier2={d.chain.tier2.map((p) => node(p, t('chain.tier2')))}
                tier1={d.chain.tier1.map((p) => node(p, t('chain.tier1')))}
                mill={{
                  id: ctx.tenantId,
                  name: tenantName,
                  sub: [d.chain.mill.city, countryName(d.chain.mill.country)].filter(Boolean).join(' · '),
                }}
                passport={
                  d.chain.passport
                    ? { upi: d.chain.passport.upi, href: `/console/passports/${d.chain.passport.id}` }
                    : null
                }
                labels={{
                  tier2: t('chain.tier2'),
                  tier1: t('chain.tier1'),
                  mill: t('chain.mill'),
                  passport: t('chain.passport'),
                  signed: t('chain.signed'),
                  noPassport: t('chain.noPassport'),
                }}
              />
            )}
          </div>
        </section>

        <Card title={t('readiness.title')} description={t('readiness.description')} className="lg:col-span-4">
          {v.total === 0 ? (
            <p className="text-caption text-muted">{t('readiness.empty')}</p>
          ) : (
            <div className="flex flex-col gap-5">
              <div className="flex items-center gap-5">
                <RadialProgress value={readiness} size={108} thickness={9} tone="success" label={t('readiness.title')}>
                  <span className="flex flex-col items-center">
                    <span className="text-[24px] leading-none font-semibold tracking-[-0.03em] text-fg tabular-nums">
                      {readiness}%
                    </span>
                  </span>
                </RadialProgress>
                <ul className="grid min-w-0 flex-1 gap-2.5 text-caption">
                  {(
                    [
                      ['verified', v.verified, 'bg-success'],
                      ['selfDeclared', v.selfDeclared, 'bg-info'],
                      ['unverified', v.unverified, 'bg-strong'],
                    ] as const
                  ).map(([k, n, cls]) => (
                    <li key={k} className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-2 text-muted">
                        <span aria-hidden className={cn('size-2 shrink-0 rounded-full', cls)} />
                        <span className="truncate">{t(`readiness.${k}`)}</span>
                      </span>
                      <span className="font-medium text-fg tabular-nums">{n}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="flex items-center justify-between border-t border-border pt-3 text-label text-subtle">
                <span>{t('readiness.ofTotal', { total: v.total })}</span>
                <Link href="/console/registry" className="font-medium text-accent hover:underline">
                  {t('readiness.open')}
                </Link>
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* ── Bento: states · checklist · quick actions ────────────────── */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Card
          title={t('states.title')}
          className="lg:col-span-4"
          actions={
            <Link href="/console/passports" className="text-caption font-medium text-accent hover:underline">
              {tc('actions.seeAll')}
            </Link>
          }
        >
          {d.passportsTotal === 0 ? (
            <EmptyState compact icon={FileCheck2} title={t('states.empty')} />
          ) : (
            <>
              <p className="mb-3 flex items-baseline gap-2">
                <span className="kpi text-fg">
                  <NumberTicker value={d.passportsTotal} />
                </span>
                <span className="text-caption text-subtle">{t('states.total', { count: d.passportsTotal })}</span>
              </p>
              <div className="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full" aria-hidden>
                {STATE_BAR.map(({ state, cls }) =>
                  pbs[state] > 0 ? (
                    <span
                      key={state}
                      className={cn(
                        'h-full origin-left rounded-full motion-safe:animate-[fe-grow-x_0.9s_var(--ease-fe)_both]',
                        cls,
                      )}
                      style={{ width: `${(pbs[state] / d.passportsTotal) * 100}%` }}
                    />
                  ) : null,
                )}
              </div>
              <ul className="mt-4 grid gap-0.5">
                {STATE_BAR.filter(
                  ({ state }) => pbs[state] > 0 || ['published', 'in_review', 'draft'].includes(state),
                ).map(({ state, cls }) => (
                  <li key={state}>
                    <Link
                      href={`/console/passports?state=${state}`}
                      className="flex items-center justify-between gap-2 rounded-control px-2 py-1.5 text-caption transition-colors hover:bg-surface-2"
                    >
                      <span className="flex items-center gap-2 text-muted">
                        <span aria-hidden className={cn('size-2 rounded-full', cls)} />
                        {tc(`status.${state}`)}
                      </span>
                      <span className="font-medium text-fg tabular-nums">{pbs[state]}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              <p className="mt-3 flex items-center gap-1.5 border-t border-border pt-3 text-label text-subtle">
                <QrCode className="size-3.5" aria-hidden />
                {t('states.scans', { count: d.scans30d })}
              </p>
            </>
          )}
        </Card>

        <Card
          title={t('checklist.title')}
          description={
            doneSteps === d.checklist.length
              ? t('checklist.allDone')
              : t('checklist.progress', { done: doneSteps, total: d.checklist.length })
          }
          className="lg:col-span-4"
          actions={
            <RadialProgress
              value={doneSteps}
              max={d.checklist.length}
              size={34}
              thickness={4}
              tone={doneSteps === d.checklist.length ? 'success' : 'accent'}
              label={t('checklist.title')}
            >
              <span className="text-[10px] font-semibold text-fg tabular-nums">{doneSteps}</span>
            </RadialProgress>
          }
          padded={false}
          footer={
            <div className="flex items-center justify-end">
              <TourButton tour="welcome" label={t('checklist.tour')} />
            </div>
          }
        >
          <ol className="grid gap-0.5 p-2">
            {d.checklist.map((c) => (
              <li key={c.key}>
                <Link
                  href={c.href}
                  className="group flex items-start gap-3 rounded-control px-3 py-2 transition-colors hover:bg-surface-2"
                >
                  <span
                    className={cn(
                      'mt-0.5 grid size-5 shrink-0 place-items-center rounded-full',
                      c.done
                        ? 'bg-success-soft text-success ring-1 ring-success/25 ring-inset'
                        : 'border border-dashed border-strong text-transparent',
                    )}
                    aria-label={c.done ? t('checklist.done') : t('checklist.todo')}
                  >
                    {c.done ? <Check className="size-3" strokeWidth={3} aria-hidden /> : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span
                      className={cn('block text-[13.5px] leading-5', c.done ? 'text-muted' : 'font-medium text-fg')}
                    >
                      {t(`checklist.items.${c.key}.title`)}
                    </span>
                    {!c.done ? (
                      <span className="mt-0.5 block text-label text-subtle">{t(`checklist.items.${c.key}.hint`)}</span>
                    ) : null}
                  </span>
                  <ArrowRight
                    className="mt-0.5 size-3.5 shrink-0 text-subtle opacity-0 transition-opacity group-hover:opacity-100"
                    aria-hidden
                  />
                </Link>
              </li>
            ))}
          </ol>
        </Card>

        {quick.length > 0 ? (
          <Card title={t('quick.title')} className="lg:col-span-4" padded={false}>
            <ul className="grid grid-cols-2 gap-2 p-3">
              {quick.map((q) => (
                <li key={q.href + q.label}>
                  <Link
                    href={q.href}
                    className="group flex h-full flex-col gap-3 rounded-[10px] border border-border bg-surface-2/40 p-3 transition-[background-color,border-color,box-shadow,transform] duration-200 hover:-translate-y-px hover:border-strong hover:bg-surface hover:shadow-md"
                  >
                    <span className="grid size-8 place-items-center rounded-[9px] bg-surface text-muted ring-1 ring-border transition-colors group-hover:bg-accent-soft group-hover:text-accent group-hover:ring-accent/20">
                      <q.icon aria-hidden className="size-4" />
                    </span>
                    <span className="text-[13px] leading-5 font-medium text-fg">{q.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        ) : null}
      </div>

      {/* ── Activity ─────────────────────────────────────────────────── */}
      <Card
        title={t('activity.title')}
        icon={ActivityIcon}
        actions={
          can(ctx, 'audit.read') ? (
            <Link href="/console/audit" className="text-caption font-medium text-accent hover:underline">
              {tc('actions.seeAll')}
            </Link>
          ) : null
        }
        padded={false}
      >
        {d.activity.length === 0 ? (
          <EmptyState compact icon={ActivityIcon} title={t('activity.empty')} />
        ) : (
          <ol className="relative px-5 py-3">
            <span aria-hidden className="absolute top-6 bottom-6 left-[32px] w-px bg-border" />
            {d.activity.map((a) => {
              const actor = a.actorName ?? t('activity.system')
              return (
                <li key={a.id} className="relative flex items-center gap-3 py-2.5">
                  <Avatar name={actor} size="sm" className="relative ring-4 ring-surface" />
                  <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-1.5 text-[13.5px]">
                    <span className="font-medium text-fg">{actor}</span>
                    <span className="text-muted">{actionLabel(a.action)}</span>
                    {a.action.startsWith('passport.') && a.entityId ? (
                      <Link
                        href={`/console/passports/${a.entityId}`}
                        className="text-caption font-medium text-accent hover:underline"
                      >
                        {t('activity.open')}
                      </Link>
                    ) : null}
                  </div>
                  <time
                    className="shrink-0 text-label text-subtle tabular-nums"
                    dateTime={a.createdAt.toISOString()}
                    title={fmtTime(a.createdAt)}
                  >
                    {relTime(locale, a.createdAt, now)}
                  </time>
                </li>
              )
            })}
          </ol>
        )}
      </Card>
    </div>
  )
}
