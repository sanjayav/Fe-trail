import type { ReactNode } from 'react'
import type { Route } from 'next'
import Link from 'next/link'

import {
  BlockEmpty,
  FIELD_CLS,
  FIELD_LABEL_CLS,
  PageHeader,
  Panel,
} from '@/components/portal/PageParts'
import { listVerifierAudit, type VerifierAuditEntry } from '@/lib/verifier-api'

const PAGE_SIZE = 50

const ACTION_OPTIONS = [
  { value: '', label: 'All actions' },
  { value: 'credential.issued', label: 'Credential issued' },
  { value: 'credential.revoked', label: 'Credential revoked' },
  { value: 'credential.rolled_over', label: 'Credential rolled over (batch)' },
  { value: 'dpp.rolled_over', label: 'DPP rolled over (per-DPP)' },
  { value: 'dpp.rollover_failed', label: 'Rollover failed' },
]

const ACTION_CHIP: Record<string, string> = {
  'credential.issued': 'chip-success',
  'credential.revoked': 'chip-danger',
  'credential.rolled_over': 'chip-info',
  'dpp.rolled_over': 'chip-info',
  'dpp.rollover_failed': 'chip-danger',
}

export const dynamic = 'force-dynamic'

interface PageProps {
  searchParams: Promise<{ action?: string; page?: string }>
}

export default async function VerifierAuditPage({ searchParams }: PageProps) {
  const params = await searchParams
  const page = Math.max(0, parseInt(params.page ?? '0', 10) || 0)
  const action = params.action || undefined
  const data = await listVerifierAudit({
    action,
    limit: PAGE_SIZE,
    offset: page * PAGE_SIZE,
  })

  const showingFrom = data.total === 0 ? 0 : data.offset + 1
  const showingTo = Math.min(data.offset + data.items.length, data.total)
  const lastPage = Math.max(0, Math.ceil(data.total / PAGE_SIZE) - 1)

  return (
    <div className="page">
      <PageHeader
        title="Audit trail"
        lede="Hash-chained record of every action authored by your DID — issue, supersede, revoke and rollover."
      />

      <FilterBar selected={action ?? ''} />

      <Panel
        title="Entries"
        sub={
          data.total === 0
            ? 'No entries'
            : `${data.total.toLocaleString()} entr${data.total === 1 ? 'y' : 'ies'} · showing ${showingFrom}–${showingTo}`
        }
        flush
      >
        {data.items.length === 0 ? (
          <EmptyState filtered={Boolean(action)} />
        ) : (
          <ol className="divide-y divide-[var(--surface-divider)]">
            {data.items.map((entry) => (
              <AuditRow key={entry.id} entry={entry} />
            ))}
          </ol>
        )}
      </Panel>

      {lastPage > 0 && <Pagination page={page} lastPage={lastPage} action={action} />}
    </div>
  )
}

function FilterBar({ selected }: { selected: string }) {
  return (
    <form method="GET" className="mb-4 flex flex-wrap items-end gap-2">
      <div>
        <label htmlFor="audit-action" className={FIELD_LABEL_CLS}>
          Action
        </label>
        <select
          id="audit-action"
          name="action"
          defaultValue={selected}
          className={`${FIELD_CLS} !w-auto min-w-[240px]`}
        >
          {ACTION_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>
      <button type="submit" className="btn-ghost">
        Apply
      </button>
      {selected ? (
        <Link
          href={'/verifier/audit' as Route}
          className="self-center px-1 text-[13px] text-[var(--fg-subtle)] hover:text-[var(--fg-default)]"
        >
          Clear
        </Link>
      ) : null}
    </form>
  )
}

function AuditRow({ entry }: { entry: VerifierAuditEntry }) {
  const date = new Date(entry.occurredAt)
  const chip = ACTION_CHIP[entry.action] ?? 'chip-neutral'
  const target = formatTarget(entry)

  return (
    <li className="px-[18px] py-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        <time
          dateTime={entry.occurredAt}
          title={entry.occurredAt}
          className="tabular w-[150px] shrink-0 text-[12.5px] text-[var(--fg-subtle)]"
        >
          {date.toISOString().replace('T', ' ').slice(0, 19)}Z
        </time>
        <span className={`chip ${chip}`}>{ACTION_LABEL[entry.action] ?? entry.action}</span>
        {target && <span className="text-[13px] text-[var(--fg-muted)]">{target}</span>}
        <span className="ident ml-auto !text-[11.5px] !text-[var(--fg-subtle)]" title={entry.currentHash}>
          {entry.currentHash.slice(0, 12)}…
        </span>
      </div>
      {Object.keys(entry.details).length > 0 && (
        <details className="mt-1.5 sm:pl-[166px]">
          <summary className="cursor-pointer text-[12px] text-[var(--fg-subtle)] hover:text-[var(--fg-default)]">
            Details
          </summary>
          <pre className="mt-2 overflow-x-auto rounded-[var(--radius-md)] bg-[var(--surface-recessed)] p-3 font-mono text-[11.5px] leading-snug text-[var(--fg-default)]">
            {JSON.stringify(entry.details, null, 2)}
          </pre>
        </details>
      )}
    </li>
  )
}

const ACTION_LABEL: Record<string, string> = Object.fromEntries(
  ACTION_OPTIONS.filter((o) => o.value).map((o) => [o.value, o.label]),
)

function formatTarget(entry: VerifierAuditEntry): ReactNode {
  if (!entry.targetId) return entry.targetKind
  if (entry.targetKind === 'reference_cfp') {
    return (
      <span>
        Credential{' '}
        <Link
          className="font-medium text-[var(--color-accent)] hover:underline"
          href={`/verifier/credentials/${entry.targetId}`}
        >
          #{entry.targetId}
        </Link>
      </span>
    )
  }
  if (entry.targetKind === 'dpp') return `Passport · ${entry.targetId}`
  return `${entry.targetKind} · ${entry.targetId}`
}

function EmptyState({ filtered }: { filtered: boolean }) {
  return filtered ? (
    <BlockEmpty title="No entries for this action" hint="Clear the filter to see the full trail." />
  ) : (
    <BlockEmpty
      title="No audit entries yet"
      hint="Issue your first credential and every subsequent action will be recorded here."
      action={
        <Link href={'/verifier/issue' as Route} className="btn-ghost">
          Issue credential
        </Link>
      }
    />
  )
}

function Pagination({
  page,
  lastPage,
  action,
}: {
  page: number
  lastPage: number
  action?: string
}) {
  const href = (target: number) => {
    const sp = new URLSearchParams()
    if (action) sp.set('action', action)
    if (target > 0) sp.set('page', String(target))
    const qs = sp.toString()
    return (qs ? `/verifier/audit?${qs}` : '/verifier/audit') as Route
  }

  return (
    <nav className="mt-4 flex items-center justify-between text-[13px] text-[var(--fg-subtle)]">
      <span className="tabular">
        Page {page + 1} of {lastPage + 1}
      </span>
      <div className="flex gap-2">
        {page > 0 && (
          <Link
            href={href(page - 1)}
            className="btn-ghost !h-8"
          >
            ← Newer
          </Link>
        )}
        {page < lastPage && (
          <Link
            href={href(page + 1)}
            className="btn-ghost !h-8"
          >
            Older →
          </Link>
        )}
      </div>
    </nav>
  )
}
