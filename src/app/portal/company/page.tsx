import { getFormatter, getLocale, getTranslations } from 'next-intl/server'
import { Award, Building2, CalendarClock, FileText } from 'lucide-react'
import { Badge, Card, EmptyState, Mono, PageHeader } from '@/components/ui'
import { requirePortal } from '@/server/auth/session'
import { can } from '@/server/auth/rbac'
import { CERTIFICATE_KINDS, listCertificates } from '@/server/services/masterdata'
import { getParty, partyAddress } from '@/server/services/suppliers'
import { pick } from '@/lib/i18n-text'
import { CertificateSheet } from '@/app/console/master-data/_components/sheets'
import { countryFlag, countryName } from '@/app/console/suppliers/_components/flag'
import { RoleBadges, StatusPipeline } from '@/app/console/suppliers/_components/network'
import { uploadCompanyCertificateAction } from './actions'
import { CompanyForm } from './_components/company-form'

const EXPIRY_WARNING_DAYS = 90

export default async function PortalCompanyPage() {
  const ctx = await requirePortal()
  const [t, tm, locale, format] = await Promise.all([
    getTranslations('suppliers'),
    getTranslations('masterdata'),
    getLocale(),
    getFormatter(),
  ])
  const partyId = ctx.membership.partyId
  const party = partyId ? await getParty(ctx.tenantId, partyId) : null

  if (!party || !partyId) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={t('company.title')} description={t('company.description')} />
        <Card>
          <EmptyState icon={Building2} title={t('company.noParty')} description={t('company.noPartyBody')} />
        </Card>
      </div>
    )
  }

  const [address, certs] = await Promise.all([
    partyAddress(ctx.tenantId, partyId),
    listCertificates(ctx.tenantId, { type: 'party', id: partyId }),
  ])
  const canEdit = can(ctx, 'team.manage', { type: 'party', id: partyId })
  const canUpload = can(ctx, 'data.submit', { type: 'party', id: partyId })
  const now = Date.now()

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={t('company.eyebrow', { org: pick(locale, ctx.tenant.name, ctx.tenant.nameZh) })}
        title={pick(locale, party.name, party.nameZh)}
        description={t('company.description')}
        meta={
          <span className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-sm text-muted">
              <span aria-hidden>{countryFlag(party.country)}</span>
              {countryName(party.country, locale)}
            </span>
            <RoleBadges row={party} max={3} />
            <Badge tone={party.tier > 1 ? 'accent' : 'neutral'}>{t('tier', { n: party.tier })}</Badge>
            <StatusPipeline status={party.status} />
          </span>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card title={t('company.profile')} description={t('company.profileBody')} className="lg:col-span-2">
          <CompanyForm
            canEdit={canEdit}
            values={{
              name: party.name,
              nameZh: party.nameZh ?? '',
              uscc: party.uscc ?? '',
              contactName: party.contactName ?? '',
              contactEmail: party.contactEmail ?? '',
              address: address ?? '',
              country: party.country,
            }}
          />
        </Card>

        <div className="flex flex-col gap-6">
          <Card title={t('company.identifiers')}>
            <dl className="flex flex-col gap-3 text-sm">
              <div>
                <dt className="text-xs text-muted">
                  {party.country === 'CN' ? t('fields.uscc') : t('fields.registration')}
                </dt>
                <dd>{party.uscc ? <Mono copy>{party.uscc}</Mono> : <span className="text-subtle">—</span>}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">BPNL</dt>
                <dd>{party.bpnl ? <Mono copy>{party.bpnl}</Mono> : <span className="text-subtle">—</span>}</dd>
              </div>
            </dl>
          </Card>

          <Card
            title={t('company.certificates')}
            description={t('company.certificatesBody')}
            actions={
              canUpload ? (
                <CertificateSheet
                  action={uploadCompanyCertificateAction}
                  kinds={CERTIFICATE_KINDS}
                  fixedSubject={{ type: 'party', id: partyId }}
                />
              ) : undefined
            }
          >
            {certs.length === 0 ? (
              <EmptyState icon={Award} title={t('company.noCerts')} description={t('company.noCertsBody')} />
            ) : (
              <ul className="flex flex-col divide-y divide-border">
                {certs.map((c) => {
                  const days = c.validUntil ? Math.ceil((c.validUntil.getTime() - now) / 86_400_000) : null
                  return (
                    <li key={c.id} className="flex flex-col gap-1 py-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-fg">
                          {tm.has(`kinds.${c.kind}`) ? tm(`kinds.${c.kind}`) : c.kind}
                        </span>
                        {days !== null && days < 0 ? (
                          <Badge tone="danger" icon={CalendarClock}>
                            {tm('certificates.expired')}
                          </Badge>
                        ) : days !== null && days <= EXPIRY_WARNING_DAYS ? (
                          <Badge tone="warning" icon={CalendarClock}>
                            {tm('certificates.expiresIn', { n: days })}
                          </Badge>
                        ) : null}
                      </div>
                      <Mono className="text-xs">{c.reference}</Mono>
                      <div className="flex items-center justify-between gap-2 text-xs text-muted">
                        <span>
                          {c.issuer ?? ''}
                          {c.validUntil
                            ? `${c.issuer ? ' · ' : ''}${format.dateTime(c.validUntil, { dateStyle: 'medium' })}`
                            : ''}
                        </span>
                        {c.fileId ? (
                          <a
                            href={`/api/files/${c.fileId}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-accent hover:underline"
                          >
                            <FileText className="size-3" aria-hidden />
                            {tm('certificates.view')}
                          </a>
                        ) : null}
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}
