import { getLocale, getTranslations } from 'next-intl/server'
import { FilterX, Link2, Lock, ScrollText, ShieldAlert, ShieldCheck } from 'lucide-react'
import {
  Avatar,
  Badge,
  Button,
  ButtonLink,
  Card,
  EmptyState,
  Mono,
  PageHeader,
  Select,
  Stat,
  Table,
  TableCard,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from '@/components/ui'
import { can } from '@/server/auth/rbac'
import { requireTenant } from '@/server/auth/session'
import { auditFacets, listAuditEvents, verifyAuditChain } from '@/server/services/audit'
import { APP_TIME_ZONE } from '@/lib/datetime'
import { pick } from '@/lib/i18n-text'
import { auditActionLabel, humaniseAuditAction } from '@/domain/audit-actions'
import { ROLE_BY_KEY } from '@/domain/roles'
import type { RoleKey } from '@/server/db/schema'

export async function generateMetadata() {
  const t = await getTranslations('audit')
  return { title: t('title') }
}

type SP = { action?: string; entity?: string }

const DETAIL_KEYS = [
  'upi',
  'name',
  'code',
  'email',
  'role',
  'attributeKey',
  'batchRef',
  'reference',
  'slug',
  'to',
] as const

/** The first meaningful detail of an entry, by `DETAIL_KEYS` priority. */
function summarise(data: Record<string, unknown> | null): { key: (typeof DETAIL_KEYS)[number]; value: string } | null {
  if (!data) return null
  for (const key of DETAIL_KEYS) {
    const v = data[key]
    if (typeof v === 'string' && v) return { key, value: v }
    if (typeof v === 'number') return { key, value: String(v) }
  }
  return null
}

function isRoleKey(v: string): v is RoleKey {
  return Object.hasOwn(ROLE_BY_KEY, v)
}

export default async function AuditPage({ searchParams }: { searchParams: Promise<SP> }) {
  const ctx = await requireTenant()
  const [t, tc, tAdmin, locale] = await Promise.all([
    getTranslations('audit'),
    getTranslations('common'),
    getTranslations('admin'),
    getLocale(),
  ])

  if (!can(ctx, 'audit.read')) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader eyebrow={t('eyebrow')} title={t('title')} />
        <EmptyState icon={Lock} title={t('forbidden.title')} description={t('forbidden.description')} />
      </div>
    )
  }

  const sp = await searchParams
  const facets = await auditFacets(ctx.tenantId)
  const action = facets.actions.some((a) => a.value === sp.action) ? sp.action : undefined
  const entity = facets.entities.some((e) => e.value === sp.entity) ? sp.entity : undefined
  const filtered = Boolean(action || entity)
  const [rows, chain] = await Promise.all([
    listAuditEvents(ctx.tenantId, { action, entityType: entity, limit: 200 }),
    verifyAuditChain(ctx.tenantId),
  ])

  const fmt = new Intl.DateTimeFormat(locale, { timeZone: APP_TIME_ZONE, dateStyle: 'medium', timeStyle: 'short' })
  const fmtFull = new Intl.DateTimeFormat(locale, { timeZone: APP_TIME_ZONE, dateStyle: 'medium', timeStyle: 'medium' })
  const actionLabel = (a: string) => auditActionLabel(t, a, { capitalise: true })
  // Enum-like detail values render with their existing labels, never as raw keys.
  const detailLabel = (d: NonNullable<ReturnType<typeof summarise>>): string => {
    const v = d.value
    if (d.key === 'role' && isRoleKey(v)) return pick(locale, ROLE_BY_KEY[v].label, ROLE_BY_KEY[v].labelZh)
    if (d.key === 'to') {
      if (tc.has(`status.${v}`)) return tc(`status.${v}`)
      if (tAdmin.has(`plan.${v}`)) return tAdmin(`plan.${v}`)
    }
    return v
  }
  const entityLabel = (e: string) => {
    if (t.has(`entity.${e}`)) return t(`entity.${e}`)
    const text = humaniseAuditAction(e)
    return text.charAt(0).toUpperCase() + text.slice(1)
  }
  const last = rows[0] && !filtered ? rows[0] : null
  const selfHref = filtered
    ? `/console/audit?${new URLSearchParams({ ...(action ? { action } : {}), ...(entity ? { entity } : {}) }).toString()}`
    : '/console/audit'

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow={t('eyebrow')} title={t('title')} description={t('description')} />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card
          className="lg:col-span-2"
          title={t('chain.title')}
          description={t('chain.algorithm')}
          actions={
            <ButtonLink href={selfHref} variant="secondary" size="sm" prefetch={false}>
              <ShieldCheck className="size-4" aria-hidden />
              {t('chain.verifyAgain')}
            </ButtonLink>
          }
        >
          {chain.ok ? (
            <div className="flex items-start gap-4">
              <span className="mt-0.5 grid size-10 shrink-0 place-items-center rounded-full bg-success-soft text-success">
                <ShieldCheck className="size-5" aria-hidden />
              </span>
              <div className="flex min-w-0 flex-col gap-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="success" dot>
                    ✓ {t('chain.intact')}
                  </Badge>
                  <span className="text-caption text-muted">
                    {t('chain.checkedAt', { time: fmtFull.format(new Date()) })}
                  </span>
                </div>
                <p className="text-sm text-muted">{t('chain.intactDetail', { count: chain.count })}</p>
                {chain.count > 0 ? (
                  <p className="flex min-w-0 items-center gap-2 text-caption text-subtle">
                    <Link2 className="size-3.5 shrink-0" aria-hidden />
                    <span className="shrink-0">{t('chain.lastHash')}</span>
                    <span className="min-w-0 truncate">
                      <Mono copy>{chain.lastHash}</Mono>
                    </span>
                  </p>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-4" role="alert">
              <span className="mt-0.5 grid size-10 shrink-0 place-items-center rounded-full bg-danger-soft text-danger">
                <ShieldAlert className="size-5" aria-hidden />
              </span>
              <div className="flex min-w-0 flex-col gap-1.5">
                <Badge tone="danger" dot>
                  ✗ {t('chain.broken')}
                </Badge>
                <p className="text-sm text-fg">
                  {t('chain.brokenDetail', { id: chain.brokenAtId, time: fmtFull.format(chain.brokenAt) })}
                </p>
                <p className="text-caption text-muted">{t(`chain.reason.${chain.reason}`)}</p>
              </div>
            </div>
          )}
        </Card>

        <Card>
          <div className="flex flex-col gap-5">
            <Stat
              label={t('stats.events')}
              value={facets.totals.total.toLocaleString(locale)}
              hint={t('stats.eventsHint', { count: facets.totals.last24h })}
            />
            <Stat
              label={t('stats.actors')}
              value={facets.totals.actors.toLocaleString(locale)}
              hint={t('stats.actorsHint')}
            />
            <Stat
              label={t('stats.lastEvent')}
              value={<span className="text-base">{last ? fmt.format(last.createdAt) : '—'}</span>}
              hint={last ? actionLabel(last.action) : t('stats.lastEventNone')}
            />
          </div>
        </Card>
      </div>

      <TableCard
        title={
          filtered ? t('filters.showingFiltered', { count: rows.length }) : t('filters.showing', { count: rows.length })
        }
        toolbar={
          <form method="get" action="/console/audit" className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-label text-subtle">
              {t('filters.action')}
              <Select name="action" defaultValue={action ?? ''} className="min-w-44">
                <option value="">{t('filters.all')}</option>
                {facets.actions.map((a) => (
                  <option key={a.value} value={a.value}>
                    {actionLabel(a.value)} ({a.count})
                  </option>
                ))}
              </Select>
            </label>
            <label className="flex flex-col gap-1 text-label text-subtle">
              {t('filters.entity')}
              <Select name="entity" defaultValue={entity ?? ''} className="min-w-40">
                <option value="">{t('filters.all')}</option>
                {facets.entities.map((e) => (
                  <option key={e.value} value={e.value}>
                    {entityLabel(e.value)} ({e.count})
                  </option>
                ))}
              </Select>
            </label>
            <Button type="submit" variant="secondary" size="sm" className="h-9">
              {t('filters.apply')}
            </Button>
            {filtered ? (
              <ButtonLink href="/console/audit" variant="ghost" size="sm" className="h-9">
                <FilterX className="size-4" aria-hidden />
                {t('filters.reset')}
              </ButtonLink>
            ) : null}
          </form>
        }
      >
        {rows.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={ScrollText}
              title={filtered ? t('empty.filteredTitle') : t('empty.title')}
              description={filtered ? t('empty.filteredDescription') : t('empty.description')}
            />
          </div>
        ) : (
          <Table>
            <THead>
              <TR>
                <TH>{t('columns.time')}</TH>
                <TH>{t('columns.actor')}</TH>
                <TH>{t('columns.action')}</TH>
                <TH>{t('columns.entity')}</TH>
                <TH>{t('columns.details')}</TH>
                <TH>{t('columns.hash')}</TH>
              </TR>
            </THead>
            <TBody>
              {rows.map((r) => {
                const broken = !chain.ok && r.id >= chain.brokenAtId
                const summary = summarise(r.data)
                const detail = summary ? detailLabel(summary) : ''
                return (
                  <TR key={r.id} className={broken ? 'bg-danger-soft' : undefined}>
                    <TD className="whitespace-nowrap text-muted tabular-nums">
                      <time dateTime={r.createdAt.toISOString()} title={fmtFull.format(r.createdAt)}>
                        {fmt.format(r.createdAt)}
                      </time>
                    </TD>
                    <TD>
                      <span className="flex min-w-0 items-center gap-2">
                        <Avatar name={r.actorName ?? t('system')} size="sm" />
                        <span className="truncate" title={r.actorEmail ?? undefined}>
                          {r.actorName ?? t('system')}
                        </span>
                      </span>
                    </TD>
                    <TD className="font-medium whitespace-nowrap">{actionLabel(r.action)}</TD>
                    <TD>
                      <span className="flex flex-col gap-0.5">
                        <span className="text-sm">{entityLabel(r.entityType)}</span>
                        {r.entityId ? (
                          <span className="text-caption text-subtle" title={r.entityId}>
                            <Mono>{r.entityId.length > 12 ? `${r.entityId.slice(0, 8)}…` : r.entityId}</Mono>
                          </span>
                        ) : null}
                      </span>
                    </TD>
                    <TD className="max-w-64 truncate text-muted" title={detail || undefined}>
                      {detail || '—'}
                    </TD>
                    <TD className="whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5" title={r.hash}>
                        {broken ? (
                          <ShieldAlert className="size-3.5 text-danger" aria-label={t('chain.broken')} />
                        ) : null}
                        <Mono>{`${r.hash.slice(0, 10)}…`}</Mono>
                      </span>
                    </TD>
                  </TR>
                )
              })}
            </TBody>
          </Table>
        )}
      </TableCard>
    </div>
  )
}
