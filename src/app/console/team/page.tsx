import Link from 'next/link'
import { getFormatter, getLocale, getTranslations } from 'next-intl/server'
import { ArrowRight, ChevronRight, Inbox, MailPlus, ShieldCheck, Users } from 'lucide-react'
import {
  Avatar,
  Badge,
  ButtonLink,
  Card,
  EmptyState,
  PageHeader,
  StatusBadge,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Tabs,
} from '@/components/ui'
import { ROLE_BY_KEY } from '@/domain/roles'
import { pick } from '@/lib/i18n-text'
import type { MembershipKind } from '@/server/db/schema'
import { requireTenant } from '@/server/auth/session'
import { canDecideRequest, expiresInDays, listAccessRequests } from '@/server/services/access'
import { listMembers, listPendingInvitations, type Member } from '@/server/services/team'
import { RequestAccessSheet } from '../access/_components/request-access-sheet'
import { InvitationActions } from './_components/invitation-actions'
import { InviteSheet } from './_components/invite-sheet'
import { RoleChip } from './_components/role-chip'
import { RoleMatrix } from './_components/role-matrix'
import { buildPickerData, makeScopeLabeler } from './_components/team-data'

const TABS = ['all', 'internal', 'external', 'pending', 'roles'] as const
type Tab = (typeof TABS)[number]

const KIND_TONE: Record<MembershipKind, 'neutral' | 'info' | 'warning'> = {
  internal: 'neutral',
  supplier: 'info',
  third_party: 'info',
  customer: 'info',
}

function nowMs(): number {
  return Date.now()
}

