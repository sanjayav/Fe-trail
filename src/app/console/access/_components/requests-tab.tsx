import { getFormatter, getLocale, getTranslations } from 'next-intl/server'
import { Ban, CircleCheck, CircleX, Hourglass, Inbox, Quote } from 'lucide-react'
import { Avatar, Badge, Card, EmptyState, Tabs, type Tone } from '@/components/ui'
import { pick } from '@/lib/i18n-text'
import { ROLE_BY_KEY } from '@/domain/roles'
import type { AccessRequestStatus } from '@/server/db/schema'
import type { AccessRequestRow } from '@/server/services/access'
import type { ScopeLabeler } from '@/app/console/team/_components/team-data'
import type { PickerOptions, PickerRole } from '@/app/console/team/_components/types'
import { CancelRequestButton, RequestDecision } from './request-decision'
import { RequestAccessSheet } from './request-access-sheet'

export const REQUEST_STATUS: Record<AccessRequestStatus, { tone: Tone; icon: typeof Hourglass }> = {
  pending: { tone: 'warning', icon: Hourglass },
  approved: { tone: 'success', icon: CircleCheck },
  rejected: { tone: 'danger', icon: CircleX },
  cancelled: { tone: 'neutral', icon: Ban },
}

export async function RequestsTab({
  viewerId,
  requests,
  decidable,
  label,
  view,
  partyName,
  roles,
  options,
}: {
  viewerId: string
  requests: AccessRequestRow[]
  decidable: Set<string>
  label: ScopeLabeler
  view: 'pending' | 'history'
  partyName: Map<string, string>
  roles: PickerRole[]
  options: PickerOptions
}) {
  const [t, tt, format, locale] = await Promise.all([
    getTranslations('access'),
    getTranslations('team'),
    getFormatter(),
    getLocale(),
  ])
  const now = new Date()
  const pending = requests.filter((r) => r.status === 'pending')
  const history = requests.filter((r) => r.status !== 'pending')
  const shown = view === 'pending' ? pending : history
  const roleName = (k: keyof typeof ROLE_BY_KEY) => pick(locale, ROLE_BY_KEY[k].label, ROLE_BY_KEY[k].labelZh)
  const scopeText = (r: AccessRequestRow) => {
    const s = label(r.scopeType, r.scopeId)
    return r.scopeType === 'org' ? tt('scope.org') : s.detail ? `${s.label} · ${s.detail}` : s.label
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Tabs
          className="mb-0 flex-1"
          label={t('tabs.requests')}
          items={[
            {
              href: '/console/access?tab=requests',
              label: t('requests.pending'),
              active: view === 'pending',
              count: pending.length,
            },
            {
              href: '/console/access?tab=requests&view=history',
              label: t('requests.history'),
              active: view === 'history',
              count: history.length,
            },
          ]}
        />
        <div className="pb-2">
          <RequestAccessSheet roles={roles} options={options} variant="secondary" size="sm" />
        </div>
      </div>

      {shown.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title={view === 'pending' ? t('requests.emptyPending') : t('requests.emptyHistory')}
          description={view === 'pending' ? t('requests.emptyPendingHint') : t('requests.emptyHistoryHint')}
        />
      ) : view === 'pending' ? (
        <ul className="flex flex-col gap-3">
          {shown.map((r) => {
            const summary = `${r.requesterName} · ${roleName(r.role)} · ${scopeText(r)}`
            const mine = r.requesterUserId === viewerId
            return (
              <li key={r.id} className="flex flex-col gap-4 card-surface px-5 py-4 lg:flex-row lg:items-center">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <Avatar name={r.requesterName} />
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-fg">{r.requesterName}</span>
                      <Badge tone={r.requesterKind === 'internal' ? 'neutral' : 'info'}>
                        {tt(`kinds.${r.requesterKind}`)}
                      </Badge>
                      {r.requesterPartyId && partyName.get(r.requesterPartyId) && (
                        <span className="text-caption text-muted">{partyName.get(r.requesterPartyId)}</span>
                      )}
                      <span className="text-caption text-subtle tabular-nums">
                        · {format.relativeTime(r.createdAt, now)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-sm">
                      <span className="text-muted">{t('requests.asks')}</span>
                      <span className="rounded-md border border-accent/20 bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent">
                        {roleName(r.role)}
                      </span>
                      <span className="text-muted">{t('requests.at')}</span>
                      <span className="rounded-md border border-border bg-surface-2 px-2 py-0.5 text-xs">
                        {scopeText(r)}
                      </span>
                    </div>
                    {r.reason && (
                      <p className="flex gap-1.5 text-caption text-muted">
                        <Quote className="mt-0.5 size-3 shrink-0 text-subtle" aria-hidden />
                        <span className="line-clamp-2">{r.reason}</span>
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center justify-end gap-2">
                  {decidable.has(r.id) ? (
                    <RequestDecision requestId={r.id} summary={summary} external={r.requesterKind !== 'internal'} />
                  ) : mine ? (
                    <>
                      <Badge tone="warning" icon={Hourglass}>
                        {t('requests.awaiting')}
                      </Badge>
                      <CancelRequestButton requestId={r.id} />
                    </>
                  ) : (
                    <span className="text-caption text-subtle">{t('requests.notYours')}</span>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <Card padded={false}>
          <ul className="divide-y divide-border">
            {shown.map((r) => {
              const st = REQUEST_STATUS[r.status]
              return (
                <li key={r.id} className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:gap-4">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <Avatar name={r.requesterName} size="sm" />
                    <div className="flex min-w-0 flex-col">
                      <span className="truncate text-sm font-medium">
                        {r.requesterName}
                        <span className="font-normal text-muted">
                          {' · '}
                          {roleName(r.role)} · {scopeText(r)}
                        </span>
                      </span>
                      <span className="truncate text-caption text-muted">
                        {r.decidedByName && r.decidedAt
                          ? t('requests.decidedMeta', {
                              name: r.decidedByName,
                              date: format.dateTime(r.decidedAt, { dateStyle: 'medium' }),
                            })
                          : format.dateTime(r.createdAt, { dateStyle: 'medium' })}
                        {r.decisionNote ? ` · “${r.decisionNote}”` : ''}
                      </span>
                    </div>
                  </div>
                  <Badge tone={st.tone} icon={st.icon}>
                    {t(`requests.status.${r.status}`)}
                  </Badge>
                </li>
              )
            })}
          </ul>
        </Card>
      )}
    </div>
  )
}
