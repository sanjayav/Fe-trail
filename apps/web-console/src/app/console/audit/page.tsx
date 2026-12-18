import type { Route } from 'next'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'

import type { BadgeTone } from '@dpp/ui'

import { Chip } from '@/components/console/Chip'
import { AuditChainVerifier } from '@/components/console/AuditChainVerifier'
import { PageHeader } from '@/components/console/PageHeader'
import { listAuditEntries, type AuditEntry, type AuditFilters } from '@/lib/api'

const PAGE_SIZE = 50

const ACTION_OPTIONS = [
  { value: '', label: 'Any action' },
  { value: 'dpp.issued', label: 'DPP issued' },
  { value: 'dpp.withdrawn', label: 'DPP withdrawn' },
  { value: 'dpp.rolled_over', label: 'DPP rolled over' },
  { value: 'dpp.rollover_failed', label: 'Rollover failed' },
  { value: 'dpp.bundle_exported', label: 'Bundle exported' },
  { value: 'credential.issued', label: 'Credential issued' },
  { value: 'credential.revoked', label: 'Credential revoked' },
  { value: 'credential.rolled_over', label: 'Credential rolled over' },
  { value: 'webhook.created', label: 'Webhook created' },
  { value: 'webhook.deleted', label: 'Webhook deleted' },
]

const ACTOR_OPTIONS = [
  { value: '', label: 'Any actor' },
  { value: 'system', label: 'System' },
  { value: 'user', label: 'Operator' },
  { value: 'external_verifier', label: 'External verifier' },
  { value: 'platform', label: 'Platform' },
  { value: 'api_key', label: 'API key' },
]

const SEVERITY_OPTIONS = [
  { value: '', label: 'Any severity' },
  { value: 'info', label: 'Info' },
  { value: 'notice', label: 'Notice' },
  { value: 'warn', label: 'Warn' },
  { value: 'error', label: 'Error' },
  { value: 'critical', label: 'Critical' },
]

const SEVERITY_TONE: Record<string, BadgeTone> = {
  debug: 'neutral',
  info: 'neutral',
  notice: 'info',
  warn: 'warning',
  error: 'critical',
  critical: 'critical',
}

const ACTION_TONE: Record<string, BadgeTone> = {
  'dpp.issued': 'success',
  'dpp.withdrawn': 'warning',
  'dpp.rolled_over': 'info',
  'dpp.rollover_failed': 'critical',
  'dpp.bundle_exported': 'neutral',
  'credential.issued': 'accent',
  'credential.revoked': 'critical',
  'credential.rolled_over': 'info',
  'webhook.created': 'neutral',
  'webhook.deleted': 'neutral',
}

export const dynamic = 'force-dynamic'

interface PageProps {
  searchParams: Promise<{
    action?: string
    actorKind?: string
    severity?: string
    page?: string
  }>
}

export default async function AuditPage({ searchParams }: PageProps) {
  const params = await searchParams
  const page = Math.max(0, parseInt(params.page ?? '0', 10) || 0)
  const filters: AuditFilters = {
    action: params.action || undefined,
    actorKind: params.actorKind || undefined,
    severity: params.severity || undefined,
    limit: PAGE_SIZE,
    offset: page * PAGE_SIZE,
  }

  const list = await listAuditEntries(filters)
  const showingFrom = list.total === 0 ? 0 : list.offset + 1
  const showingTo = Math.min(list.offset + list.items.length, list.total)

  return (
    <div className="page">
      <PageHeader
        title="Audit log"
        lede={`Hash-chained, append-only record of every mutation · ${list.total.toLocaleString()} entries.`}
        actions={<AuditChainVerifier />}
      />

      <FilterBar current={filters} from={showingFrom} to={showingTo} total={list.total} />

      {list.items.length === 0 ? (
        <EmptyState />
      ) : (
        <section className="panel overflow-hidden">
          <div className={`${ROW_GRID} h-9 border-b border-[var(--surface-border)] bg-[var(--surface-recessed)] text-[12px] font-medium text-[var(--fg-subtle)]`}>
            <span>Time (UTC)</span>
            <span>Action</span>
            <span className="max-md:hidden">Actor</span>
            <span className="max-lg:hidden">Target</span>
            <span className="max-xl:hidden">Hash</span>
            <span aria-hidden />
          </div>
          <ol className="divide-y divide-[var(--surface-divider)]">
            {list.items.map((entry) => (
              <AuditRow key={entry.id} entry={entry} />
            ))}
          </ol>
        </section>
      )}

      <Pagination page={page} total={list.total} pageSize={PAGE_SIZE} filters={filters} />
    </div>
  )
}

