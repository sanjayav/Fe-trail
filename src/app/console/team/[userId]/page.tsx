import { notFound } from 'next/navigation'
import { getFormatter, getLocale, getTranslations } from 'next-intl/server'
import { Clock, History, ScanSearch, ShieldCheck, ShieldPlus } from 'lucide-react'
import { Avatar, Badge, ButtonLink, Card, EmptyState, PageHeader, StatusBadge } from '@/components/ui'
import { ROLE_BY_KEY, type Permission } from '@/domain/roles'
import { pick } from '@/lib/i18n-text'
import { cn } from '@/lib/cn'
import { requireTenant } from '@/server/auth/session'
import { can } from '@/server/auth/rbac'
import { expiresInDays } from '@/server/services/access'
import { canGrant, getMember, type MemberAssignment } from '@/server/services/team'
import { ExtendGrantButton } from '../_components/extend-grant-button'
import { PERMISSION_GROUPS } from '../_components/role-matrix'
import { buildPickerData, makeScopeLabeler } from '../_components/team-data'
import { SIDE_FOR_KIND } from '../_components/types'
import { GrantForm } from './grant-form'
import { RevokeButton } from './revoke-button'

function today(): { now: number; date: Date } {
  const d = new Date()
  return { now: d.getTime(), date: d }
}

