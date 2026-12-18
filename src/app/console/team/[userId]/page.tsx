import { notFound } from 'next/navigation'
import { getFormatter, getLocale, getTranslations } from 'next-intl/server'
import { ShieldCheck, ShieldPlus } from 'lucide-react'
import { Avatar, Badge, Card, EmptyState, PageHeader, StatusBadge } from '@/components/ui'
import { ROLE_BY_KEY, type Permission } from '@/domain/roles'
import { pick } from '@/lib/i18n-text'
import { cn } from '@/lib/cn'
import { requireTenant } from '@/server/auth/session'
import { canGrant, getMember } from '@/server/services/team'
import { PERMISSION_GROUPS } from '../_components/role-matrix'
import { buildPickerData, makeScopeLabeler } from '../_components/team-data'
import { SIDE_FOR_KIND } from '../_components/types'
import { GrantForm } from './grant-form'
import { RevokeButton } from './revoke-button'

function today(): { now: number; iso: string } {
  const d = new Date()
  return { now: d.getTime(), iso: d.toISOString().slice(0, 10) }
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
  const { now, iso } = today()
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

  return (
    <div>
      <PageHeader
        eyebrow={t('eyebrow')}
        title={member.name}
        description={member.email}
        back={{ href: '/console/team', label: t('title') }}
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
            {member.assignments.length === 0 ? (
              <EmptyState
                icon={ShieldPlus}
                title={t('detail.noAssignments')}
                description={t('detail.noAssignmentsHint')}
              />
            ) : (
              <ul className="-my-2 divide-y divide-border">
                {member.assignments.map((a) => {
                  const def = ROLE_BY_KEY[a.role]
                  const s = label(a.scopeType, a.scopeId)
                  const expired = !!a.validUntil && a.validUntil.getTime() < now
                  const roleName = pick(locale, def.label, def.labelZh)
                  const allowed = canGrant(ctx, picker.raw, a.role, { type: a.scopeType, id: a.scopeId })
                  return (
                    <li key={a.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                      <div className="flex min-w-0 flex-col gap-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">{roleName}</span>
                          <span className="rounded-sm border border-border px-1.5 py-px text-[11px] text-muted">
                            {t(`scopeTypes.${a.scopeType}`)}
                          </span>
                          {expired && (
                            <Badge tone="warning" dot>
                              {t('members.expired')}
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
                          {a.validUntil && (
                            <>
                              {' '}
                              · {t('members.until', { date: format.dateTime(a.validUntil, { dateStyle: 'medium' }) })}
                            </>
                          )}
                        </div>
                      </div>
                      <RevokeButton
                        assignmentId={a.id}
                        allowed={allowed}
                        summary={a.scopeType === 'org' ? roleName : `${roleName} · ${s.label}`}
                      />
                    </li>
                  )
                })}
              </ul>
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
                minDate={iso}
              />
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}
