import { getLocale, getTranslations } from 'next-intl/server'
import { redirect } from 'next/navigation'
import { Download, Factory, Info, Truck } from 'lucide-react'
import {
  Badge,
  buttonClasses,
  Card,
  EmptyState,
  Mono,
  PageHeader,
  Stat,
  StatusBadge,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
  TableCard,
} from '@/components/ui'
import { pick } from '@/lib/i18n-text'
import { CopilotPromo } from '@/components/copilot/copilot-promo'
import { requireTenant } from '@/server/auth/session'
import { can } from '@/server/auth/rbac'
import { cbamOverview } from '@/server/services/cbam'
import { APP_TIME_ZONE } from '@/lib/datetime'

export default async function CbamPage() {
  const ctx = await requireTenant()
  if (!can(ctx, 'compliance.view')) redirect('/console')
  const [t, tc, locale] = await Promise.all([getTranslations('passports.cbam'), getTranslations('common'), getLocale()])
  const { rows, precursors } = await cbamOverview(ctx.tenantId)

  const n = (v: number | null, digits = 3) =>
    v === null
      ? '—'
      : new Intl.NumberFormat(locale, {
          maximumFractionDigits: digits,
          minimumFractionDigits: Math.min(2, digits),
        }).format(v)
  const exported = rows.filter((r) => r.fromPassports)
  const totalT = exported.reduce((s, r) => s + r.tonnes, 0)
  const totalE = exported.reduce((s, r) => s + (r.totalEmbedded ?? 0), 0)
  const outstanding = precursors.filter((p) => p.status !== 'accepted').length

  return (
    <div>
      <PageHeader
        eyebrow={t('eyebrow')}
        title={t('title')}
        description={t('description')}
        actions={
          <a href="/api/cbam/export" download className={buttonClasses({ variant: 'primary' })}>
            <Download aria-hidden className="size-4" />
            {t('export')}
          </a>
        }
      />

      <CopilotPromo />

      <div className="mb-6 flex gap-3 rounded-card border border-info/30 bg-info-soft px-4 py-3 text-caption">
        <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-info" />
        <div className="grid gap-1 text-fg">
          <p className="font-medium">{t('period.title')}</p>
          <p className="text-muted">{t('period.body')}</p>
        </div>
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Card>
          <Stat
            label={t('stats.tonnes')}
            value={`${n(totalT, 1)} t`}
            hint={t('stats.tonnesHint', { count: exported.reduce((s, r) => s + r.passports, 0) })}
          />
        </Card>
        <Card>
          <Stat label={t('stats.embedded')} value={`${n(totalE, 1)} t CO₂e`} hint={t('stats.embeddedHint')} />
        </Card>
        <Card>
          <Stat
            label={t('stats.precursors')}
            value={String(outstanding)}
            hint={t('stats.precursorsHint', { total: precursors.length })}
          />
        </Card>
      </div>

      <TableCard title={t('table.title')} description={t('table.description')}>
        {rows.length === 0 ? (
          <EmptyState icon={Factory} title={t('table.empty')} description={t('table.emptyHint')} />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <THead>
                <TR>
                  <TH>{t('table.goods')}</TH>
                  <TH>{t('table.installation')}</TH>
                  <TH numeric>{t('table.direct')}</TH>
                  <TH numeric>{t('table.indirect')}</TH>
                  <TH numeric>{t('table.precursor')}</TH>
                  <TH numeric>{t('table.tonnes')}</TH>
                  <TH numeric>{t('table.total')}</TH>
                  <TH>{t('table.basis')}</TH>
                </TR>
              </THead>
              <TBody>
                {rows.map((r) => (
                  <TR key={`${r.productId}-${r.installationId ?? 'none'}`}>
                    <TD>
                      <div className="text-fg">{pick(locale, r.productName, r.productNameZh)}</div>
                      <div className="text-label text-subtle">
                        {r.cnCode ? `CN ${r.cnCode} · ` : ''}
                        {tc(`routes.${r.route}`)}
                      </div>
                    </TD>
                    <TD>
                      {r.installationId ? <Mono>{r.installationId}</Mono> : <span className="text-subtle">—</span>}
                      {r.installationName ? (
                        <div className="text-label text-subtle">
                          {pick(locale, r.installationName, r.installationNameZh)}
                        </div>
                      ) : null}
                    </TD>
                    <TD numeric>{n(r.seeDirect)}</TD>
                    <TD numeric>{n(r.seeIndirect)}</TD>
                    <TD numeric>{n(r.seePrecursor)}</TD>
                    <TD numeric>
                      {n(r.tonnes, 1)}
                      <div className="text-label text-subtle">{t('table.passports', { count: r.passports })}</div>
                    </TD>
                    <TD numeric className="font-medium">
                      {r.fromPassports ? n(r.totalEmbedded, 1) : '—'}
                    </TD>
                    <TD>
                      {r.valueBasis ? (
                        <Badge
                          tone={r.valueBasis === 'actual' ? 'success' : r.valueBasis === 'default' ? 'warning' : 'info'}
                        >
                          {t(`basis.${r.valueBasis}`)}
                        </Badge>
                      ) : (
                        <span className="text-subtle">—</span>
                      )}
                      {!r.fromPassports ? (
                        <div className="mt-1 text-label text-subtle">{t('table.modelOnly')}</div>
                      ) : null}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
        )}
      </TableCard>

      <p className="mt-3 text-label text-subtle">{t('templateNote')}</p>

      <div className="mt-8">
        <TableCard title={t('precursors.title')} description={t('precursors.description')}>
          {precursors.length === 0 ? (
            <EmptyState icon={Truck} title={t('precursors.empty')} />
          ) : (
            <Table>
              <THead>
                <TR>
                  <TH>{t('precursors.supplier')}</TH>
                  <TH>{t('precursors.request')}</TH>
                  <TH>{tc('labels.status')}</TH>
                  <TH>{tc('labels.dueDate')}</TH>
                </TR>
              </THead>
              <TBody>
                {precursors.map((p, i) => (
                  <TR key={`${p.partyId ?? 'x'}-${i}`}>
                    <TD>
                      <div className="text-fg">{pick(locale, p.partyName, p.partyNameZh)}</div>
                      {p.country ? <div className="text-label text-subtle">{p.country}</div> : null}
                    </TD>
                    <TD className="text-muted">
                      {p.taskTitle ? pick(locale, p.taskTitle, p.taskTitleZh) : t('precursors.notRequested')}
                    </TD>
                    <TD>
                      {p.status === 'not_requested' ? (
                        <Badge tone="warning">{t('precursors.notRequestedBadge')}</Badge>
                      ) : (
                        <StatusBadge status={p.status} />
                      )}
                    </TD>
                    <TD className="text-muted tabular-nums">
                      {p.dueAt
                        ? new Intl.DateTimeFormat(locale, {
                            timeZone: APP_TIME_ZONE,
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric',
                          }).format(p.dueAt)
                        : '—'}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </TableCard>
      </div>
    </div>
  )
}
