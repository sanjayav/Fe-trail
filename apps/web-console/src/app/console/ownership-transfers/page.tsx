import { ArrowRightLeft, Inbox, Recycle, Search, Truck } from 'lucide-react'

import { EmptyState } from '@dpp/ui'

import { currentUser } from '@/lib/auth'
import { listDpps } from '@/lib/api'
import { hasPermission, TENANT_ROLES, type TenantRole } from '@/lib/rbac'

import { InitiateTransferDialog } from './InitiateTransferDialog'
import { TransferActivityFeed, TransferBoard } from './TransferBoard'
import { listTransfers, type TransferKind, type TransferState } from './store'

export const revalidate = 30

interface PageProps {
  searchParams: Promise<{ state?: string; kind?: string; q?: string }>
}

const KIND_LABEL: Record<TransferKind, string> = {
  ownership: 'Ownership',
  custody: 'Custody',
  end_of_life: 'End of life',
}

export default async function OwnershipTransfersPage({ searchParams }: PageProps) {
  const [me, params, dpps] = await Promise.all([
    currentUser(),
    searchParams,
    listDpps({ limit: 100 }),
  ])
  const myRole: TenantRole = (TENANT_ROLES as readonly string[]).includes(me.role)
    ? (me.role as TenantRole)
    : ('tenant_auditor' as TenantRole)
  const canInitiate = hasPermission(myRole, 'publish_passport')
  const stateFilter = (params.state ?? '') as TransferState | ''
  const kindFilter = (params.kind ?? '') as TransferKind | ''
  const query = (params.q ?? '').trim().toLowerCase()

  const allTransfers = listTransfers()
  const filtered = allTransfers.filter((t) => {
    if (stateFilter && t.state !== stateFilter) return false
    if (kindFilter && t.kind !== kindFilter) return false
    if (query) {
      const blob =
        `${t.passportUpi} ${t.productLabel} ${t.toOrg} ${t.fromOrg} ${t.reference ?? ''}`.toLowerCase()
      if (!blob.includes(query)) return false
    }
    return true
  })

  const counts = {
    pending: allTransfers.filter((t) => t.state === 'pending_countersign').length,
    settled: allTransfers.filter((t) => t.state === 'settled').length,
    disputed: allTransfers.filter((t) => t.state === 'disputed').length,
    rejected: allTransfers.filter((t) => t.state === 'rejected').length,
  }

  const passportOptions = dpps.items.map((d) => ({
    upi: d.upi,
    label: `${d.brand} · ${d.alloy} (${humanise(d.form)})`,
  }))

  const stateOptions: { value: TransferState | ''; label: string; count: number }[] = [
    { value: '', label: 'All', count: allTransfers.length },
    { value: 'pending_countersign', label: 'Pending', count: counts.pending },
    { value: 'settled', label: 'Settled', count: counts.settled },
    { value: 'disputed', label: 'Disputed', count: counts.disputed },
    { value: 'rejected', label: 'Rejected', count: counts.rejected },
  ]

  return (
    <div className="page">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">Ownership transfers</h1>
          <p className="page-lede">
            Per-batch hand-offs between BPN-identified parties. Each transfer signs a Verifiable
            Credential to the recipient&apos;s DID and writes to the audit log.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {counts.pending > 0 && (
            <span className="chip chip-warn" aria-live="polite">
              {counts.pending} awaiting countersign
            </span>
          )}
          {canInitiate ? (
            <InitiateTransferDialog passports={passportOptions} myEmail={me.email} />
          ) : (
            <button
              type="button"
              disabled
              className="btn-primary"
              title="Requires a role with publish_passport"
            >
              <ArrowRightLeft className="h-3.5 w-3.5" /> Initiate transfer
            </button>
          )}
        </div>
      </header>

      {/* ── Filters: state (with counts) · kind · search ─────────── */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <FilterSeg
          label="Filter by state"
          paramKey="state"
          current={stateFilter}
          otherParam="kind"
          otherValue={kindFilter}
          query={query}
          options={stateOptions.map((o) => ({ value: o.value, label: o.label, count: o.count }))}
        />
        <FilterSeg
          label="Filter by kind"
          paramKey="kind"
          current={kindFilter}
          otherParam="state"
          otherValue={stateFilter}
          query={query}
          options={[
            { value: '', label: 'All kinds' },
            { value: 'ownership', label: KIND_LABEL.ownership, glyph: <ArrowRightLeft className="h-3 w-3" /> },
            { value: 'custody', label: KIND_LABEL.custody, glyph: <Truck className="h-3 w-3" /> },
            { value: 'end_of_life', label: KIND_LABEL.end_of_life, glyph: <Recycle className="h-3 w-3" /> },
          ]}
        />
        <form
          className="relative ml-auto w-full sm:w-[300px]"
          action="/console/ownership-transfers"
          method="get"
          role="search"
        >
          {stateFilter && <input type="hidden" name="state" value={stateFilter} />}
          {kindFilter && <input type="hidden" name="kind" value={kindFilter} />}
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--fg-faint)]"
            aria-hidden
          />
          <input
            type="search"
            name="q"
            defaultValue={params.q ?? ''}
            placeholder="Search recipient, UPI, PO or product"
            aria-label="Search transfers"
            className="h-[34px] w-full rounded-[var(--radius-md)] border border-[var(--surface-border)] bg-[var(--surface-raised)] pl-8 pr-3 text-[13px] text-[var(--fg-default)] outline-none transition-[border-color,box-shadow] placeholder:text-[var(--fg-faint)] hover:border-[var(--surface-border-strong)] focus-visible:border-[var(--color-accent)] focus-visible:[box-shadow:var(--shadow-focus)]"
          />
        </form>
      </div>

      {/* ── Status board ─────────────────────────────────────────── */}
      <section aria-label="Transfers by state">
        {filtered.length === 0 && allTransfers.length > 0 ? (
          <EmptyState
            icon={<Inbox className="h-5 w-5" />}
            title="No transfers match these filters"
            description="Clear the search or pick a different state or kind above to see the full ledger."
            tone="info"
          />
        ) : allTransfers.length === 0 ? (
          <EmptyState
            icon={<ArrowRightLeft className="h-5 w-5" />}
            title="No transfers yet"
            description="Initiate the first ownership transfer · the recipient countersigns and a Verifiable Credential is issued to their DID."
            tone="info"
          />
        ) : (
          <TransferBoard transfers={filtered} canAct={canInitiate} />
        )}
      </section>

      {/* ── Activity timeline ────────────────────────────────────── */}
      {allTransfers.length > 0 && (
        <section className="panel mt-6">
          <header className="panel-head">
            <p className="panel-title">Recent activity</p>
            <span className="panel-sub">Last 10 events</span>
          </header>
          <TransferActivityFeed transfers={allTransfers} />
        </section>
      )}
    </div>
  )
}

