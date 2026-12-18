import { getFormatter, getLocale, getTranslations } from 'next-intl/server'
import { Building2, Clock, Users } from 'lucide-react'
import { Avatar, Badge, Card, EmptyState, PageHeader, StatusBadge } from '@/components/ui'
import { ROLE_BY_KEY } from '@/domain/roles'
import { requirePortal } from '@/server/auth/session'
import { can } from '@/server/auth/rbac'
import { getParty, partyUsers } from '@/server/services/suppliers'
import { pick } from '@/lib/i18n-text'
import { InviteColleague } from './_components/invite-colleague'

export default async function PortalTeamPage() {
  const ctx = await requirePortal()
  const [t, locale, format] = await Promise.all([getTranslations('suppliers'), getLocale(), getFormatter()])
  const partyId = ctx.membership.partyId
  const party = partyId ? await getParty(ctx.tenantId, partyId) : null

  if (!party || !partyId) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={t('team.title')} description={t('team.description')} />
        <Card>
          <EmptyState icon={Building2} title={t('company.noParty')} description={t('company.noPartyBody')} />
        </Card>
      </div>
    )
  }

  const { users, pending } = await partyUsers(ctx.tenantId, partyId)
  const canManage = can(ctx, 'team.manage', { type: 'party', id: partyId })
  const now = new Date()

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={pick(locale, party.name, party.nameZh)}
        title={t('team.title')}
        description={t('team.description')}
        actions={canManage ? <InviteColleague /> : undefined}
      />

      <Card title={t('team.members')} actions={<Badge>{users.length}</Badge>} padded={users.length === 0}>
        {users.length === 0 ? (
          <EmptyState icon={Users} title={t('team.emptyTitle')} description={t('team.emptyBody')} />
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {users.map((u) => (
              <li key={u.userId} className="flex items-center gap-3 py-3">
                <Avatar name={u.name} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-fg">
                    {u.name}
                    {u.userId === ctx.userId ? (
                      <span className="ml-2 text-xs font-normal text-muted">{t('team.you')}</span>
                    ) : null}
                  </p>
                  <p className="truncate text-xs text-muted">
                    {u.email}
                    {u.title ? ` · ${u.title}` : ''}
                  </p>
                </div>
                <div className="hidden flex-wrap justify-end gap-1 sm:flex">
                  {u.roles.map((r) => (
                    <Badge key={r} tone={r === 'supplier_admin' ? 'accent' : 'neutral'}>
                      {pick(locale, ROLE_BY_KEY[r]?.label, ROLE_BY_KEY[r]?.labelZh)}
                    </Badge>
                  ))}
                </div>
                <span className="hidden w-28 text-right text-xs text-subtle md:block">
                  {u.lastLoginAt ? format.relativeTime(u.lastLoginAt, now) : t('team.neverSignedIn')}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {pending.length > 0 ? (
        <Card title={t('team.pending')} description={t('team.pendingBody')}>
          <ul className="flex flex-col divide-y divide-border">
            {pending.map((p) => {
              const expired = p.expiresAt.getTime() < now.getTime()
              return (
                <li key={p.id} className="flex items-center gap-3 py-3">
                  <span className="border-border-strong grid size-8 place-items-center rounded-full border border-dashed text-subtle">
                    <Clock className="size-3.5" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-fg">{p.name ?? p.email}</p>
                    <p className="truncate text-xs text-muted">
                      {p.email} · {pick(locale, ROLE_BY_KEY[p.role]?.label, ROLE_BY_KEY[p.role]?.labelZh)}
                    </p>
                  </div>
                  <StatusBadge status={expired ? 'expired' : 'pending'} />
                </li>
              )
            })}
          </ul>
        </Card>
      ) : null}
    </div>
  )
}
