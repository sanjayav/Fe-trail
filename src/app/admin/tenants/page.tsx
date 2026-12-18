import Link from 'next/link'
import { getFormatter, getLocale, getTranslations } from 'next-intl/server'
import { Building2 } from 'lucide-react'
import { EmptyState, PageHeader, TBody, TD, TH, THead, TR, Table, TableCard } from '@/components/ui'
import { requirePlatform } from '@/server/auth/session'
import { listTenants, scopeOf } from '@/server/services/admin'
import { PartnerBadge, PartnerBanner, TrialBadge } from '../_components/admin-ui'

export default async function TenantsPage() {
  const user = await requirePlatform()
  const scope = scopeOf(user)
  const [t, format, locale, rows] = await Promise.all([
    getTranslations('admin'),
    getFormatter(),
    getLocale(),
    listTenants(user),
  ])
  const now = Date.now()

  return (
    <div className="flex flex-col gap-5">
      <PartnerBanner scope={scope} />
      <PageHeader
        eyebrow={t('tenants.eyebrow')}
        title={t('tenants.title')}
        description={t('tenants.description')}
        className="mb-1"
      />

      {rows.length === 0 ? (
        <EmptyState icon={Building2} title={t('tenants.empty.title')} description={t('tenants.empty.description')} />
      ) : (
        <TableCard footer={t('tenants.count', { count: rows.length })}>
          <Table>
            <THead>
              <TR className="hover:bg-transparent">
                <TH>{t('tenants.columns.name')}</TH>
                <TH>{t('tenants.columns.plan')}</TH>
                <TH>{t('tenants.columns.partner')}</TH>
                <TH>{t('tenants.columns.trialEnds')}</TH>
                <TH numeric>{t('tenants.columns.users')}</TH>
                <TH numeric>{t('tenants.columns.products')}</TH>
                <TH numeric>{t('tenants.columns.passports')}</TH>
                <TH numeric>{t('tenants.columns.suppliers')}</TH>
                <TH numeric>{t('tenants.columns.lastActivity')}</TH>
              </TR>
            </THead>
            <TBody>
              {rows.map((r) => {
                const primary = locale === 'zh-CN' && r.nameZh ? r.nameZh : r.name
                const secondary = locale === 'zh-CN' ? (r.nameZh ? r.name : null) : r.nameZh
                return (
                  <TR key={r.id}>
                    <TD className="max-w-[280px]">
                      <Link
                        href={`/admin/tenants/${r.id}`}
                        className="block truncate font-medium text-fg hover:underline"
                      >
                        {primary}
                      </Link>
                      <p className="truncate text-caption text-muted">
                        {secondary ? `${secondary} · ` : ''}
                        <span className="font-mono text-[12px] text-subtle">{r.slug}</span>
                      </p>
                    </TD>
                    <TD className="text-muted">
                      <span className="block">{t(`plan.${r.plan === 'full' ? 'full' : 'trial'}`)}</span>
                      <span className="text-label text-subtle">{t(`workspaceKind.${r.kind}`)}</span>
                    </TD>
                    <TD>
                      <PartnerBadge partner={r.partner} />
                    </TD>
                    <TD>
                      <div className="flex flex-col items-start gap-1">
                        <TrialBadge plan={r.plan} trialEndsAt={r.trialEndsAt} now={now} />
                        {r.plan !== 'full' && r.trialEndsAt ? (
                          <span className="text-label text-subtle tabular-nums">
                            {format.dateTime(r.trialEndsAt, { dateStyle: 'medium' })}
                          </span>
                        ) : null}
                      </div>
                    </TD>
                    <TD numeric>{r.users}</TD>
                    <TD numeric>
                      {r.products}
                      {r.limits ? <span className="text-subtle"> / {r.limits.products}</span> : null}
                    </TD>
                    <TD numeric>
                      {t('tenants.passportsCell', { published: r.passportsPublished, total: r.passportsTotal })}
                    </TD>
                    <TD numeric>
                      {r.suppliers}
                      {r.limits ? <span className="text-subtle"> / {r.limits.suppliers}</span> : null}
                    </TD>
                    <TD numeric className="whitespace-nowrap text-muted">
                      {r.lastActivity ? (
                        <time
                          dateTime={r.lastActivity.toISOString()}
                          title={format.dateTime(r.lastActivity, { dateStyle: 'medium', timeStyle: 'short' })}
                        >
                          {format.relativeTime(r.lastActivity, now)}
                        </time>
                      ) : (
                        t('common.never')
                      )}
                    </TD>
                  </TR>
                )
              })}
            </TBody>
          </Table>
        </TableCard>
      )}
    </div>
  )
}