export default async function MemberPage({ params }: { params: Promise<{ userId: string }> }) {
  const ctx = await requireTenant()
  const { userId } = await params
  if (!/^[0-9a-f-]{36}$/i.test(userId)) notFound()

  const locale = await getLocale()
  const [t, format, member, picker] = await Promise.all([
    getTranslations('team'),
    getFormatter(),
    getMember(ctx.tenantId, userId),
    buildPickerData(ctx, locale),
  ])
  if (!member) notFound()

  const label = await makeScopeLabeler(picker.raw, locale)
  const { now, date: nowDate } = today()
  const party = member.partyId ? picker.raw.parties.find((p) => p.id === member.partyId) : undefined
  const sideRoles = picker.roles.filter((r) => r.side === SIDE_FOR_KIND[member.kind])

  // Effective permissions: permission → where it applies.
  const effective = new Map<Permission, string[]>()
  for (const a of member.assignments) {
    if (a.validUntil && a.validUntil.getTime() < now) continue
    const where = a.scopeType === 'org' ? t('scope.org') : label(a.scopeType, a.scopeId).label
    for (const p of ROLE_BY_KEY[a.role].permissions) {
      const list = effective.get(p) ?? []
      if (!list.includes(where)) list.push(where)
      effective.set(p, list)
    }
  }

  const isExpired = (a: MemberAssignment) => !!a.validUntil && a.validUntil.getTime() <= now
  const active = member.assignments.filter((a) => !isExpired(a))
  const expired = member.assignments.filter(isExpired)
  const governs = can(ctx, 'team.manage', { type: 'org' })

  const renderAssignment = (a: MemberAssignment) => {
    const def = ROLE_BY_KEY[a.role]
    const s = label(a.scopeType, a.scopeId)
    const gone = isExpired(a)
    const soon = expiresInDays(a, nowDate)
    const roleName = pick(locale, def.label, def.labelZh)
    const summary = a.scopeType === 'org' ? roleName : `${roleName} · ${s.label}`
    const allowed =
      canGrant(ctx, picker.raw, a.role, { type: a.scopeType, id: a.scopeId }) &&
      (governs || (member.kind === 'internal' && a.scopeType !== 'party'))
    return (
      <li key={a.id} className={cn('flex flex-wrap items-start justify-between gap-3 py-3', gone && 'opacity-60')}>
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={cn('font-medium', gone && 'line-through decoration-muted')}>{roleName}</span>
            <span className="rounded-sm border border-border px-1.5 py-px text-[11px] text-muted">
              {t(`scopeTypes.${a.scopeType}`)}
            </span>
            {gone && (
              <Badge tone="neutral" icon={History}>
                {t('members.expired')}
              </Badge>
            )}
            {soon !== null && (
              <Badge tone="warning" icon={Clock}>
                {t('members.expiresIn', { n: soon })}
              </Badge>
            )}
          </div>
          <div className="text-sm">
            {s.label}
            {s.detail && <span className="text-muted"> · {s.detail}</span>}
          </div>
          <div className="text-xs text-muted">
            {t('detail.grantedMeta', {
              by: a.grantedByName ?? t('detail.system'),
              date: format.dateTime(a.createdAt, { dateStyle: 'medium' }),
            })}
            {' · '}
            {a.validUntil
              ? t(gone ? 'members.expiredOn' : 'members.until', {
                  date: format.dateTime(a.validUntil, { dateStyle: 'medium' }),
                })
              : t('members.noExpiry')}
          </div>
        </div>
        <div className="flex items-center gap-1">
          {(gone || soon !== null) && (
            <ExtendGrantButton
              assignmentId={a.id}
              summary={summary}
              allowed={allowed}
              variant={gone ? 'secondary' : 'ghost'}
            />
          )}
          {!gone && <RevokeButton assignmentId={a.id} allowed={allowed} summary={summary} />}
        </div>
      </li>
    )
  }

  return (
    <div>
      <PageHeader
        eyebrow={t('eyebrow')}
        title={member.name}
        description={member.email}
        back={{ href: '/console/team', label: t('title') }}
        actions={
          can(ctx, 'team.manage', { type: 'org' }) || can(ctx, 'audit.read', { type: 'org' }) ? (
            <ButtonLink href={`/console/access?tab=explain&user=${member.userId}`} variant="secondary">
              <ScanSearch aria-hidden />
              {t('detail.explain')}
            </ButtonLink>
          ) : undefined
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex flex-col gap-6">
          {/* Membership summary */}
          <Card>
            <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
              <div className="flex items-center gap-3">
                <Avatar name={member.name} size="md" />
                <div className="flex flex-col">
                  <span className="font-medium">{member.name}</span>
                  <span className="text-xs text-muted">{member.title ?? member.email}</span>
                </div>
              </div>
              <dl className="grid flex-1 grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-4">
                <div className="flex flex-col gap-0.5">
                  <dt className="text-xs text-muted">{t('columns.membership')}</dt>
                  <dd>
                    <Badge tone={member.kind === 'internal' ? 'neutral' : 'info'}>{t(`kinds.${member.kind}`)}</Badge>
                  </dd>
                </div>
                <div className="flex flex-col gap-0.5">
                  <dt className="text-xs text-muted">{t('detail.party')}</dt>
                  <dd className="truncate">{party ? pick(locale, party.name, party.nameZh) : '—'}</dd>
                </div>
                <div className="flex flex-col gap-0.5">
                  <dt className="text-xs text-muted">{t('columns.lastLogin')}</dt>
                  <dd className="tabular-nums">
                    {member.lastLoginAt ? format.relativeTime(member.lastLoginAt, now) : t('members.never')}
                  </dd>
                </div>
                <div className="flex flex-col gap-0.5">
                  <dt className="text-xs text-muted">{t('columns.status')}</dt>
                  <dd>
                    <StatusBadge status={member.status} />
                  </dd>
                </div>
              </dl>
            </div>
          </Card>

          {/* Role assignments */}
          <Card title={t('detail.assignments')} description={t('detail.assignmentsDescription')}>
            {active.length === 0 && expired.length === 0 ? (
              <EmptyState
                icon={ShieldPlus}
                title={t('detail.noAssignments')}
                description={t('detail.noAssignmentsHint')}
              />
            ) : active.length === 0 ? (
              <p className="text-sm text-muted">{t('detail.noActive')}</p>
            ) : (
              <ul className="-my-2 divide-y divide-border">{active.map((a) => renderAssignment(a))}</ul>
            )}
            {expired.length > 0 && (
              <div className="mt-5 rounded-card border border-dashed border-border bg-surface-2/50 p-4">
                <div className="mb-2 flex items-center gap-2 text-label font-medium text-muted">
                  <History className="size-3.5" aria-hidden />
                  {t('detail.expiredSection', { n: expired.length })}
                </div>
                <ul className="divide-y divide-border">{expired.map((a) => renderAssignment(a))}</ul>
              </div>
            )}
          </Card>

          {/* Effective permissions */}
          <Card title={t('detail.effective')} description={t('detail.effectiveDescription')}>
            <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
              {PERMISSION_GROUPS.map((g) => (
                <div key={g.key} className="flex flex-col gap-1.5">
                  <div className="text-[11px] font-semibold tracking-wide text-muted uppercase">
                    {t(`matrix.groups.${g.key}`)}
                  </div>
                  <ul className="flex flex-col gap-1">
                    {g.perms.map((p) => {
                      const where = effective.get(p)
                      return (
                        <li key={p} className={cn('flex items-start gap-2 text-sm', !where && 'text-muted')}>
                          {where ? (
                            <ShieldCheck
                              className="mt-0.5 size-4 shrink-0 text-success"
                              aria-label={t('matrix.granted')}
                            />
                          ) : (
                            <span
                              className="mt-2 mr-1 ml-1.5 block size-1 shrink-0 rounded-full bg-strong"
                              aria-label={t('matrix.notGranted')}
                            />
                          )}
                          <span className="flex min-w-0 flex-col">
                            <span>{t(`permissions.${p}`)}</span>
                            {where && <span className="truncate text-xs text-muted">{where.join(' · ')}</span>}
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </Card>
        </div>

        {/* Grant */}
        <div>
          <Card title={t('grant.title')} description={t('grant.description')} className="lg:sticky lg:top-6">
            {sideRoles.length === 0 ? (
              <p className="text-sm text-muted">{t('picker.noRoles')}</p>
            ) : (
              <GrantForm
                userId={member.userId}
                roles={sideRoles}
                options={picker.options}
                grantable={picker.grantable}
                fixedPartyId={member.kind === 'internal' ? null : member.partyId}
                external={member.kind !== 'internal'}
              />
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}
