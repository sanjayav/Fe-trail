import Link from 'next/link'
import { getFormatter, getLocale, getTranslations } from 'next-intl/server'
import {
  ArrowRight,
  CalendarClock,
  CircleCheck,
  ClipboardCheck,
  Clock,
  Crown,
  Globe2,
  Inbox,
  Network,
  ScanSearch,
  ShieldAlert,
  TriangleAlert,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { Avatar, Badge, Card, EmptyState } from '@/components/ui'
import { cn } from '@/lib/cn'
import { pick } from '@/lib/i18n-text'
import { ROLE_BY_KEY } from '@/domain/roles'
import {
  computeAccessKpis,
  computeRiskSignals,
  expiresInDays,
  type AccessRequestRow,
  type RiskSignal,
} from '@/server/services/access'
import type { Member } from '@/server/services/team'
import type { ScopeLabeler } from '@/app/console/team/_components/team-data'
import { ExtendGrantButton } from '@/app/console/team/_components/extend-grant-button'
import { ProgressRing } from './progress-ring'
import { BackupPublisherButton, RiskFixButton } from './risk-actions'

export async function OverviewTab({
  members,
  label,
  pendingRequests,
  openReviews,
  governs,
}: {
  members: Member[]
  label: ScopeLabeler
  pendingRequests: AccessRequestRow[]
  openReviews: number
  governs: boolean
}) {
  const [t, tt, format, locale] = await Promise.all([
    getTranslations('access'),
    getTranslations('team'),
    getFormatter(),
    getLocale(),
  ])
  const now = new Date()
  const kpis = computeAccessKpis(members, { pendingRequests: pendingRequests.length, openReviews }, now)
  const signals = computeRiskSignals(members, now)
  const passed = signals.filter((s) => !s.flagged).length
  const roleName = (k: keyof typeof ROLE_BY_KEY) => pick(locale, ROLE_BY_KEY[k].label, ROLE_BY_KEY[k].labelZh)

  const expiring = members
    .filter((m) => m.status === 'active')
    .flatMap((m) => m.assignments.map((a) => ({ m, a, days: expiresInDays(a, now) })))
    .filter((x): x is typeof x & { days: number } => x.days !== null)
    .sort((x, y) => x.days - y.days)

  const tiles: { key: keyof typeof kpis; icon: LucideIcon; href?: string; warn?: boolean }[] = [
    { key: 'members', icon: Users, href: '/console/team' },
    { key: 'external', icon: Globe2, href: '/console/team?tab=external' },
    { key: 'privileged', icon: Crown },
    { key: 'expiringSoon', icon: CalendarClock, warn: kpis.expiringSoon > 0 },
    { key: 'pendingRequests', icon: Inbox, href: '/console/access?tab=requests', warn: kpis.pendingRequests > 0 },
    { key: 'openReviews', icon: ClipboardCheck, href: '/console/access?tab=reviews' },
  ]

  const publisherCandidates = members
    .filter(
      (m) =>
        m.kind === 'internal' &&
        m.status === 'active' &&
        !signals.find((s) => s.key === 'singlePublisher')?.users.some((u) => u.userId === m.userId),
    )
    .map((m) => ({ userId: m.userId, name: m.name }))

  return (
    <div className="flex flex-col gap-6">
      {/* KPI strip */}
      <section
        aria-label={t('overview.kpisLabel')}
        className="grid grid-cols-2 divide-border overflow-hidden card-surface sm:grid-cols-3 xl:grid-cols-6 xl:divide-x"
      >
        {tiles.map(({ key, icon: Icon, href, warn }) => {
          const body = (
            <>
              <span className="flex items-center gap-2 text-label font-medium text-subtle">
                <Icon className={cn('size-3.5', warn ? 'text-warning' : 'text-muted')} aria-hidden />
                {t(`kpis.${key}`)}
              </span>
              <span className="kpi text-fg tabular-nums">{kpis[key]}</span>
              <span className="text-caption text-muted">{t(`kpis.${key}Hint`)}</span>
            </>
          )
          const cls = 'flex min-w-0 flex-col gap-1.5 border-b border-border px-5 py-4 xl:border-b-0'
          return href ? (
            <Link key={key} href={href} className={cn(cls, 'transition-colors hover:bg-surface-2/60')}>
              {body}
            </Link>
          ) : (
            <div key={key} className={cls}>
              {body}
            </div>
          )
        })}
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        {/* Risk signals */}
        <Card
          title={t('risks.title')}
          description={t('risks.description')}
          actions={
            <Badge
              tone={passed === signals.length ? 'success' : 'warning'}
              icon={passed === signals.length ? CircleCheck : ShieldAlert}
            >
              {t('risks.passed', { passed, total: signals.length })}
            </Badge>
          }
          padded={false}
        >
          <ul className="divide-y divide-border">
            {signals.map((s) => (
              <RiskRow key={s.key} signal={s} t={t} governs={governs} publisherCandidates={publisherCandidates} />
            ))}
          </ul>
        </Card>

        {/* Posture + shortcuts */}
        <Card title={t('overview.postureTitle')} description={t('overview.postureDescription')}>
          <div className="flex items-center gap-4">
            <ProgressRing
              value={passed}
              max={signals.length}
              size={72}
              stroke={6}
              tone={passed === signals.length ? 'success' : 'warning'}
              label={t('risks.passed', { passed, total: signals.length })}
            >
              <span className="text-base font-semibold">
                {passed}/{signals.length}
              </span>
            </ProgressRing>
            <p className="text-caption text-muted">
              {passed === signals.length ? t('overview.postureGood') : t('overview.postureAttention')}
            </p>
          </div>
          <div className="mt-5 flex flex-col gap-1.5">
            {(
              [
                { href: '/console/access?tab=map', icon: Network, key: 'map' },
                { href: '/console/access?tab=explain', icon: ScanSearch, key: 'explain' },
                { href: '/console/access?tab=reviews', icon: ClipboardCheck, key: 'reviews' },
              ] as const
            ).map(({ href, icon: Icon, key }) => (
              <Link
                key={key}
                href={href}
                className="group flex items-center gap-3 rounded-control border border-border px-3 py-2.5 transition-colors hover:border-strong hover:bg-surface-2"
              >
                <span className="grid size-7 place-items-center rounded-md bg-accent-soft text-accent">
                  <Icon className="size-3.5" aria-hidden />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-sm font-medium text-fg">{t(`overview.shortcuts.${key}`)}</span>
                  <span className="truncate text-caption text-muted">{t(`overview.shortcuts.${key}Hint`)}</span>
                </span>
                <ArrowRight
                  className="size-3.5 text-subtle transition-transform group-hover:translate-x-0.5"
                  aria-hidden
                />
              </Link>
            ))}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Expiring soon */}
        <Card title={t('overview.expiringTitle')} description={t('overview.expiringDescription')} padded={false}>
          {expiring.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={CalendarClock}
                title={t('overview.expiringEmpty')}
                description={t('overview.expiringEmptyHint')}
              />
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {expiring.slice(0, 8).map(({ m, a, days }) => {
                const s = label(a.scopeType, a.scopeId)
                const summary = `${roleName(a.role)}${a.scopeType === 'org' ? '' : ` · ${s.label}`}`
                return (
                  <li key={a.id} className="flex items-center gap-3 px-5 py-3">
                    <Avatar name={m.name} size="sm" />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <Link href={`/console/team/${m.userId}`} className="truncate text-sm font-medium hover:underline">
                        {m.name}
                      </Link>
                      <span className="truncate text-caption text-muted">
                        {summary}
                        {a.validUntil ? ` · ${format.dateTime(a.validUntil, { dateStyle: 'medium' })}` : ''}
                      </span>
                    </div>
                    <Badge tone="warning" icon={Clock}>
                      {tt('members.expiresIn', { n: days })}
                    </Badge>
                    {governs && <ExtendGrantButton assignmentId={a.id} summary={summary} variant="ghost" />}
                  </li>
                )
              })}
            </ul>
          )}
        </Card>

        {/* Pending requests */}
        <Card
          title={t('overview.requestsTitle')}
          description={t('overview.requestsDescription')}
          actions={
            <Link href="/console/access?tab=requests" className="text-caption font-medium text-accent hover:underline">
              {t('overview.viewAll')}
            </Link>
          }
          padded={false}
        >
          {pendingRequests.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={Inbox}
                title={t('requests.emptyPending')}
                description={t('requests.emptyPendingHint')}
              />
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {pendingRequests.slice(0, 6).map((r) => {
                const s = label(r.scopeType, r.scopeId)
                return (
                  <li key={r.id} className="flex items-center gap-3 px-5 py-3">
                    <Avatar name={r.requesterName} size="sm" />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-sm font-medium">{r.requesterName}</span>
                      <span className="truncate text-caption text-muted">
                        {roleName(r.role)}
                        {r.scopeType === 'org' ? '' : ` · ${s.label}`}
                      </span>
                    </div>
                    <span className="shrink-0 text-caption text-muted tabular-nums">
                      {format.relativeTime(r.createdAt, now)}
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}

type T = Awaited<ReturnType<typeof getTranslations<'access'>>>

function RiskRow({
  signal,
  t,
  governs,
  publisherCandidates,
}: {
  signal: RiskSignal
  t: T
  governs: boolean
  publisherCandidates: { userId: string; name: string }[]
}) {
  const k = signal.key
  const tone = !signal.flagged ? 'success' : signal.severity === 'high' ? 'danger' : 'warning'
  const Icon = !signal.flagged ? CircleCheck : signal.severity === 'high' ? ShieldAlert : TriangleAlert
  const n = signal.users.length
  return (
    <li className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
      <span
        className={cn(
          'grid size-9 shrink-0 place-items-center rounded-full border',
          tone === 'success' && 'border-success/20 bg-success-soft text-success',
          tone === 'warning' && 'border-warning/25 bg-warning-soft text-warning',
          tone === 'danger' && 'border-danger/20 bg-danger-soft text-danger',
        )}
      >
        <Icon className="size-4" aria-hidden />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-fg">{t(`risks.${k}.title`)}</span>
          <Badge tone={tone === 'success' ? 'success' : tone}>
            {signal.flagged ? t(`risks.severity.${signal.severity}`) : t('risks.clear')}
          </Badge>
        </div>
        <p className="text-caption text-muted">
          {signal.flagged ? t(`risks.${k}.flagged`, { n }) : t(`risks.${k}.ok`)}
        </p>
        {signal.flagged && n > 0 && (
          <div className="mt-1 flex items-center gap-2">
            <span className="flex -space-x-1.5">
              {signal.users.slice(0, 5).map((u) => (
                <Avatar key={u.userId} name={u.name} size="sm" className="ring-2 ring-surface" />
              ))}
            </span>
            <span className="truncate text-caption text-muted">
              {signal.users
                .slice(0, 3)
                .map((u) => u.name)
                .join(t('listSep'))}
              {n > 3 ? ` +${n - 3}` : ''}
            </span>
          </div>
        )}
      </div>
      {signal.flagged && governs && (
        <div className="shrink-0">
          {k === 'singlePublisher' ? (
            <BackupPublisherButton candidates={publisherCandidates} />
          ) : (
            <RiskFixButton
              signal={k}
              label={t(`risks.${k}.fix`)}
              confirmTitle={t(`risks.${k}.fixTitle`)}
              confirmBody={t(`risks.${k}.fixBody`, { n: signal.assignmentIds.length })}
            />
          )}
        </div>
      )}
    </li>
  )
}