// ── Subcomponents ─────────────────────────────────────────────────────────

function FilterSeg({
  label,
  paramKey,
  current,
  otherParam,
  otherValue,
  query,
  options,
}: {
  label: string
  paramKey: 'state' | 'kind'
  current: string
  otherParam: 'state' | 'kind'
  otherValue: string
  query: string
  options: { value: string; label: string; glyph?: React.ReactNode; count?: number }[]
}) {
  return (
    <nav className="seg max-w-full overflow-x-auto" aria-label={label}>
      {options.map((opt) => {
        const q = new URLSearchParams()
        if (opt.value) q.set(paramKey, opt.value)
        if (otherValue) q.set(otherParam, otherValue)
        if (query) q.set('q', query)
        const isActive = current === opt.value
        const url = q.toString()
          ? `/console/ownership-transfers?${q.toString()}`
          : '/console/ownership-transfers'
        return (
          <a
            key={opt.value || 'all'}
            href={url}
            className="seg-item"
            aria-current={isActive ? 'page' : undefined}
          >
            {opt.glyph}
            <span>{opt.label}</span>
            {opt.count !== undefined && <span className="seg-count">{opt.count}</span>}
          </a>
        )
      })}
    </nav>
  )
}

function humanise(s: string): string {
  return s.replace(/[_-]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}