const ROW_GRID =
  'grid items-center gap-4 px-4 grid-cols-[150px_minmax(0,1fr)_20px] md:grid-cols-[150px_minmax(0,1.3fr)_minmax(0,1fr)_20px] lg:grid-cols-[150px_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.2fr)_20px] xl:grid-cols-[150px_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.2fr)_120px_20px]'

const TONE_DOT: Record<BadgeTone, string> = {
  neutral: 'bg-[var(--fg-faint)]',
  info: 'bg-[var(--status-info-fg)]',
  success: 'bg-[var(--status-success-fg)]',
  warning: 'bg-[var(--status-warn-fg)]',
  critical: 'bg-[var(--status-danger-fg)]',
  accent: 'bg-[var(--color-accent)]',
}

function FilterBar({
  current,
  from,
  to,
  total,
}: {
  current: AuditFilters
  from: number
  to: number
  total: number
}) {
  const active = Boolean(current.action || current.actorKind || current.severity)
  return (
    <form method="GET" className="mb-4 flex flex-wrap items-center gap-2">
      <FilterSelect name="action" label="Action" value={current.action ?? ''} options={ACTION_OPTIONS} />
      <FilterSelect name="actorKind" label="Actor" value={current.actorKind ?? ''} options={ACTOR_OPTIONS} />
      <FilterSelect
        name="severity"
        label="Severity"
        value={current.severity ?? ''}
        options={SEVERITY_OPTIONS}
      />
      <button type="submit" className="btn-ghost !h-8 !px-3 !text-[13px]">
        Apply
      </button>
      {active ? (
        <Link
          href="/console/audit"
          className="px-1 text-[13px] text-[var(--fg-subtle)] hover:text-[var(--fg-default)]"
        >
          Clear
        </Link>
      ) : null}
      <span className="tabular ml-auto text-[13px] text-[var(--fg-subtle)]">
        {total === 0 ? 'No entries' : `${from}–${to} of ${total.toLocaleString()}`}
      </span>
    </form>
  )
}

function FilterSelect({
  name,
  label,
  value,
  options,
}: {
  name: string
  label: string
  value: string
  options: { value: string; label: string }[]
}) {
  return (
    <label className="inline-flex items-center">
      <span className="sr-only">{label}</span>
      <select
        name={name}
        defaultValue={value}
        aria-label={label}
        className="h-8 rounded-[var(--radius-md)] border border-[var(--surface-border)] bg-[var(--surface-raised)] pl-2.5 pr-7 text-[13px] text-[var(--fg-default)] hover:border-[var(--surface-border-strong)]"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </label>
  )
}

