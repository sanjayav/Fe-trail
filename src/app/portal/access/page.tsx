import { getFormatter, getLocale, getTranslations } from 'next-intl/server'
import { Building2, Clock, History, Hourglass, KeyRound, ShieldCheck } from 'lucide-react'
import { Badge, Card, EmptyState, PageHeader } from '@/components/ui'
import { cn } from '@/lib/cn'
import { pick } from '@/lib/i18n-text'
import { ROLES, ROLE_BY_KEY } from '@/domain/roles'
import { requirePortal } from '@/server/auth/session'
import { expiresInDays, isExpired, listAccessRequests } from '@/server/services/access'
import { SIDE_FOR_KIND, getMember, getScopeOptions } from '@/server/services/team'
import { makeScopeLabeler } from '@/app/console/team/_components/team-data'
import { REQUEST_STATUS } from '@/app/console/access/_components/requests-tab'
import { PortalCancelButton, PortalRequestForm, type PortalRoleOption } from './_components/portal-request-form'

/** External users: see your own access, request more for your company, follow your requests. */
export default async function PortalAccessPage() {
  const ctx = await requirePortal()
  const locale = await getLocale()
  const [t, tt, format, me, options, requests] = await Promise.all([
    getTranslations('access'),
    getTranslations('team'),
    getFormatter(),
    getMember(ctx.tenantId, ctx.userId),
    getScopeOptions(ctx.tenantId),
    listAccessRequests(ctx.tenantId, { requesterUserId: ctx.userId }),
  ])
  const label = await makeScopeLabeler(options, locale)
  const now = new Date()
  const party = ctx.membership.partyId ? options.parties.find((p) => p.id === ctx.membership.partyId) : undefined
  const company = party ? pick(locale, party.name, party.nameZh) : '—'
  const roleName = (k: keyof typeof ROLE_BY_KEY) => pick(locale, ROLE_BY_KEY[k].label, ROLE_BY_KEY[k].labelZh)

  const grants = me?.assignments ?? []
  const active = grants.filter((a) => !isExpired(a, now))
  const expired = grants.filter((a) => isExpired(a, now))
  const pending = requests.filter((r) => r.status === 'pending')

  const side = SIDE_FOR_KIND[ctx.membership.kind]
  const roleOptions: PortalRoleOption[] = ROLES.filter((r) => r.side === side && r.scopes.includes('party')).map(
    (r) => ({
      key: r.key,
      label: pick(locale, r.label, r.labelZh),
      description: pick(locale, r.description, r.descriptionZh),
      held: active.some((a) => a.role === r.key && a.scopeType === 'party' && a.scopeId === party?.id),
      pending: pending.some((p) => p.role === r.key),
    }),
  )

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow={company} title={t('portal.title')} description={t('portal.description')} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className="flex flex-col gap-6">
          <Card
            title={t('portal.current')}
            description={t('portal.currentHint')}
            actions={
              <Badge tone="success" icon={ShieldCheck}>
                {active.length}
              </Badge>
            }
          >
            {grants.length === 0 ? (
              <EmptyState icon={KeyRound} title={t('portal.noAccess')} description={t('portal.noAccessHint')} />
            ) : (
              <ul className="-my-2 divide-y divide-border">
                {[...active, ...expired].map((a) => {
                  const gone = isExpired(a, now)
                  const soon = expiresInDays(a, now)
                  const s = label(a.scopeType, a.scopeId)
                  return (
                    <li key={a.id} className={cn('flex items-start gap-3 py-3', gone && 'opacity-60')}>
                      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
                        {a.scopeType === 'party' ? (
                          <Building2 className="size-4" aria-hidden />
                        ) : (
                          <KeyRound className="size-4" aria-hidden />
                        )}
                      </span>
                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={cn('font-medium', gone && 'line-through')}>{roleName(a.role)}</span>
                          {gone && (
                            <Badge tone="neutral" icon={History}>
                              {tt('members.expired')}
                            </Badge>
                          )}
                          {soon !== null && (
                            <Badge tone="warning" icon={Clock}>
                              {tt('members.expiresIn', { n: soon })}
                            </Badge>
                          )}
                        </div>
                        <span className="text-sm text-muted">
                          {a.scopeType === 'org' ? tt('scope.org') : s.label}
                          {s.detail ? ` · ${s.detail}` : ''}
                        </span>
                        <span className="text-caption text-subtle">
                          {a.validUntil
                            ? tt(gone ? 'members.expiredOn' : 'members.until', {
                                date: format.dateTime(a.validUntil, { dateStyle: 'medium' }),
                              })
                            : tt('members.noExpiry')}
                        </span>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>

          <Card title={t('portal.requests')} description={t('portal.requestsHint')} padded={requests.length === 0}>
            {requests.length === 0 ? (
              <p className="text-sm text-muted">{t('portal.noRequests')}</p>
            ) : (
              <ul className="divide-y divide-border">
                {requests.map((r) => {
                  const st = REQUEST_STATUS[r.status]
                  return (
                    <li key={r.id} className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center">
                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="text-sm font-medium">{roleName(r.role)}</span>
                        <span className="text-caption text-muted">
                          {format.dateTime(r.createdAt, { dateStyle: 'medium' })}
                          {r.decisionNote ? ` · “${r.decisionNote}”` : ''}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge tone={st.tone} icon={st.icon}>
                          {t(`requests.status.${r.status}`)}
                        </Badge>
                        {r.status === 'pending' && <PortalCancelButton requestId={r.id} />}
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>
        </div>

        <Card
          title={t('portal.requestTitle')}
          description={t('portal.requestHint')}
          className="self-start lg:sticky lg:top-6"
        >
          {!party ? (
            <EmptyState icon={Building2} title={t('errors.noParty')} />
          ) : roleOptions.length === 0 ? (
            <p className="text-sm text-muted">{tt('picker.noRoles')}</p>
          ) : (
            <>
              {pending.length > 0 && (
                <p className="mb-4 flex items-center gap-2 rounded-control border border-warning/25 bg-warning-soft px-3 py-2 text-caption text-warning">
                  <Hourglass className="size-3.5 shrink-0" aria-hidden />
                  {t('portal.pendingNote', { n: pending.length })}
                </p>
              )}
              <PortalRequestForm roles={roleOptions} companyLabel={company} />
            </>
          )}
        </Card>
      </div>
    </div>
  )
}
