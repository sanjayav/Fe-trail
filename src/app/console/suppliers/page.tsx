import { getFormatter, getLocale, getTranslations } from 'next-intl/server'
import { Building2, ListTree, Lock, Network, Rows3, Sparkles } from 'lucide-react'
import {
  Badge,
  ButtonLink,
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
import { requireTenant } from '@/server/auth/session'
import { can } from '@/server/auth/rbac'
import { listOnboardingOwners, listSuppliers, TRIAL_MAX_TIER, type SupplierRow } from '@/server/services/suppliers'
import { ViewToggle } from '@/app/console/products/_components/bits'
import { onboardSupplierAction } from './actions'
import { countryFlag } from './_components/flag'
import { PartyName, RoleBadges, StatusPipeline } from './_components/network'
import { OnboardSheet, type OwnerOption } from './_components/onboard-sheet'
import { OwnerCell } from './_components/owner-controls'

export default async function SuppliersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const ctx = await requireTenant()
  const [sp, t, locale, format] = await Promise.all([
    searchParams,
    getTranslations('suppliers'),
    getLocale(),
    getFormatter(),
  ])
  const viewParam = Array.isArray(sp.view) ? sp.view[0] : sp.view
  const view = viewParam === 'table' ? 'table' : 'tree'

  const [rows, owners] = await Promise.all([listSuppliers(ctx.tenantId), listOnboardingOwners(ctx.tenantId)])
  const canInvite = can(ctx, 'supplier.invite')
  const canDelegate = can(ctx, 'supplier.delegate')
  const trial = ctx.tenant.plan === 'trial'
  const limit = trial ? (ctx.tenant.limits?.suppliers ?? null) : null
  const supplierParties = rows.filter((r) => r.kind !== 'customer')
  const atLimit = limit !== null && supplierParties.length >= limit
  const ownerOptions: OwnerOption[] = owners.map((o) => ({
    userId: o.userId,
    name: o.name,
    email: o.email,
    hint: o.steward ? `${t('owner.steward')}${o.hint ? ` · ${o.hint}` : ''}` : o.hint,
  }))
  const parents = supplierParties.map((r) => ({ id: r.id, name: r.name, nameZh: r.nameZh, tier: r.tier }))
  const now = new Date()

  const counts = {
    total: rows.length,
    active: rows.filter((r) => r.status === 'active').length,
    onboarding: rows.filter((r) => r.status === 'invited' || r.status === 'onboarding').length,
    openTasks: rows.reduce((n, r) => n + r.openTasks, 0),
    maxTier: rows.reduce((n, r) => Math.max(n, r.tier), 0),
  }

  const onboard = canInvite ? (
    atLimit ? (
      <ButtonLink href="/console/upgrade" variant="secondary">
        <Sparkles className="size-4" aria-hidden />
        {t('limit.cta')}
      </ButtonLink>
    ) : (
      <OnboardSheet
        action={onboardSupplierAction}
        parents={parents}
        owners={ownerOptions}
        maxTier={trial ? TRIAL_MAX_TIER : null}
      />
    )
  ) : null

  // Tree: roots are tier-1 parties or orphans whose parent isn't visible.
  const ids = new Set(rows.map((r) => r.id))
  const roots = rows.filter((r) => !r.parentPartyId || !ids.has(r.parentPartyId))
  const childrenOf = (id: string) => rows.filter((r) => r.parentPartyId === id)

  const ownerCell = (r: SupplierRow, compact = false) => (
    <OwnerCell
      partyId={r.id}
      partyLabel={r.nameZh && locale === 'zh-CN' ? r.nameZh : r.name}
      owner={r.onboardingOwner}
      owners={ownerOptions}
      canDelegate={canDelegate}
      compact={compact}
    />
  )
  const lastActivity = (d: Date) => (
    <time
      dateTime={d.toISOString()}
      title={format.dateTime(d, { dateStyle: 'medium', timeStyle: 'short' })}
      className="text-xs text-muted"
    >
      {format.relativeTime(d, now)}
    </time>
  )

  function TreeNode({ r, depth }: { r: SupplierRow; depth: number }) {
    const kids = childrenOf(r.id)
    return (
      <li>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-4 py-3 transition-colors hover:bg-surface-2 lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1.3fr)_minmax(0,1.2fr)_minmax(0,1fr)_4rem_6rem]">
          <div className="flex min-w-0 items-center gap-3" style={{ paddingLeft: `${depth * 1.5}rem` }}>
            {depth > 0 ? <span aria-hidden className="bg-border-strong -ml-3 h-px w-3 shrink-0" /> : null}
            <span className="text-lg leading-none" aria-label={r.country} role="img">
              {countryFlag(r.country)}
            </span>
            <PartyName row={r} locale={locale} />
            <Badge tone={r.tier > 1 ? 'accent' : 'neutral'} className="shrink-0">
              {t('tier', { n: r.tier })}
            </Badge>
          </div>
          <div className="hidden lg:block">
            <RoleBadges row={r} max={1} />
          </div>
          <div className="justify-self-end lg:justify-self-start">
            <StatusPipeline status={r.status} />
          </div>
          <div className="hidden min-w-0 lg:block">{ownerCell(r)}</div>
          <div className="hidden text-right text-sm tabular-nums lg:block">
            {r.openTasks > 0 ? <Badge tone="accent">{r.openTasks}</Badge> : <span className="text-subtle">0</span>}
          </div>
          <div className="hidden text-right lg:block">{lastActivity(r.lastActivity)}</div>
        </div>
        {kids.length > 0 ? (
          <ul className="divide-y divide-border border-t border-border bg-surface-2/40">
            {kids.map((k) => (
              <TreeNode key={k.id} r={k} depth={depth + 1} />
            ))}
          </ul>
        ) : null}
      </li>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={t('eyebrow')}
        title={t('title')}
        description={t('description')}
        actions={onboard}
        meta={
          limit !== null ? (
            <span className="text-xs text-muted tabular-nums">
              {t('limit.usage', { used: supplierParties.length, limit })}
            </span>
          ) : undefined
        }
      />

      {canInvite && atLimit ? (
        <div className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-accent/20 bg-accent-soft p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Lock className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
            <div>
              <p className="text-sm font-medium text-fg">{t('limit.title', { limit: limit ?? 0 })}</p>
              <p className="text-sm text-muted">{t('limit.body')}</p>
            </div>
          </div>
          <ButtonLink href="/console/upgrade" size="sm">
            {t('limit.cta')}
          </ButtonLink>
        </div>
      ) : null}

      {rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={Network}
            title={t('empty.title')}
            description={t('empty.body')}
            action={
              canInvite && !atLimit ? (
                <OnboardSheet action={onboardSupplierAction} parents={[]} owners={ownerOptions} />
              ) : undefined
            }
          />
        </Card>
      ) : (
        <>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <dl className="flex flex-wrap gap-x-8 gap-y-3">
              <Summary
                label={t('summary.network')}
                value={counts.total}
                hint={t('summary.tiers', { n: counts.maxTier })}
              />
              <Summary label={t('summary.active')} value={counts.active} />
              <Summary label={t('summary.onboarding')} value={counts.onboarding} />
              <Summary label={t('summary.openTasks')} value={counts.openTasks} />
            </dl>
            <ViewToggle
              items={[
                {
                  href: '/console/suppliers',
                  label: t('view.tree'),
                  icon: <ListTree className="size-3.5" aria-hidden />,
                  active: view === 'tree',
                },
                {
                  href: '/console/suppliers?view=table',
                  label: t('view.table'),
                  icon: <Rows3 className="size-3.5" aria-hidden />,
                  active: view === 'table',
                },
              ]}
            />
          </div>

          {view === 'tree' ? (
            <section
              aria-label={t('view.tree')}
              className="overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface shadow-xs"
            >
              <div className="hidden grid-cols-[minmax(0,2.2fr)_minmax(0,1.3fr)_minmax(0,1.2fr)_minmax(0,1fr)_4rem_6rem] gap-x-4 border-b border-border bg-surface-2 px-4 py-2 text-xs font-medium text-muted lg:grid">
                <span>{t('cols.company')}</span>
                <span>{t('cols.roles')}</span>
                <span>{t('cols.status')}</span>
                <span>{t('cols.owner')}</span>
                <span className="text-right">{t('cols.tasks')}</span>
                <span className="text-right">{t('cols.activity')}</span>
              </div>
              <ul className="divide-y divide-border">
                {roots.map((r) => (
                  <TreeNode key={r.id} r={r} depth={0} />
                ))}
              </ul>
            </section>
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
                    <TH>{t('cols.owner')}</TH>
                    <TH numeric>{t('cols.tasks')}</TH>
                    <TH>{t('cols.activity')}</TH>
                  </TR>
                </THead>
                <TBody>
                  {rows.map((r) => (
                    <TR key={r.id}>
                      <TD className="max-w-64">
                        <div className="flex items-center gap-2">
                          <PartyName row={r} locale={locale} />
                          <Badge tone={r.tier > 1 ? 'accent' : 'neutral'} className="shrink-0">
                            {t('tier', { n: r.tier })}
                          </Badge>
                        </div>
                      </TD>
                      <TD>
                        <span className="inline-flex items-center gap-1.5">
                          <span aria-hidden>{countryFlag(r.country)}</span>
                          <span className="text-xs text-muted">{r.country}</span>
                        </span>
                      </TD>
                      <TD>
                        <span className="flex flex-col gap-0.5">
                          {r.uscc ? (
                            <Mono copy className="text-xs">
                              {r.uscc}
                            </Mono>
                          ) : null}
                          {r.bpnl ? (
                            <Mono copy className="text-xs">
                              {r.bpnl}
                            </Mono>
                          ) : null}
                          {!r.uscc && !r.bpnl ? <span className="text-subtle">—</span> : null}
                        </span>
                      </TD>
                      <TD>
                        <RoleBadges row={r} />
                      </TD>
                      <TD>
                        <StatusPipeline status={r.status} />
                      </TD>
                      <TD>{ownerCell(r)}</TD>
                      <TD numeric>
                        {r.openTasks > 0 ? (
                          <Badge tone="accent">{r.openTasks}</Badge>
                        ) : (
                          <span className="text-subtle">0</span>
                        )}
                      </TD>
                      <TD>{lastActivity(r.lastActivity)}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </TableCard>
          )}
          {!canInvite ? (
            <p className="flex items-center gap-2 text-xs text-muted">
              <Building2 className="size-3.5" aria-hidden />
              {t('readOnly')}
            </p>
          ) : null}
        </>
      )}
    </div>
  )
}

function Summary({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="flex items-baseline gap-2">
        <span className="text-2xl font-medium text-fg tabular-nums">{value}</span>
        {hint ? <span className="text-xs text-subtle">{hint}</span> : null}
      </dd>
    </div>
  )
}
