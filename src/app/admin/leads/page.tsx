import Link from 'next/link'
import { getFormatter, getLocale, getTranslations } from 'next-intl/server'
import { AtSign, Download, Inbox, KanbanSquare, Rows3, Search, Smartphone } from 'lucide-react'
import {
  Badge,
  Button,
  EmptyState,
  Input,
  PageHeader,
  Select,
  StatusBadge,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
  TableCard,
  buttonClasses,
} from '@/components/ui'
import { cn } from '@/lib/cn'
import { requirePlatform } from '@/server/auth/session'
import {
  LEAD_STATUSES,
  leadFacets,
  listLeads,
  listPlatformStaff,
  scopeOf,
  type AdminLead,
  type LeadFilters,
} from '@/server/services/admin'
import { PartnerBadge, PartnerBanner } from '../_components/admin-ui'
import { LeadStatusSelect } from '../_components/client'

type SearchParams = Promise<Record<string, string | string[] | undefined>>
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

export default async function LeadsPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePlatform()
  const scope = scopeOf(user)
  const sp = await searchParams
  const view = first(sp.view) === 'table' ? 'table' : 'pipeline'
  const filters: LeadFilters = {
    q: first(sp.q)?.slice(0, 120),
    kind: first(sp.kind),
    status: first(sp.status),
    partner: scope.isOwner ? first(sp.partner) : undefined,
    country: first(sp.country),
    from: /^\d{4}-\d{2}-\d{2}$/.test(first(sp.from) ?? '') ? first(sp.from) : undefined,
    to: /^\d{4}-\d{2}-\d{2}$/.test(first(sp.to) ?? '') ? first(sp.to) : undefined,
  }
  const [t, format, locale, leads, facets, staff] = await Promise.all([
    getTranslations('admin'),
    getFormatter(),
    getLocale(),
    listLeads(user, filters),
    leadFacets(user),
    listPlatformStaff(),
  ])
  const staffName = new Map(staff.map((s) => [s.email, s.name]))
  const now = Date.now()
  const regions = new Intl.DisplayNames([locale], { type: 'region' })
  const countryName = (c: string | null) => (c ? (regions.of(c) ?? c) : '—')

  const qs = (extra: Record<string, string | undefined>) => {
    const p = new URLSearchParams()
    const merged: Record<string, string | undefined> = { ...filters, view, ...extra }
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v)
    const s = p.toString()
    return s ? `?${s}` : ''
  }
  const csvHref = `/api/admin/leads.csv${qs({ view: undefined })}`
  const hasFilters = Boolean(
    filters.q || filters.kind || filters.status || filters.partner || filters.country || filters.from || filters.to,
  )

  const viewToggle = (
    <div
      role="group"
      aria-label={t('leads.title')}
      className="inline-flex rounded-control border border-border bg-surface p-0.5 shadow-xs"
    >
      {(
        [
          ['pipeline', KanbanSquare],
          ['table', Rows3],
        ] as const
      ).map(([v, Icon]) => (
        <Link
          key={v}
          href={`/admin/leads${qs({ view: v })}`}
          aria-current={view === v ? 'page' : undefined}
          className={cn(
            'inline-flex h-8 items-center gap-1.5 rounded-[6px] px-2.5 text-[13px] font-medium transition-colors',
            view === v ? 'bg-surface-2 text-fg' : 'text-muted hover:text-fg',
          )}
        >
          <Icon className="size-3.5" aria-hidden />
          {t(`leads.views.${v}`)}
        </Link>
      ))}
    </div>
  )

  const filterBar = (
    <form method="get" action="/admin/leads" className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="view" value={view} />
      {filters.status ? <input type="hidden" name="status" value={filters.status} /> : null}
      <div className="relative w-full sm:w-64">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle"
          aria-hidden
        />
        <Input
          type="search"
          name="q"
          defaultValue={filters.q ?? ''}
          placeholder={t('leads.filters.search')}
          aria-label={t('leads.filters.search')}
          className="pl-9"
        />
      </div>
      <Select name="kind" defaultValue={filters.kind ?? ''} aria-label={t('leads.filters.kind')} className="w-40">
        <option value="">{t('leads.filters.allKinds')}</option>
        <option value="trial">{t('kind.trial')}</option>
        <option value="full_platform">{t('kind.full_platform')}</option>
      </Select>
      {scope.isOwner ? (
        <Select
          name="partner"
          defaultValue={filters.partner ?? ''}
          aria-label={t('leads.filters.partner')}
          className="w-40"
        >
          <option value="">{t('leads.filters.allPartners')}</option>
          <option value="direct">{t('common.direct')}</option>
          {facets.partners.map((p) => (
            <option key={p} value={p}>
              {p === 'smartesg' ? 'SmartESG' : p}
            </option>
          ))}
        </Select>
      ) : null}
      <Select
        name="country"
        defaultValue={filters.country ?? ''}
        aria-label={t('leads.filters.country')}
        className="w-44"
      >
        <option value="">{t('leads.filters.allCountries')}</option>
        {facets.countries.map((c) => (
          <option key={c} value={c}>
            {countryName(c)}
          </option>
        ))}
      </Select>
      <label className="flex items-center gap-1.5 text-caption text-muted">
        <span className="sr-only sm:not-sr-only">{t('leads.filters.from')}</span>
        <Input type="date" name="from" defaultValue={filters.from ?? ''} className="w-[150px]" />
      </label>
      <label className="flex items-center gap-1.5 text-caption text-muted">
        <span className="sr-only sm:not-sr-only">{t('leads.filters.to')}</span>
        <Input type="date" name="to" defaultValue={filters.to ?? ''} className="w-[150px]" />
      </label>
      <Button type="submit" variant="secondary">
        {t('common.apply')}
      </Button>
      {hasFilters ? (
        <Link href={`/admin/leads?view=${view}`} className={buttonClasses({ variant: 'ghost' })}>
          {t('common.reset')}
        </Link>
      ) : null}
    </form>
  )

  const byStatus = new Map<string, AdminLead[]>(LEAD_STATUSES.map((s) => [s, []]))
  for (const l of leads) byStatus.get(l.status)?.push(l)

  return (
    <div className="flex flex-col gap-5">
      <PartnerBanner scope={scope} />
      <PageHeader
        eyebrow={t('leads.eyebrow')}
        title={t('leads.title')}
        description={t('leads.description')}
        className="mb-1"
        actions={
          <>
            {viewToggle}
            <a href={csvHref} download className={buttonClasses({ variant: 'secondary' })}>
              <Download aria-hidden />
              {t('leads.export')}
            </a>
          </>
        }
      />

      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        {filterBar}
        <p className="shrink-0 text-caption text-muted tabular-nums">{t('leads.count', { count: leads.length })}</p>
      </div>

      {leads.length === 0 ? (
        <EmptyState icon={Inbox} title={t('leads.empty.title')} description={t('leads.empty.description')} />
      ) : view === 'pipeline' ? (
        <div className="-mx-1 grid auto-cols-[minmax(264px,1fr)] grid-flow-col gap-3 overflow-x-auto px-1 pb-2">
          {LEAD_STATUSES.map((s) => {
            const col = byStatus.get(s) ?? []
            return (
              <section
                key={s}
                aria-label={t(`status.${s}`)}
                className="flex min-w-0 flex-col rounded-card border border-border bg-surface-2/60"
              >
                <header className="flex items-center justify-between gap-2 px-3 pt-3 pb-2">
                  <StatusBadge status={s} />
                  <span className="text-label text-subtle tabular-nums">{col.length}</span>
                </header>
                <ol className="flex flex-col gap-2 px-2 pb-2">
                  {col.length === 0 ? (
                    <li className="rounded-control border border-dashed border-border px-3 py-6 text-center text-label text-subtle">
                      {t('leads.emptyColumn')}
                    </li>
                  ) : (
                    col.map((l) => (
                      <li
                        key={l.id}
                        className="group relative flex flex-col gap-2.5 rounded-control border border-border bg-surface p-3 shadow-xs transition-[border-color,box-shadow] hover:border-strong hover:shadow-sm"
                      >
                        <div className="flex min-w-0 flex-col gap-0.5">
                          <Link
                            href={`/admin/leads/${l.id}`}
                            className="truncate text-sm font-medium text-fg after:absolute after:inset-0 after:rounded-control focus-visible:outline-none"
                          >
                            {l.company}
                          </Link>
                          <p className="truncate text-caption text-muted">
                            {l.name}
                            {l.role ? ` · ${l.role}` : ''}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <Badge tone={l.kind === 'full_platform' ? 'info' : 'neutral'}>
                            {t(`kind.${l.kind === 'full_platform' ? 'full_platform' : 'trial'}`)}
                          </Badge>
                          {l.partner ? <PartnerBadge partner={l.partner} /> : null}
                          {l.source === 'console_upgrade' ? (
                            <Badge icon={Smartphone}>{t('leads.fromApp')}</Badge>
                          ) : null}
                          {l.freeMail ? (
                            <Badge tone="warning" icon={AtSign} title={t('leads.freeMailHint')}>
                              {t('leads.freeMail')}
                            </Badge>
                          ) : null}
                        </div>
                        <div className="flex items-center justify-between gap-2 text-label text-subtle">
                          <span className="truncate">{countryName(l.country)}</span>
                          <time dateTime={l.createdAt.toISOString()} className="shrink-0 tabular-nums">
                            {format.relativeTime(l.createdAt, now)}
                          </time>
                        </div>
                        <LeadStatusSelect id={l.id} status={l.status} compact className="relative z-10" />
                      </li>
                    ))
                  )}
                </ol>
              </section>
            )
          })}
        </div>
      ) : (
        <TableCard>
          <Table>
            <THead>
              <TR className="hover:bg-transparent">
                <TH>{t('leads.columns.company')}</TH>
                <TH>{t('leads.columns.contact')}</TH>
                <TH>{t('leads.columns.kind')}</TH>
                <TH className="w-48">{t('leads.columns.status')}</TH>
                <TH>{t('leads.columns.partner')}</TH>
                <TH>{t('leads.columns.country')}</TH>
                <TH>{t('leads.columns.owner')}</TH>
                <TH numeric>{t('leads.columns.created')}</TH>
              </TR>
            </THead>
            <TBody>
              {leads.map((l) => (
                <TR key={l.id}>
                  <TD className="max-w-[240px]">
                    <Link href={`/admin/leads/${l.id}`} className="block truncate font-medium text-fg hover:underline">
                      {l.company}
                    </Link>
                  </TD>
                  <TD className="max-w-[240px]">
                    <p className="truncate">{l.name}</p>
                    <p className="flex items-center gap-1.5 truncate text-caption text-muted">
                      {l.email}
                      {l.freeMail ? (
                        <AtSign className="size-3 shrink-0 text-warning" aria-label={t('leads.freeMail')} />
                      ) : null}
                    </p>
                  </TD>
                  <TD>
                    <Badge tone={l.kind === 'full_platform' ? 'info' : 'neutral'}>
                      {t(`kind.${l.kind === 'full_platform' ? 'full_platform' : 'trial'}`)}
                    </Badge>
                  </TD>
                  <TD>
                    <LeadStatusSelect id={l.id} status={l.status} compact />
                  </TD>
                  <TD>
                    <PartnerBadge partner={l.partner} />
                  </TD>
                  <TD className="whitespace-nowrap text-muted">{countryName(l.country)}</TD>
                  <TD className="text-muted">{l.owner ? (staffName.get(l.owner) ?? l.owner) : '—'}</TD>
                  <TD numeric className="whitespace-nowrap text-muted">
                    <time
                      dateTime={l.createdAt.toISOString()}
                      title={format.dateTime(l.createdAt, { dateStyle: 'medium', timeStyle: 'short' })}
                    >
                      {format.dateTime(l.createdAt, { dateStyle: 'medium' })}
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
