import { getFormatter, getLocale, getTranslations } from 'next-intl/server'
import { Building2, GitFork, Lock } from 'lucide-react'
import {
  Avatar,
  Badge,
  Card,
  EmptyState,
  Mono,
  PageHeader,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
  TableCard,
} from '@/components/ui'
import { requirePortal } from '@/server/auth/session'
import { can } from '@/server/auth/rbac'
import { getParty, listSuppliers, TRIAL_MAX_TIER } from '@/server/services/suppliers'
import { pick } from '@/lib/i18n-text'
import { countryFlag } from '@/app/console/suppliers/_components/flag'
import { PartyName, RoleBadges, StatusPipeline } from '@/app/console/suppliers/_components/network'
import { OnboardSheet } from '@/app/console/suppliers/_components/onboard-sheet'
import { inviteSubSupplierAction } from './actions'

export default async function PortalSubSuppliersPage() {
  const ctx = await requirePortal()
  const [t, locale, format] = await Promise.all([getTranslations('suppliers'), getLocale(), getFormatter()])
  const partyId = ctx.membership.partyId
  const party = partyId ? await getParty(ctx.tenantId, partyId) : null

  if (!party || !partyId) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={t('portalSubs.title')} description={t('portalSubs.description')} />
        <Card>
          <EmptyState icon={Building2} title={t('company.noParty')} description={t('company.noPartyBody')} />
        </Card>
      </div>
    )
  }

  const rows = await listSuppliers(ctx.tenantId, { rootPartyId: partyId })
  const canInvite = can(ctx, 'supplier.invite', { type: 'party', id: partyId })
  const maxTier = ctx.tenant.plan === 'trial' ? TRIAL_MAX_TIER : null
  const tierCapped = maxTier !== null && party.tier >= maxTier
  const now = new Date()
  const self = { id: party.id, name: party.name, nameZh: party.nameZh, tier: party.tier }

  const invite =
    canInvite && !tierCapped ? (
      <OnboardSheet
        action={inviteSubSupplierAction}
        fixedParent={self}
        maxTier={maxTier}
        label={t('portalSubs.invite')}
      />
    ) : null

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={pick(locale, party.name, party.nameZh)}
        title={t('portalSubs.title')}
        description={t('portalSubs.description')}
        actions={invite}
      />

      {tierCapped ? (
        <p className="flex items-center gap-2 rounded-md border border-border bg-surface-2 px-3 py-2 text-sm text-muted">
          <Lock className="size-4 shrink-0" aria-hidden />
          {t('portalSubs.tierCapped', { max: maxTier ?? TRIAL_MAX_TIER })}
        </p>
      ) : null}

      {rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={GitFork}
            title={t('portalSubs.emptyTitle')}
            description={t('portalSubs.emptyBody')}
            action={invite ?? undefined}
          />
        </Card>
      ) : (
        <TableCard>
          <Table>
            <THead>
              <TR>
                <TH>{t('cols.company')}</TH>
                <TH>{t('cols.country')}</TH>
                <TH>{t('cols.ids')}</TH>
                <TH>{t('cols.roles')}</TH>
                <TH>{t('cols.status')}</TH>
                <TH>{t('portalSubs.contact')}</TH>
                <TH>{t('cols.activity')}</TH>
              </TR>
            </THead>
            <TBody>
              {rows.map((r) => (
                <TR key={r.id}>
                  <TD className="max-w-64">
                    <div
                      className="flex items-center gap-2"
                      style={{ paddingLeft: `${(r.tier - party.tier - 1) * 1.25}rem` }}
                    >
                      <PartyName row={r} locale={locale} href={false} />
                      <Badge tone="accent" className="shrink-0">
                        {t('tier', { n: r.tier })}
                      </Badge>
                    </div>
                  </TD>
                  <TD>
                    <span aria-hidden>{countryFlag(r.country)}</span>{' '}
                    <span className="text-xs text-muted">{r.country}</span>
                  </TD>
                  <TD>
                    {r.uscc ? (
                      <Mono copy className="text-xs">
                        {r.uscc}
                      </Mono>
                    ) : (
                      <span className="text-subtle">—</span>
                    )}
                  </TD>
                  <TD>
                    <RoleBadges row={r} />
                  </TD>
                  <TD>
                    <StatusPipeline status={r.status} />
                  </TD>
                  <TD>
                    {r.contactName ? (
                      <span className="inline-flex items-center gap-2">
                        <Avatar name={r.contactName} size="sm" />
                        <span className="flex min-w-0 flex-col">
                          <span className="truncate text-sm text-fg">{r.contactName}</span>
                          {r.contactEmail ? (
                            <span className="truncate text-xs text-muted">{r.contactEmail}</span>
                          ) : null}
                        </span>
                      </span>
                    ) : (
                      <span className="text-subtle">—</span>
                    )}
                  </TD>
                  <TD>
                    <time dateTime={r.lastActivity.toISOString()} className="text-xs text-muted">
                      {format.relativeTime(r.lastActivity, now)}
                    </time>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </TableCard>
      )}
    </div>
  )
}