export default async function TeamPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const ctx = await requireTenant()
  const sp = await searchParams
  const tab: Tab = (TABS as readonly string[]).includes(sp.tab ?? '') ? (sp.tab as Tab) : 'all'

  const locale = await getLocale()
  const [t, ta, format, members, pending, picker, requests] = await Promise.all([
    getTranslations('team'),
    getTranslations('access'),
    getFormatter(),
    listMembers(ctx.tenantId),
    listPendingInvitations(ctx.tenantId),
    buildPickerData(ctx, locale),
    listAccessRequests(ctx.tenantId, { status: 'pending' }),
  ])
  const decidable = requests.filter((r) => canDecideRequest(ctx, picker.raw, r)).length
  const label = await makeScopeLabeler(picker.raw, locale)
  const partyName = new Map(picker.raw.parties.map((p) => [p.id, pick(locale, p.name, p.nameZh)]))
  const now = nowMs()
  const nowDate = new Date(now)

  const isGone = (d: Date | null) => !!d && d.getTime() <= now
  const internal = members.filter((m) => m.kind === 'internal')
  const external = members.filter((m) => m.kind !== 'internal')
  const shown: Member[] = tab === 'internal' ? internal : tab === 'external' ? external : members
  const canInvite = picker.grantable.all || picker.grantable.keys.length > 0

  const roleLabel = (key: keyof typeof ROLE_BY_KEY) => pick(locale, ROLE_BY_KEY[key].label, ROLE_BY_KEY[key].labelZh)
  const href = (k: Tab) => (k === 'all' ? '/console/team' : `/console/team?tab=${k}`)

  return (
    <div>
      <PageHeader
        eyebrow={t('eyebrow')}
        title={t('title')}
        description={t('description')}
        actions={
          <>
            <ButtonLink href="/console/access" variant="ghost">
              <ShieldCheck aria-hidden />
              {ta('studio')}
            </ButtonLink>
            <RequestAccessSheet roles={picker.roles} options={picker.options} />
            <InviteSheet
              roles={picker.roles}
              options={picker.options}
              grantable={picker.grantable}
              defaultLocale={locale === 'en' ? 'en' : 'zh-CN'}
              disabled={!canInvite}
            />
          </>
        }
      />

      {decidable > 0 && (
        <Link
          href="/console/access?tab=requests"
          className="group mb-6 flex items-center gap-3 rounded-card border border-accent/25 bg-accent-soft px-4 py-3 text-sm transition-colors hover:border-accent/50"
        >
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-surface text-accent shadow-xs">
            <Inbox className="size-4" aria-hidden />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="font-medium text-fg">{ta('requests.bannerTitle', { n: decidable })}</span>
            <span className="text-caption text-muted">{ta('requests.bannerHint')}</span>
          </span>
          <ArrowRight className="size-4 text-accent transition-transform group-hover:translate-x-0.5" aria-hidden />
        </Link>
      )}

      <Tabs
        label={t('title')}
        items={[
          { href: href('all'), label: t('tabs.all'), active: tab === 'all', count: members.length },
          { href: href('internal'), label: t('tabs.internal'), active: tab === 'internal', count: internal.length },
          { href: href('external'), label: t('tabs.external'), active: tab === 'external', count: external.length },
          { href: href('pending'), label: t('tabs.pending'), active: tab === 'pending', count: pending.length },
          { href: href('roles'), label: t('tabs.roles'), active: tab === 'roles' },
        ]}
      />

      {tab === 'roles' ? (
        <RoleMatrix />
      ) : tab === 'pending' ? (
        pending.length === 0 ? (
          <Card>
            <EmptyState icon={MailPlus} title={t('pending.emptyTitle')} description={t('pending.emptyDescription')} />
          </Card>
        ) : (
          <Card padded={false}>
            <Table>
              <THead>
                <TR>
                  <TH>{t('columns.invitee')}</TH>
                  <TH>{t('columns.role')}</TH>
                  <TH>{t('columns.invitedBy')}</TH>
                  <TH>{t('columns.expires')}</TH>
                  <TH className="text-right">
                    <span className="sr-only">{t('columns.actions')}</span>
                  </TH>
                </TR>
              </THead>
              <TBody>
                {pending.map((inv) => {
                  const s = label(inv.scopeType, inv.scopeId)
                  return (
                    <TR key={inv.id}>
                      <TD>
                        <div className="flex items-center gap-3">
                          <Avatar name={inv.name ?? inv.email} size="sm" />
                          <div className="flex min-w-0 flex-col">
                            <span className="truncate font-medium">{inv.name ?? inv.email}</span>
                            <span className="truncate text-xs text-muted">
                              {inv.name ? `${inv.email} · ` : ''}
                              {t(`kinds.${inv.kind}`)}
                              {inv.partyId && partyName.get(inv.partyId) ? ` · ${partyName.get(inv.partyId)}` : ''}
                            </span>
                          </div>
                        </div>
                      </TD>
                      <TD>
                        <RoleChip
                          role={roleLabel(inv.role)}
                          scope={inv.scopeType === 'org' ? null : s.label}
                          detail={s.detail}
                        />
                      </TD>
                      <TD className="text-muted">{inv.invitedByName ?? '—'}</TD>
                      <TD
                        className="text-muted tabular-nums"
                        title={format.dateTime(inv.expiresAt, { dateStyle: 'medium', timeStyle: 'short' })}
                      >
                        {format.relativeTime(inv.expiresAt, now)}
                      </TD>
                      <TD className="text-right">
                        <InvitationActions invitationId={inv.id} email={inv.email} />
                      </TD>
                    </TR>
                  )
                })}
              </TBody>
            </Table>
          </Card>
        )
      ) : shown.length === 0 ? (
        <Card>
          <EmptyState icon={Users} title={t('members.emptyTitle')} description={t('members.emptyDescription')} />
        </Card>
      ) : (
        <Card padded={false}>
          <Table>
            <THead>
              <TR>
                <TH>{t('columns.member')}</TH>
                <TH>{t('columns.membership')}</TH>
                <TH>{t('columns.roles')}</TH>
                <TH>{t('columns.lastLogin')}</TH>
                <TH>{t('columns.status')}</TH>
                <TH>
                  <span className="sr-only">{t('columns.open')}</span>
                </TH>
              </TR>
            </THead>
            <TBody>
              {shown.map((m) => (
                <TR key={m.userId} className="group">
                  <TD>
                    <Link
                      href={`/console/team/${m.userId}`}
                      className="flex items-center gap-3 focus-visible:outline-none"
                    >
                      <Avatar name={m.name} size="sm" />
                      <span className="flex min-w-0 flex-col">
                        <span className="flex items-center gap-1.5 truncate font-medium group-hover:underline">
                          {m.name}
                          {m.userId === ctx.userId && <Badge tone="neutral">{t('members.you')}</Badge>}
                        </span>
                        <span className="truncate text-xs text-muted">{m.email}</span>
                      </span>
                    </Link>
                  </TD>
                  <TD>
                    <div className="flex flex-col items-start gap-1">
                      <Badge tone={KIND_TONE[m.kind]}>{t(`kinds.${m.kind}`)}</Badge>
                      {m.partyId && (
                        <span className="max-w-48 truncate text-xs text-muted">{partyName.get(m.partyId) ?? '—'}</span>
                      )}
                    </div>
                  </TD>
                  <TD>
                    {m.assignments.length === 0 ? (
                      <span className="text-xs text-muted">{t('members.noRoles')}</span>
                    ) : (
                      <div className="flex max-w-md flex-wrap gap-1">
                        {[...m.assignments]
                          .sort((x, y) => Number(isGone(x.validUntil)) - Number(isGone(y.validUntil)))
                          .map((a) => {
                            const s = label(a.scopeType, a.scopeId)
                            const expired = isGone(a.validUntil)
                            const soon = expiresInDays(a, nowDate)
                            return (
                              <RoleChip
                                key={a.id}
                                role={roleLabel(a.role)}
                                scope={a.scopeType === 'org' ? null : s.label}
                                detail={s.detail}
                                expired={expired}
                                expiredLabel={t('members.expired')}
                                expiring={soon !== null ? t('members.expiresIn', { n: soon }) : null}
                                until={
                                  a.validUntil
                                    ? t('members.until', {
                                        date: format.dateTime(a.validUntil, { dateStyle: 'medium' }),
                                      })
                                    : null
                                }
                              />
                            )
                          })}
                      </div>
                    )}
                  </TD>
                  <TD className="text-sm whitespace-nowrap text-muted">
                    {m.lastLoginAt ? (
                      <time
                        dateTime={m.lastLoginAt.toISOString()}
                        title={format.dateTime(m.lastLoginAt, { dateStyle: 'medium', timeStyle: 'short' })}
                      >
                        {format.relativeTime(m.lastLoginAt, now)}
                      </time>
                    ) : (
                      t('members.never')
                    )}
                  </TD>
                  <TD>
                    <StatusBadge status={m.status} />
                  </TD>
                  <TD className="w-10 text-right">
                    <Link
                      href={`/console/team/${m.userId}`}
                      aria-label={t('members.open', { name: m.name })}
                      className="inline-flex size-7 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-fg"
                    >
                      <ChevronRight className="size-4" aria-hidden />
                    </Link>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      )}
    </div>
  )
}
