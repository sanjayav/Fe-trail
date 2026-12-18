import Link from 'next/link'
import { getLocale, getTranslations } from 'next-intl/server'
import { AlertTriangle, ArrowRight, Inbox, Network, Sparkles } from 'lucide-react'
import { ButtonLink, Card, EmptyState, Mono, PageHeader, Stat, StatusBadge } from '@/components/ui'
import { ATTRIBUTE_BY_KEY } from '@/domain/datasets'
import { pick } from '@/lib/i18n-text'
import { requirePortal } from '@/server/auth/session'
import { getPartyCard, portalSummary } from '@/server/services/tasks'
import { DueDate, OwnerKindBadge, SubjectLabel } from '@/app/console/tasks/_components/flow-ui'

export async function generateMetadata() {
  const t = await getTranslations('portal')
  return { title: t('home.title') }
}

export default async function PortalHome() {
  const ctx = await requirePortal()
  const t = await getTranslations('portal')
  const locale = await getLocale()
  const scope = { tenantId: ctx.tenantId, userId: ctx.userId, partyId: ctx.membership.partyId }
  const [summary, party] = await Promise.all([
    portalSummary(scope),
    ctx.membership.partyId ? getPartyCard(ctx.tenantId, ctx.membership.partyId) : Promise.resolve(null),
  ])
  const org = pick(locale, ctx.tenant.name, ctx.tenant.nameZh)
  const company = party ? pick(locale, party.name, party.nameZh) : ctx.name
  const firstName = ctx.name.split(/\s+/)[0] ?? ctx.name

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        eyebrow={t('eyebrow')}
        title={t('home.greeting', { name: firstName })}
        description={t('home.description', { org })}
      />

      <section className="relative overflow-hidden card-surface steel-texture p-6 sm:p-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <p className="eyebrow">{t('home.yourCompany')}</p>
            <h2 className="mt-2 display-sm text-fg">{company}</h2>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {party ? <OwnerKindBadge kind={party.ownerKind} /> : null}
              {party ? <span className="text-caption text-muted">{t('home.tier', { tier: party.tier })}</span> : null}
              {party?.parent ? (
                <span className="text-caption text-muted">
                  · {t('home.supplies', { name: pick(locale, party.parent.name, party.parent.nameZh) })}
                </span>
              ) : (
                <span className="text-caption text-muted">· {t('home.supplies', { name: org })}</span>
              )}
            </div>
            {party?.bpnl || party?.uscc ? (
              <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-caption">
                {party.bpnl ? (
                  <div className="flex items-center gap-2">
                    <dt className="text-subtle">BPNL</dt>
                    <dd>
                      <Mono copy>{party.bpnl}</Mono>
                    </dd>
                  </div>
                ) : null}
                {party.uscc ? (
                  <div className="flex items-center gap-2">
                    <dt className="text-subtle">{t('home.uscc')}</dt>
                    <dd>
                      <Mono copy>{party.uscc}</Mono>
                    </dd>
                  </div>
                ) : null}
              </dl>
            ) : null}
          </div>
          <ButtonLink href="/portal/tasks" className="self-start sm:self-auto">
            {t('home.openTasks')}
            <ArrowRight aria-hidden />
          </ButtonLink>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label={t('home.stats.open')} value={summary.open.length} hint={t('home.stats.openHint')} />
        <Stat
          label={t('home.stats.overdue')}
          value={summary.overdue.length}
          hint={
            summary.overdue.length ? (
              <span className="inline-flex items-center gap-1 text-warning">
                <AlertTriangle className="size-3.5" aria-hidden />
                {t('home.stats.overdueHint')}
              </span>
            ) : (
              t('home.stats.onTrack')
            )
          }
        />
        <Stat label={t('home.stats.submitted')} value={summary.recent.length} hint={t('home.stats.submittedHint')} />
        <Stat
          label={t('home.stats.subSuppliers')}
          value={summary.subCount}
          hint={
            <Link href="/portal/sub-suppliers" className="inline-flex items-center gap-1 hover:text-accent">
              <Network className="size-3.5" aria-hidden />
              {t('home.stats.manage')}
            </Link>
          }
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card title={t('home.needs', { org })} description={t('home.needsHint')} padded={false}>
          {summary.open.length === 0 ? (
            <div className="p-6">
              <EmptyState icon={Sparkles} title={t('home.allDone')} description={t('home.allDoneHint', { org })} />
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {summary.open.slice(0, 8).map((i) => {
                const labels = i.task.attributeKeys
                  .map((k) => ATTRIBUTE_BY_KEY[k])
                  .filter((a) => !!a)
                  .map((a) => pick(locale, a.label, a.labelZh))
                return (
                  <li key={i.task.id}>
                    <Link
                      href={`/portal/tasks/${i.task.id}`}
                      className="group flex items-start gap-4 px-5 py-4 hover:bg-surface-2/60"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate font-medium text-fg group-hover:text-accent">
                            {pick(locale, i.task.title, i.task.titleZh)}
                          </p>
                          <StatusBadge status={i.task.status} />
                        </div>
                        <p className="mt-1 line-clamp-1 text-caption text-muted">{labels.join(' · ')}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-3 text-caption">
                          <SubjectLabel subject={i.subject} locale={locale} />
                          <DueDate due={i.task.dueAt} open locale={locale} />
                        </div>
                      </div>
                      <ArrowRight className="mt-1 size-4 shrink-0 text-subtle group-hover:text-accent" aria-hidden />
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>

        <Card title={t('home.recent')}>
          {summary.recent.length === 0 ? (
            <EmptyState icon={Inbox} title={t('home.noRecent')} />
          ) : (
            <ul className="flex flex-col gap-3">
              {summary.recent.map((i) => (
                <li key={i.task.id} className="flex items-center justify-between gap-3">
                  <Link
                    href={`/portal/tasks/${i.task.id}`}
                    className="min-w-0 truncate text-sm text-fg hover:text-accent"
                  >
                    {pick(locale, i.task.title, i.task.titleZh)}
                  </Link>
                  <StatusBadge status={i.task.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}
