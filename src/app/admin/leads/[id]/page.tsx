import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getFormatter, getLocale, getTranslations } from 'next-intl/server'
import { ArrowUpRight, AtSign, Building2, CheckCircle2, Smartphone, XCircle } from 'lucide-react'
import { Avatar, Badge, ButtonLink, Card, PageHeader } from '@/components/ui'
import { pick } from '@/lib/i18n-text'
import { requirePlatform } from '@/server/auth/session'
import { getLead } from '@/server/services/admin'
import { ActivityFeed, DefinitionList, PartnerBadge, PartnerBanner, TrialBadge } from '../../_components/admin-ui'
import { LeadNoteForm, LeadOwnerSelect, LeadStatusSelect, ReissueInviteButton } from '../../_components/client'
import { ProvisionWorkspaceButton } from './provision-workspace'

const PRODUCT_KEYS = new Set(['hr_coil', 'cr_coil', 'coated', 'plate', 'rebar_long', 'wire_rod', 'sections', 'other'])

export default async function LeadDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const user = await requirePlatform()
  const data = await getLead(user, id)
  if (!data) notFound()
  const { lead, notes, timeline, tenant, staff, scope } = data

  const [t, tt, format, locale] = await Promise.all([
    getTranslations('admin'),
    getTranslations('trial.form'),
    getFormatter(),
    getLocale(),
  ])
  const now = Date.now()
  const regions = new Intl.DisplayNames([locale], { type: 'region' })
  const kind = lead.kind === 'full_platform' ? 'full_platform' : 'trial'
  const dash = <span className="text-subtle">—</span>
  const products = (lead.products ?? '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)

  const details = [
    { label: t('lead.fields.name'), value: lead.name },
    {
      label: t('lead.fields.email'),
      value: (
        <span className="inline-flex flex-wrap items-center gap-2">
          <a href={`mailto:${lead.email}`} className="text-fg underline-offset-4 hover:underline">
            {lead.email}
          </a>
          {lead.freeMail ? (
            <Badge tone="warning" icon={AtSign} title={t('leads.freeMailHint')}>
              {t('leads.freeMail')}
            </Badge>
          ) : null}
        </span>
      ),
    },
    { label: t('lead.fields.company'), value: lead.company },
    { label: t('lead.fields.role'), value: lead.role ?? dash },
    { label: t('lead.fields.country'), value: lead.country ? (regions.of(lead.country) ?? lead.country) : dash },
    {
      label: t('lead.fields.phone'),
      value: lead.phone ? (
        <a href={`tel:${lead.phone.replace(/\s+/g, '')}`} className="tabular-nums hover:underline">
          {lead.phone}
        </a>
      ) : (
        dash
      ),
    },
    {
      label: t('lead.fields.companySize'),
      value:
        lead.companySize && tt.has(`companySize.${lead.companySize}`)
          ? tt(`companySize.${lead.companySize}`)
          : (lead.companySize ?? dash),
    },
    {
      label: t('lead.fields.supplierCount'),
      value:
        lead.supplierCount && tt.has(`supplierCount.${lead.supplierCount}`)
          ? tt(`supplierCount.${lead.supplierCount}`)
          : (lead.supplierCount ?? dash),
    },
    {
      label: t('lead.fields.products'),
      value: products.length ? (
        <span className="flex flex-wrap gap-1.5">
          {products.map((p) => (
            <Badge key={p}>{PRODUCT_KEYS.has(p) ? tt(`products.${p}`) : p}</Badge>
          ))}
        </span>
      ) : (
        dash
      ),
    },
  ]

  const attribution = [
    { label: t('lead.attribution.partner'), value: <PartnerBadge partner={lead.partner} /> },
    {
      label: t('lead.attribution.source'),
      value: lead.source ? (
        <span className="inline-flex items-center gap-1.5 font-mono text-[12px]">
          {lead.source === 'console_upgrade' ? <Smartphone className="size-3.5 text-subtle" aria-hidden /> : null}
          {lead.source}
        </span>
      ) : (
        dash
      ),
    },
    { label: t('lead.attribution.locale'), value: lead.locale === 'en' ? 'English' : lead.locale ? '简体中文' : dash },
    {
      label: t('lead.attribution.consent'),
      value: lead.consent ? (
        <span className="inline-flex items-center gap-1.5 text-success">
          <CheckCircle2 className="size-3.5" aria-hidden />
          {t('common.yes')}
        </span>
      ) : (
        <span className="inline-flex items-center gap-1.5 text-danger">
          <XCircle className="size-3.5" aria-hidden />
          {t('common.no')}
        </span>
      ),
    },
    {
      label: t('lead.attribution.received'),
      value: (
        <span className="tabular-nums">
          {format.dateTime(lead.createdAt, { dateStyle: 'medium', timeStyle: 'short' })}
        </span>
      ),
    },
    {
      label: t('lead.attribution.updated'),
      value: <span className="tabular-nums">{format.relativeTime(lead.updatedAt, now)}</span>,
    },
  ]

  return (
    <div className="flex flex-col gap-5">
      <PartnerBanner scope={scope} />
      <PageHeader
        back={{ href: '/admin/leads', label: t('lead.back') }}
        eyebrow={t(`kind.${kind}`)}
        title={lead.company}
        description={`${lead.name}${lead.role ? ` · ${lead.role}` : ''}`}
        className="mb-1"
        actions={<LeadStatusSelect id={lead.id} status={lead.status} className="w-52" />}
      />

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-5">
          <Card title={t('lead.details')}>
            <DefinitionList items={details} />
          </Card>

          <Card title={t('lead.fields.message')}>
            {lead.message ? (
              <p className="whitespace-pre-wrap text-fg">{lead.message}</p>
            ) : (
              <p className="text-muted">{t('lead.noMessage')}</p>
            )}
          </Card>

          <Card title={t('lead.notes.title')}>
            <div className="flex flex-col gap-4">
              {notes.length ? (
                <ol className="flex flex-col gap-3">
                  {notes.map((n, i) => {
                    const at = n.at ? new Date(n.at) : null
                    return (
                      <li key={`${n.at}-${i}`} className="flex gap-3">
                        <Avatar name={n.by || '?'} size="sm" />
                        <div className="min-w-0 flex-1 rounded-control border border-border bg-surface-2/50 px-3 py-2">
                          <p className="flex flex-wrap items-baseline gap-x-2 text-label text-subtle">
                            <span className="font-medium text-muted">{n.by || t('lead.notes.legacy')}</span>
                            {at && !Number.isNaN(at.getTime()) ? (
                              <time dateTime={at.toISOString()} className="tabular-nums">
                                {format.dateTime(at, { dateStyle: 'medium', timeStyle: 'short' })}
                              </time>
                            ) : null}
                          </p>
                          <p className="mt-0.5 text-sm whitespace-pre-wrap text-fg">{n.text}</p>
                        </div>
                      </li>
                    )
                  })}
                </ol>
              ) : (
                <p className="text-caption text-muted">{t('lead.notes.empty')}</p>
              )}
              <LeadNoteForm id={lead.id} />
            </div>
          </Card>

          <Card title={t('lead.timeline.title')}>
            {timeline.length ? (
              <ActivityFeed items={timeline} now={now} locale={locale} showTenant={false} dense />
            ) : (
              <p className="text-caption text-muted">{t('lead.timeline.empty')}</p>
            )}
          </Card>
        </div>

        <aside className="flex flex-col gap-5 lg:sticky lg:top-6">
          {tenant ? (
            <Card title={t('lead.provision.provisioned')}>
              <div className="flex flex-col gap-4">
                <Link href={`/admin/tenants/${tenant.id}`} className="group flex items-start gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-control border border-border bg-surface-2 text-muted">
                    <Building2 className="size-4" aria-hidden />
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="flex items-center gap-1 truncate font-medium text-fg group-hover:underline">
                      {pick(locale, tenant.name, tenant.nameZh)}
                      <ArrowUpRight className="size-3.5 text-subtle" aria-hidden />
                    </span>
                    <span className="font-mono text-[12px] text-subtle">{tenant.slug}</span>
                  </span>
                </Link>
                <TrialBadge plan={tenant.plan} trialEndsAt={tenant.trialEndsAt} now={now} />
                <div className="flex flex-wrap gap-2">
                  <ButtonLink href={`/admin/tenants/${tenant.id}`} variant="secondary" size="sm">
                    {t('lead.provision.openTenant')}
                  </ButtonLink>
                  {lead.kind !== 'full_platform' || lead.source !== 'console_upgrade' ? (
                    <ReissueInviteButton leadId={lead.id} />
                  ) : null}
                </div>
              </div>
            </Card>
          ) : (
            <Card
              title={t('lead.provision.title')}
              description={t('lead.provision.description', { email: lead.email })}
            >
              <div className="flex flex-col gap-3">
                <p className="text-caption text-muted tabular-nums">{t('lead.provision.limits')}</p>
                <ProvisionWorkspaceButton leadId={lead.id} email={lead.email} />
              </div>
            </Card>
          )}

          <Card title={t('lead.owner.title')}>
            <LeadOwnerSelect
              id={lead.id}
              owner={lead.owner}
              staff={staff.map((s) => ({ email: s.email, name: s.name }))}
              meEmail={user.email}
            />
          </Card>

          <Card title={t('lead.attribution.title')}>
            <DefinitionList items={attribution} className="sm:grid-cols-[minmax(0,110px)_minmax(0,1fr)]" />
          </Card>
        </aside>
      </div>
    </div>
  )
}