function AuditRow({ entry }: { entry: AuditEntry }) {
  const date = new Date(entry.occurredAt)
  const tone = ACTION_TONE[entry.action] ?? 'neutral'
  const sev = SEVERITY_TONE[entry.severity] ?? 'neutral'
  const target = formatTarget(entry)
  const hasDetails = Object.keys(entry.details).length > 0

  const cells = (
    <>
      <time
        dateTime={entry.occurredAt}
        title={entry.occurredAt}
        className="tabular whitespace-nowrap text-[13px] text-[var(--fg-muted)]"
      >
        {date.toISOString().replace('T', ' ').slice(0, 19)}
      </time>
      <span className="flex min-w-0 items-center gap-2 text-[13px]">
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${TONE_DOT[tone]}`} aria-hidden />
        <span className="ident truncate !text-[var(--fg-default)]" title={entry.action}>
          {entry.action}
        </span>
        {entry.severity !== 'info' && <Chip tone={sev}>{entry.severity}</Chip>}
      </span>
      <span className="truncate text-[13px] text-[var(--fg-muted)] max-md:hidden" title={entry.actorId ?? entry.actorKind}>
        {entry.actorId ?? entry.actorKind}
      </span>
      <span className="ident truncate text-[13px] max-lg:hidden" style={{ fontSize: '12px' }} title={target ?? undefined}>
        {target ?? '—'}
      </span>
      <span className="ident truncate !text-[var(--fg-subtle)] max-xl:hidden" style={{ fontSize: '12px' }} title={entry.currentHash}>
        {entry.currentHash.slice(0, 10)}…
      </span>
    </>
  )

  if (!hasDetails) {
    return (
      <li className={`${ROW_GRID} min-h-11 py-2`}>
        {cells}
        <span aria-hidden />
      </li>
    )
  }

  return (
    <li>
      <details className="group">
        <summary
          className={`${ROW_GRID} min-h-11 cursor-pointer list-none py-2 transition-colors hover:bg-[var(--surface-hover)] [&::-webkit-details-marker]:hidden`}
        >
          {cells}
          <ChevronRight
            className="h-4 w-4 text-[var(--fg-faint)] transition-transform group-open:rotate-90"
            aria-hidden
          />
        </summary>
        <div className="border-t border-[var(--surface-divider)] bg-[var(--surface-recessed)] px-4 py-3">
          <dl className="mb-3 flex flex-wrap gap-x-6 gap-y-1 text-[12px] text-[var(--fg-subtle)]">
            <div>
              <dt className="inline">Entry </dt>
              <dd className="ident inline">#{entry.id}</dd>
            </div>
            <div className="min-w-0">
              <dt className="inline">Hash </dt>
              <dd className="ident inline break-all">{entry.currentHash}</dd>
            </div>
            {entry.prevHash && (
              <div className="min-w-0">
                <dt className="inline">Previous </dt>
                <dd className="ident inline break-all">{entry.prevHash}</dd>
              </div>
            )}
          </dl>
          <pre className="overflow-x-auto rounded-[var(--radius-md)] border border-[var(--surface-border)] bg-[var(--surface-raised)] p-3 font-mono text-[12px] leading-snug text-[var(--fg-default)]">
            {JSON.stringify(entry.details, null, 2)}
          </pre>
        </div>
      </details>
    </li>
  )
}

function formatTarget(entry: AuditEntry): string | null {
  if (!entry.targetId) return entry.targetKind
  if (entry.targetKind === 'dpp') return `dpp · ${entry.targetId}`
  if (entry.targetKind === 'reference_cfp') return `credential #${entry.targetId}`
  return `${entry.targetKind} · ${entry.targetId}`
}

function EmptyState() {
  return (
    <div className="panel px-8 py-14 text-center">
      <p className="text-[14px] font-medium text-[var(--fg-default)]">No audit entries match these filters</p>
      <p className="mt-1 text-[13px] text-[var(--fg-subtle)]">
        Adjust the filters above, or fire a preset in{' '}
        <Link href="/console/pipeline" className="text-[var(--color-accent)] hover:underline">
          Data collection
        </Link>{' '}
        to generate activity.
      </p>
    </div>
  )
}

function Pagination({
  page,
  total,
  pageSize,
  filters,
}: {
  page: number
  total: number
  pageSize: number
  filters: AuditFilters
}) {
  const lastPage = Math.max(0, Math.ceil(total / pageSize) - 1)
  if (lastPage === 0) return null

  function href(targetPage: number): Route {
    const sp = new URLSearchParams()
    if (filters.action) sp.set('action', filters.action)
    if (filters.actorKind) sp.set('actorKind', filters.actorKind)
    if (filters.severity) sp.set('severity', filters.severity)
    if (targetPage > 0) sp.set('page', String(targetPage))
    const qs = sp.toString()
    return (qs ? `/console/audit?${qs}` : '/console/audit') as Route
  }

  return (
    <nav className="mt-4 flex items-center justify-between text-[13px] text-[var(--fg-subtle)]" aria-label="Pagination">
      <span className="tabular">
        Page {page + 1} of {lastPage + 1}
      </span>
      <div className="flex gap-2">
        {page > 0 && (
          <Link href={href(page - 1)} className="btn-ghost !h-8 !px-3 !text-[13px]">
            ← Newer
          </Link>
        )}
        {page < lastPage && (
          <Link href={href(page + 1)} className="btn-ghost !h-8 !px-3 !text-[13px]">
            Older →
          </Link>
        )}
      </div>
    </nav>
  )
}
