import Link from 'next/link'
import { getLocale, getTranslations } from 'next-intl/server'
import { ArrowRight, Check, Circle, FilePlus2, Hourglass, ListChecks, Palette, Truck, UserPlus } from 'lucide-react'
import { ButtonLink, Card, EmptyState, PageHeader, Progress, Stat } from '@/components/ui'
import { pick } from '@/lib/i18n-text'
import { cn } from '@/lib/cn'
import { requireTenant } from '@/server/auth/session'
import { can } from '@/server/auth/rbac'
import { getDashboard } from '@/server/services/dashboard'
import type { PassportState } from '@/server/db/schema'
import { APP_TIME_ZONE } from '@/lib/datetime'

const STATE_BAR: { state: PassportState; cls: string }[] = [
  { state: 'published', cls: 'bg-success' },
  { state: 'approved', cls: 'bg-info' },
  { state: 'in_review', cls: 'bg-warning' },
  { state: 'draft', cls: 'bg-strong' },
  { state: 'suspended', cls: 'bg-warning/50' },
  { state: 'revoked', cls: 'bg-danger' },
]

function greetingKey(): 'morning' | 'afternoon' | 'evening' {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false }).format(new Date()))
  return hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'
}

export default async function ConsoleHome() {
  const ctx = await requireTenant()
  const [t, tc, locale, d] = await Promise.all([
    getTranslations('home'),
    getTranslations('common'),
    getLocale(),
    getDashboard(ctx.tenantId),
  ])
  const firstName = ctx.name.split(/\s+/)[0] ?? ctx.name
  const doneSteps = d.checklist.filter((c) => c.done).length
  const pbs = d.passportsByState
  const fmtTime = (date: Date) =>
    new Intl.DateTimeFormat(locale, {
      timeZone: APP_TIME_ZONE,
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date)
  const actionLabel = (action: string) => {
    const key = `activity.actions.${action.replace(/\./g, '_')}`
    return t.has(key) ? t(key) : action
  }

  const quick = [
    can(ctx, 'passport.create') && { href: '/console/passports/new', icon: FilePlus2, label: t('quick.newPassport') },
    can(ctx, 'supplier.invite') && { href: '/console/suppliers', icon: Truck, label: t('quick.inviteSupplier') },
    can(ctx, 'task.assign') && { href: '/console/tasks', icon: ListChecks, label: t('quick.tasks') },
    can(ctx, 'team.manage') && { href: '/console/team', icon: UserPlus, label: t('quick.inviteTeam') },
    can(ctx, 'brand.manage') && { href: '/console/brand', icon: Palette, label: t('quick.brand') },
  ].filter((x): x is { href: string; icon: typeof FilePlus2; label: string } => !!x)

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow={pick(locale, ctx.tenant.name, ctx.tenant.nameZh)}
        title={t(`greeting.${greetingKey()}`, { name: firstName })}
        description={t('subtitle')}
        actions={
          can(ctx, 'passport.create') ? (
            <ButtonLink href="/console/passports/new">
              <FilePlus2 aria-hidden className="size-4" />
              {t('quick.newPassport')}
            </ButtonLink>
          ) : null
        }
      />

      {/* ── Trial status ─────────────────────────────────────────────── */}
      {d.trial.plan === 'trial' ? (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <Hourglass aria-hidden className="mt-0.5 size-5 text-warning" />
              <div>
                <div className="heading-sm text-fg">
                  {d.trial.daysLeft === null ? t('trial.title') : t('trial.daysLeft', { count: d.trial.daysLeft })}
                </div>
                <p className="text-caption text-muted">{t('trial.body')}</p>
              </div>
            </div>
            {d.trial.limits ? (
              <dl className="grid min-w-[280px] flex-1 grid-cols-3 gap-4 sm:max-w-[460px]">
                {(['products', 'passports', 'suppliers'] as const).map((k) => (
                  <div key={k}>
                    <dt className="text-label text-subtle">{t(`trial.${k}`)}</dt>
                    <dd className="mt-1 text-caption text-fg tabular-nums">
                      {d.trial.usage[k]} / {d.trial.limits?.[k]}
                    </dd>
                    <Progress
                      className="mt-1"
                      value={d.trial.usage[k]}
                      max={d.trial.limits?.[k] ?? 1}
                      tone={d.trial.usage[k] >= (d.trial.limits?.[k] ?? 0) ? 'warning' : 'accent'}
                      label={t(`trial.${k}`)}
                    />
                  </div>
                ))}
              </dl>
            ) : null}
            <ButtonLink href="/console/upgrade" variant="secondary" size="sm">
              {t('trial.unlock')}
            </ButtonLink>
          </div>
        </Card>
      ) : null}

      {/* ── KPIs ─────────────────────────────────────────────────────── */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <Stat
            label={t('kpi.published')}
            value={pbs.published}
            hint={t('kpi.pipeline', { review: pbs.in_review + pbs.approved, draft: pbs.draft })}
          />
        </Card>
        <Card>
          <Stat label={t('kpi.products')} value={d.products} hint={t('kpi.productsHint')} />
        </Card>
        <Card>
          <Stat
            label={t('kpi.suppliers')}
            value={d.suppliers.active}
            hint={t('kpi.suppliersHint', { onboarding: d.suppliers.onboarding + d.suppliers.invited })}
          />
        </Card>
        <Card>
          <Stat
            label={t('kpi.tasks')}
            value={d.tasks.open + d.tasks.submitted}
            hint={t('kpi.tasksHint', { open: d.tasks.open, review: d.tasks.submitted })}
          />
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        {/* ── Next steps ─────────────────────────────────────────────── */}
        <Card
          title={t('checklist.title')}
          description={t('checklist.progress', { done: doneSteps, total: d.checklist.length })}
        >
          <Progress
            value={doneSteps}
            max={d.checklist.length}
            tone={doneSteps === d.checklist.length ? 'success' : 'accent'}
            label={t('checklist.title')}
          />
          <ol className="mt-4 grid gap-1">
            {d.checklist.map((c, i) => (
              <li key={c.key}>
                <Link
                  href={c.href}
                  className="group flex items-center gap-3 rounded-control px-2 py-2.5 transition-colors hover:bg-surface-2"
                >
                  <span
                    className={cn(
                      'grid size-6 shrink-0 place-items-center rounded-full border text-label tabular-nums',
                      c.done ? 'border-success bg-success-soft text-success' : 'border-border text-subtle',
                    )}
                  >
                    {c.done ? <Check aria-hidden className="size-3.5" /> : i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={cn('block text-body', c.done ? 'text-muted' : 'text-fg')}>
                      {t(`checklist.items.${c.key}.title`)}
                    </span>
                    {!c.done ? (
                      <span className="block text-label text-subtle">{t(`checklist.items.${c.key}.hint`)}</span>
                    ) : null}
                  </span>
                  <span className="sr-only">{c.done ? t('checklist.done') : t('checklist.todo')}</span>
                  {!c.done ? <ArrowRight aria-hidden className="size-4 text-subtle group-hover:text-fg" /> : null}
                </Link>
              </li>
            ))}
          </ol>
        </Card>

        <div className="grid content-start gap-6">
          {/* ── Passports by state ─────────────────────────────────── */}
          <Card
            title={t('states.title')}
            actions={
              <Link href="/console/passports" className="text-caption text-accent hover:underline">
                {tc('actions.seeAll')}
              </Link>
            }
          >
            {d.passportsTotal === 0 ? (
              <p className="text-caption text-muted">{t('states.empty')}</p>
            ) : (
              <>
                <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-surface-2" aria-hidden>
                  {STATE_BAR.map(({ state, cls }) =>
                    pbs[state] > 0 ? (
                      <span
                        key={state}
                        className={cn('h-full', cls)}
                        style={{ width: `${(pbs[state] / d.passportsTotal) * 100}%` }}
                      />
                    ) : null,
                  )}
                </div>
                <ul className="mt-4 grid grid-cols-2 gap-2">
                  {STATE_BAR.filter(
                    ({ state }) => pbs[state] > 0 || ['published', 'in_review', 'draft'].includes(state),
                  ).map(({ state, cls }) => (
                    <li key={state}>
                      <Link
                        href={`/console/passports?state=${state}`}
                        className="flex items-center justify-between gap-2 rounded-control px-2 py-1.5 text-caption hover:bg-surface-2"
                      >
                        <span className="flex items-center gap-2 text-muted">
                          <span aria-hidden className={cn('size-2 rounded-full', cls)} />
                          {tc(`status.${state}`)}
                        </span>
                        <span className="text-fg tabular-nums">{pbs[state]}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 border-t border-border pt-3 text-label text-subtle">
                  {t('states.scans', { count: d.scans30d })}
                </p>
              </>
            )}
          </Card>

          {/* ── Quick actions ──────────────────────────────────────── */}
          {quick.length > 0 ? (
            <Card title={t('quick.title')}>
              <ul className="grid gap-1">
                {quick.map((q) => (
                  <li key={q.href}>
                    <Link
                      href={q.href}
                      className="flex items-center gap-3 rounded-control px-2 py-2 text-body text-fg hover:bg-surface-2"
                    >
                      <q.icon aria-hidden className="size-4 text-subtle" />
                      {q.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
        </div>
      </div>

      {/* ── Recent activity ──────────────────────────────────────────── */}
      <Card
        title={t('activity.title')}
        actions={
          can(ctx, 'audit.read') ? (
            <Link href="/console/audit" className="text-caption text-accent hover:underline">
              {tc('actions.seeAll')}
            </Link>
          ) : null
        }
        padded={d.activity.length === 0}
      >
        {d.activity.length === 0 ? (
          <EmptyState icon={Circle} title={t('activity.empty')} />
        ) : (
          <ol className="divide-y divide-border">
            {d.activity.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                <div className="flex min-w-0 items-center gap-2 text-caption">
                  <span className="font-medium text-fg">{a.actorName ?? t('activity.system')}</span>
                  <span className="text-muted">{actionLabel(a.action)}</span>
                  {a.action.startsWith('passport.') && a.entityId ? (
                    <Link href={`/console/passports/${a.entityId}`} className="text-accent hover:underline">
                      {t('activity.open')}
                    </Link>
                  ) : null}
                </div>
                <time className="text-label text-subtle tabular-nums" dateTime={a.createdAt.toISOString()}>
                  {fmtTime(a.createdAt)}
                </time>
              </li>
            ))}
          </ol>
        )}
      </Card>
    </div>
  )
}
