import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getFormatter, getLocale, getTranslations } from 'next-intl/server'
import { Info } from 'lucide-react'
import {
  Avatar,
  Badge,
  Card,
  Mono,
  PageHeader,
  Progress,
  StatusBadge,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
  TableCard,
  type Tone,
} from '@/components/ui'
import { pick } from '@/lib/i18n-text'
import { auditActionLabel } from '@/domain/audit-actions'
import { requirePlatform } from '@/server/auth/session'
import { getTenant } from '@/server/services/admin'
import { ActivityFeed, DefinitionList, PartnerBadge, PartnerBanner, TrialBadge } from '../../_components/admin-ui'
import { TenantActions } from '../../_components/client'

function meterTone(used: number, limit: number): Tone {
  if (used >= limit) return 'danger'
  if (used / limit >= 0.8) return 'warning'
  return 'neutral'
}

export default async function TenantDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const user = await requirePlatform()
  const data = await getTenant(user, id)
  if (!data) notFound()
  const { tenant, members, audit, events, leads, products, supplierStats, scope } = data

  const [t, format, locale, tRoles, tAudit] = await Promise.all([
    getTranslations('admin'),
    getFormatter(),
    getLocale(),
    getTranslations('common'),
    getTranslations('audit'),
  ])
  const now = Date.now()
  const regions = new Intl.DisplayNames([locale], { type: 'region' })
  const title = pick(locale, tenant.name, tenant.nameZh)
  const altName = locale === 'zh-CN' ? (tenant.nameZh ? tenant.name : null) : tenant.nameZh
  const isTrial = tenant.plan !== 'full'
  const dash = <span className="text-subtle">—</span>
  const roleLabel = (r: string) => (tRoles.has(`roles.${r}`) ? tRoles(`roles.${r}`) : r.replace(/_/g, ' '))

  const meters = [
    { key: 'products', used: tenant.products, limit: tenant.limits?.products ?? null },
    { key: 'passports', used: tenant.passportsPublished, limit: tenant.limits?.passports ?? null },
    { key: 'suppliers', used: tenant.suppliers, limit: tenant.limits?.suppliers ?? null },
    { key: 'users', used: tenant.users, limit: null },
  ] as const

  const info = [
    { label: t('tenant.info.slug'), value: <Mono>{tenant.slug}</Mono> },
    { label: t('tenant.info.uscc'), value: tenant.uscc ? <Mono copy>{tenant.uscc}</Mono> : dash },
    { label: t('tenant.info.bpnl'), value: tenant.bpnl ? <Mono copy>{tenant.bpnl}</Mono> : dash },
    {
      label: t('tenant.info.country'),
      value: `${regions.of(tenant.country) ?? tenant.country}${tenant.city ? ` · ${tenant.city}` : ''}`,
    },
    { label: t('tenant.info.locale'), value: tenant.defaultLocale === 'en' ? 'English' : '简体中文' },
    { label: t('tenant.info.partner'), value: <PartnerBadge partner={tenant.partner} /> },
    {
      label: t('tenant.info.created'),
      value: <span className="tabular-nums">{format.dateTime(tenant.createdAt, { dateStyle: 'medium' })}</span>,
    },
    {
      label: t('tenant.info.trialEnds'),
      value:
        tenant.trialEndsAt && isTrial ? (
          <span className="tabular-nums">{format.dateTime(tenant.trialEndsAt, { dateStyle: 'medium' })}</span>
        ) : (
          dash
        ),
    },
    {
      label: t('tenant.info.lastActivity'),
      value: tenant.lastActivity ? format.relativeTime(tenant.lastActivity, now) : t('common.never'),
    },
  ]

  return (
    <div className="flex flex-col gap-5">
      <PartnerBanner scope={scope} />
      <PageHeader
        back={{ href: '/admin/tenants', label: t('tenant.back') }}
        eyebrow={t(`plan.${isTrial ? 'trial' : 'full'}`)}
        title={title}
        description={altName ?? undefined}
        className="mb-1"
        meta={
          <>
            <TrialBadge plan={tenant.plan} trialEndsAt={tenant.trialEndsAt} now={now} />
            {tenant.status !== 'active' ? <StatusBadge status={tenant.status} /> : null}
          </>
        }
        actions={<TenantActions tenantId={tenant.id} isTrial={isTrial} canConvert={scope.isOwner} />}
      />

      {isTrial && !scope.isOwner ? (
        <p className="-mt-2 flex items-center gap-1.5 text-caption text-subtle">
          <Info className="size-3.5" aria-hidden />
          {t('tenant.actions.ownerOnly')}
        </p>
      ) : null}

      <Card title={t('tenant.usage')}>
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {meters.map((m) => (
            <li key={m.key} className="flex flex-col gap-2">
              <p className="text-label font-medium text-subtle">{t(`tenant.usageLabels.${m.key}`)}</p>
              <p className="text-[22px] leading-7 text-fg tabular-nums">
                {m.limit != null
                  ? t('tenant.of', { used: m.used, limit: m.limit })
                  : t('tenant.unlimited', { used: m.used })}
              </p>
              {m.limit != null ? (
                <Progress
                  value={m.used}
                  max={m.limit}
                  tone={meterTone(m.used, m.limit)}
                  label={t(`tenant.usageLabels.${m.key}`)}
                />
              ) : (
                <div className="h-1.5" aria-hidden />
              )}
              {m.key === 'suppliers' ? (
                <p className="text-label text-subtle">
                  {t('tenant.supplierProgress', { active: supplierStats.active, invited: supplierStats.invited })}
                </p>
              ) : m.key === 'passports' ? (
                <p className="text-label text-subtle">
                  {t('tenants.passportsCell', { published: tenant.passportsPublished, total: tenant.passportsTotal })}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      </Card>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-5">
          <TableCard title={t('tenant.members')}>
            {members.length ? (
              <Table>
                <THead>
                  <TR className="hover:bg-transparent">
                    <TH>{t('tenant.members')}</TH>
                    <TH>{t('tenant.roles')}</TH>
                    <TH numeric>{t('tenant.lastLogin')}</TH>
                  </TR>
                </THead>
                <TBody>
                  {members.map((m) => (
                    <TR key={m.userId}>
                      <TD>
                        <div className="flex items-center gap-3">
                          <Avatar name={m.name} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate font-medium">{m.name}</p>
                            <p className="truncate text-caption text-muted">{m.email}</p>
                          </div>
                        </div>
                      </TD>
                      <TD>
                        <div className="flex flex-wrap gap-1">
                          {m.roles.length ? (
                            m.roles.map((r) => <Badge key={r}>{roleLabel(r)}</Badge>)
                          ) : (
                            <Badge>{m.kind}</Badge>
                          )}
                        </div>
                      </TD>
                      <TD numeric className="whitespace-nowrap text-muted">
                        {m.lastLoginAt ? format.relativeTime(m.lastLoginAt, now) : t('common.never')}
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            ) : (
              <p className="px-5 py-6 text-caption text-muted">{t('tenant.noMembers')}</p>
            )}
          </TableCard>

          <Card title={t('tenant.audit')} padded={false}>
            {audit.length ? (
              <ol className="divide-y divide-border">
                {audit.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 px-5 py-2.5">
                    <span className="text-fg" title={a.action}>
                      {auditActionLabel(tAudit, a.action, { capitalise: true })}
                    </span>
                    <span className="truncate text-caption text-muted">
                      {a.entityType}
                      {a.actorName ? ` · ${a.actorName}` : ''}
                    </span>
                    <time
                      dateTime={a.createdAt.toISOString()}
                      title={format.dateTime(a.createdAt, { dateStyle: 'medium', timeStyle: 'short' })}
                      className="ml-auto shrink-0 text-label text-subtle tabular-nums"
                    >
                      {format.relativeTime(a.createdAt, now)}
                    </time>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="px-5 py-6 text-caption text-muted">{t('tenant.noAudit')}</p>
            )}
          </Card>

          <Card title={t('tenant.events')}>
            {events.length ? (
              <ActivityFeed items={events} now={now} locale={locale} showTenant={false} dense />
            ) : (
              <p className="text-caption text-muted">{t('activity.empty.title')}</p>
            )}
          </Card>
        </div>

        <aside className="flex flex-col gap-5">
          <Card title={t('tenant.info.title')}>
            <DefinitionList items={info} className="sm:grid-cols-[minmax(0,120px)_minmax(0,1fr)]" />
          </Card>

          <Card title={t('tenant.products')} padded={false}>
            {products.length ? (
              <ul className="divide-y divide-border">
                {products.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 px-5 py-2.5">
                    <span className="truncate text-sm text-fg">{pick(locale, p.name, p.nameZh)}</span>
                    <span className="shrink-0 font-mono text-[12px] text-subtle">{p.gradeEn}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-6 text-caption text-muted">{t('tenant.noProducts')}</p>
            )}
          </Card>

          <Card title={t('tenant.leads')} padded={false}>
            {leads.length ? (
              <ul className="divide-y divide-border">
                {leads.map((l) => (
                  <li key={l.id}>
                    <Link
                      href={`/admin/leads/${l.id}`}
                      className="flex items-center justify-between gap-3 px-5 py-2.5 hover:bg-surface-2/60"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm text-fg">
                          {t(`kind.${l.kind === 'full_platform' ? 'full_platform' : 'trial'}`)}
                        </span>
                        <span className="text-label text-subtle tabular-nums">
                          {format.dateTime(l.createdAt, { dateStyle: 'medium' })}
                        </span>
                      </span>
                      <StatusBadge status={l.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-6 text-caption text-muted">{t('tenant.noLeads')}</p>
            )}
          </Card>
        </aside>
      </div>
    </div>
  )
}
