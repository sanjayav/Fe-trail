import type { Route } from 'next'
import Link from 'next/link'
import { ShieldAlert } from 'lucide-react'

import type { BadgeTone } from '@dpp/ui'

import { Chip } from '@/components/console/Chip'
import { PageHeader } from '@/components/console/PageHeader'
import {
  fetchAttributeMonitor,
  type AttributeStatus,
  type MonitorAttribute,
} from '@/lib/monitoring-api'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const STATUS_LABELS: Record<AttributeStatus, string> = {
  fresh: 'Fresh',
  stale: 'Stale',
  breach: 'Breach',
  missing: 'Missing',
}

const STATUS_TONE: Record<AttributeStatus, BadgeTone> = {
  fresh: 'success',
  stale: 'warning',
  breach: 'critical',
  missing: 'neutral',
}

const TIER_LABEL: Record<string, string> = {
  upstream: 'Upstream',
  production: 'Production',
  downstream: 'Downstream',
  verification: 'Verification',
}

const TIER_OPTIONS = ['', 'upstream', 'production', 'downstream', 'verification'] as const

interface PageProps {
  searchParams: Promise<{
    dpp_version?: string
    status?: string
    tier?: string
    q?: string
  }>
}

export default async function MonitoringPage({ searchParams }: PageProps) {
  const params = await searchParams
  const dppVersion = params.dpp_version ?? '1.0'
  const statusFilter = (params.status ?? '') as '' | AttributeStatus
  const tierFilter = params.tier ?? ''
  const q = (params.q ?? '').trim().toLowerCase()

  const report = await fetchAttributeMonitor({ dppVersion, necessity: 'mandatory' })

  if (report.accessDenied) {
    return (
      <div className="page">
        <div className="panel mx-auto max-w-xl px-8 py-12 text-center">
          <ShieldAlert className="mx-auto h-6 w-6 text-[var(--status-warn-fg)]" aria-hidden />
          <h1 className="mt-3 text-[16px] font-semibold text-[var(--fg-default)]">
            Access denied
          </h1>
          <p className="mt-1 text-[13px] text-[var(--fg-subtle)]">
            Attribute monitoring is restricted to tenant auditors and admins. Sign in with a role
            that includes audit read access.
          </p>
        </div>
      </div>
    )
  }

  const filtered = report.items.filter((it) => {
    if (statusFilter && it.status !== statusFilter) return false
    if (tierFilter && it.stepTier !== tierFilter) return false
    if (q) {
      const hay = `${it.attributePath} ${it.label} ${it.regulatoryAnchor ?? ''}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })

  const coveragePct =
    report.totals.mandatory === 0
      ? 0
      : Math.round(
          ((report.totals.fresh + report.totals.stale) / report.totals.mandatory) * 100,
        )

  function chipHref(patch: Record<string, string>): Route {
    const sp = new URLSearchParams()
    if (dppVersion !== '1.0') sp.set('dpp_version', dppVersion)
    if (statusFilter) sp.set('status', statusFilter)
    if (tierFilter) sp.set('tier', tierFilter)
    if (q) sp.set('q', q)
    for (const [k, v] of Object.entries(patch)) {
      if (v) sp.set(k, v)
      else sp.delete(k)
    }
    const qs = sp.toString()
    return (qs ? `/console/monitoring?${qs}` : '/console/monitoring') as Route
  }

  const segs: { value: '' | AttributeStatus; label: string; count: number }[] = [
    { value: '', label: 'All', count: report.totals.mandatory },
    { value: 'fresh', label: 'Fresh', count: report.totals.fresh },
    { value: 'stale', label: 'Stale', count: report.totals.stale },
    { value: 'breach', label: 'Breach', count: report.totals.breach },
    { value: 'missing', label: 'Missing', count: report.totals.missing },
  ]

  return (
    <div className="page">
      <PageHeader
        title="Attribute monitor"
        lede={`Every mandatory dynamic attribute DPP ${dppVersion} must capture, joined with its data sources and the latest issued value. Spot stale feeds before they become a regulatory finding.`}
        actions={
          <span className="text-[12px] text-[var(--fg-subtle)]">
            Generated {relTime(report.generatedAt)}
          </span>
        }
      />

      <section className="kpi-strip mb-6 max-md:!grid-flow-row max-md:[&>*+*]:!border-l-0 max-md:[&>*+*]:border-t max-md:[&>*+*]:border-[var(--surface-divider)]" aria-label="Coverage">
        <div className="kpi">
          <p className="kpi-label">Mandatory attributes</p>
          <p className="kpi-value">{report.totals.mandatory.toLocaleString()}</p>
          <p className="kpi-meta">DPP {report.items[0]?.dppVersion ?? dppVersion}</p>
        </div>
        <div className="kpi">
          <p className="kpi-label">Coverage</p>
          <p className="kpi-value">
            {coveragePct}
            <span className="kpi-unit">%</span>
          </p>
          <p
            className={`kpi-meta ${
              coveragePct >= 80
                ? '!text-[var(--status-success-fg)]'
                : coveragePct >= 50
                  ? '!text-[var(--status-warn-fg)]'
                  : '!text-[var(--status-danger-fg)]'
            }`}
          >
            Fresh or stale · populated within 72h
          </p>
        </div>
        <div className="kpi">
          <p className="kpi-label">Healthy sources</p>
          <p className="kpi-value">
            {report.totals.sourcesHealthy}
            <span className="kpi-unit">of {report.totals.sourcesTotal}</span>
          </p>
          <p className="kpi-meta">Last sync succeeded</p>
        </div>
      </section>

      {/* Filters */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <nav className="seg max-w-full overflow-x-auto" aria-label="Filter by status">
          {segs.map((sg) => (
            <Link
              key={sg.label}
              href={chipHref({ status: sg.value })}
              className="seg-item"
              aria-current={statusFilter === sg.value ? 'page' : undefined}
              title={sg.value ? STATUS_HINT[sg.value] : undefined}
            >
              {sg.label}
              <span className="seg-count">{sg.count}</span>
            </Link>
          ))}
        </nav>
        <form method="GET" className="flex flex-wrap items-center gap-2">
          {dppVersion !== '1.0' && <input type="hidden" name="dpp_version" value={dppVersion} />}
          {statusFilter && <input type="hidden" name="status" value={statusFilter} />}
          <select
            name="tier"
            defaultValue={tierFilter}
            aria-label="Tier"
            className="h-8 rounded-[var(--radius-md)] border border-[var(--surface-border)] bg-[var(--surface-raised)] pl-2.5 pr-7 text-[13px] text-[var(--fg-default)]"
          >
            {TIER_OPTIONS.map((t) => (
              <option key={t} value={t}>
                {t === '' ? 'All tiers' : (TIER_LABEL[t] ?? t)}
              </option>
            ))}
          </select>
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Search path or label"
            aria-label="Search attributes"
            className="h-8 w-56 rounded-[var(--radius-md)] border border-[var(--surface-border)] bg-[var(--surface-raised)] px-2.5 text-[13px] text-[var(--fg-default)] placeholder:text-[var(--fg-faint)]"
          />
          <button type="submit" className="btn-ghost !h-8 !px-3 !text-[13px]">
            Apply
          </button>
          {(statusFilter || tierFilter || q) && (
            <Link
              href={chipHref({ status: '', tier: '', q: '' })}
              className="px-1 text-[13px] text-[var(--fg-subtle)] hover:text-[var(--fg-default)]"
            >
              Clear
            </Link>
          )}
        </form>
        <span className="tabular ml-auto text-[13px] text-[var(--fg-subtle)]">
          {filtered.length} of {report.items.length} shown
        </span>
      </div>

      {/* Table */}
      <section className="panel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Status</th>
                <th>Attribute</th>
                <th>Stage</th>
                <th>Last value</th>
                <th className="!text-right">Passports</th>
                <th>Sources</th>
                <th>Anchor</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="!h-28 text-center !text-[var(--fg-subtle)]">
                    No attributes match the current filter.
                  </td>
                </tr>
              ) : (
                filtered.map((it) => <AttributeRow key={it.attributeId} item={it} />)
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

const STATUS_HINT: Record<AttributeStatus, string> = {
  fresh: 'Issued within the last 24h',
  stale: 'Last issued 24–72h ago',
  breach: 'Last issued more than 72h ago',
  missing: 'Never populated',
}

const SOURCE_DOT: Record<string, string> = {
  ok: 'bg-[var(--status-success-fg)]',
  warn: 'bg-[var(--status-warn-fg)]',
  error: 'bg-[var(--status-danger-fg)]',
  idle: 'bg-[var(--fg-faint)]',
}

function AttributeRow({ item }: { item: MonitorAttribute }) {
  const granted = item.sources.filter((s) => s.permissionState === 'granted').length
  const healthy = item.sources.filter((s) => s.lastSyncStatus === 'success').length
  const valuePreview = formatValue(item.lastValue)

  return (
    <tr className="align-top">
      <td className="!align-top !pt-3">
        <Chip tone={STATUS_TONE[item.status]}>{STATUS_LABELS[item.status]}</Chip>
      </td>
      <td className="min-w-[260px] max-w-[360px] !align-top !py-2.5">
        <details className="group">
          <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
            <p className="font-medium text-[var(--fg-default)] group-open:text-[var(--color-accent)] hover:text-[var(--color-accent)]">
              {item.label}
            </p>
            <p className="ident mt-0.5 block truncate" style={{ fontSize: '12px' }} title={item.attributePath}>
              {item.attributePath}
            </p>
          </summary>
          <div className="mt-2 rounded-[var(--radius-md)] border border-[var(--surface-border)] bg-[var(--surface-recessed)] px-3 py-2.5">
            {item.description && (
              <p className="text-[12px] leading-snug text-[var(--fg-muted)]">{item.description}</p>
            )}
            <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-[12px]">
              <dt className="text-[var(--fg-subtle)]">Necessity</dt>
              <dd className="text-[var(--fg-default)]">{item.necessity}</dd>
              <dt className="text-[var(--fg-subtle)]">Owning step</dt>
              <dd className="text-[var(--fg-default)]">
                {item.stepName} · {item.stepTier}
              </dd>
              <dt className="text-[var(--fg-subtle)]">Last passport</dt>
              <dd className="ident break-all">{item.lastUpi ?? '—'}</dd>
              <dt className="text-[var(--fg-subtle)]">Last value</dt>
              <dd className="break-words text-[var(--fg-default)]">{valuePreview ?? '—'}</dd>
            </dl>
            {item.sources.length > 0 && (
              <ul className="mt-2 space-y-1">
                {item.sources.map((s) => (
                  <li
                    key={s.id}
                    className="flex flex-wrap items-center gap-2 rounded-[var(--radius-sm)] bg-[var(--surface-raised)] px-2 py-1.5 text-[12px]"
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${SOURCE_DOT[sourceTone(s)]}`} aria-hidden />
                    <span className="text-[var(--fg-subtle)]">{s.connectorKind ?? 'manual'}</span>
                    <span className="text-[var(--fg-default)]">{s.supplierName ?? 'Internal capture'}</span>
                    <span className="ml-auto text-[var(--fg-subtle)]">
                      {s.permissionState.replace(/_/g, ' ')} ·{' '}
                      {s.lastSyncAt ? `synced ${relTime(s.lastSyncAt)}` : 'never synced'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </details>
      </td>
      <td className="min-w-[160px] !align-top !py-2.5">
        <p className="text-[13px] text-[var(--fg-default)]">{item.stepName}</p>
        <p className="mt-0.5 text-[12px] capitalize text-[var(--fg-subtle)]">{item.stepTier}</p>
      </td>
      <td className="max-w-[220px] !align-top !py-2.5">
        {valuePreview ? (
          <p className="truncate text-[13px] text-[var(--fg-default)]" title={valuePreview}>
            {valuePreview}
          </p>
        ) : (
          <p className="text-[var(--fg-faint)]">—</p>
        )}
        {item.lastSeenAt && (
          <p className="mt-0.5 whitespace-nowrap text-[12px] text-[var(--fg-subtle)]">
            {relTime(item.lastSeenAt)}
          </p>
        )}
      </td>
      <td className="tabular !align-top !pt-3 text-right">{item.dppCount.toLocaleString()}</td>
      <td className="whitespace-nowrap !align-top !pt-3">
        {item.sources.length === 0 ? (
          <span className="text-[13px] text-[var(--fg-subtle)]">None</span>
        ) : (
          <span
            className="inline-flex items-center gap-1"
            title={item.sources
              .map((s) => `${s.connectorKind ?? 'manual'} · ${s.permissionState} · ${s.lastSyncStatus ?? 'never'}`)
              .join('\n')}
          >
            {item.sources.slice(0, 4).map((s) => (
              <span key={s.id} className={`h-1.5 w-1.5 rounded-full ${SOURCE_DOT[sourceTone(s)]}`} />
            ))}
            {item.sources.length > 4 && (
              <span className="text-[11px] text-[var(--fg-subtle)]">+{item.sources.length - 4}</span>
            )}
            <span className="ml-1.5 text-[12px] text-[var(--fg-muted)]">
              {healthy}/{item.sources.length} healthy · {granted} granted
            </span>
          </span>
        )}
      </td>
      <td className="max-w-[180px] !align-top !pt-3">
        <p className="line-clamp-2 text-[12px] leading-snug text-[var(--fg-subtle)]" title={item.regulatoryAnchor ?? undefined}>
          {item.regulatoryAnchor ?? '—'}
        </p>
      </td>
    </tr>
  )
}

function sourceTone(s: { permissionState: string; lastSyncStatus: string | null }): string {
  if (s.permissionState !== 'granted') return 'warn'
  if (s.lastSyncStatus === 'success') return 'ok'
  if (s.lastSyncStatus === 'error') return 'error'
  return 'idle'
}

function formatValue(v: unknown): string | null {
  if (v === null || v === undefined) return null
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : v.toFixed(3)
  if (typeof v === 'string') return v.length > 60 ? `${v.slice(0, 57)}…` : v
  if (typeof v === 'boolean') return v ? 'true' : 'false'
  try {
    const json = JSON.stringify(v)
    return json.length > 80 ? `${json.slice(0, 77)}…` : json
  } catch {
    return String(v)
  }
}

function relTime(iso: string): string {
  const t = Date.parse(iso)
  if (!Number.isFinite(t)) return iso
  const ms = Date.now() - t
  if (ms < 0) return 'just now'
  const sec = Math.round(ms / 1000)
  if (sec < 60) return `${sec}s ago`
  const min = Math.round(sec / 60)
  if (min < 60) return `${min}m ago`
  const hrs = Math.round(min / 60)
  if (hrs < 48) return `${hrs}h ago`
  const days = Math.round(hrs / 24)
  return `${days}d ago`
}
