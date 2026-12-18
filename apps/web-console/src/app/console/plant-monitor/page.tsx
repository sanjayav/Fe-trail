import type { Route } from 'next'
import Link from 'next/link'
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Cpu,
  Factory,
  Info,
  Leaf,
  Recycle,
  ShieldCheck,
  Zap,
} from 'lucide-react'

import type { BadgeTone } from '@dpp/ui'

import { Chip } from '@/components/console/Chip'
import { PageHeader } from '@/components/console/PageHeader'
import {
  fetchPlantStatus,
  type GroupRollup,
  type Signal,
  type SignalGroup,
  type SignalStatus,
} from '@/lib/plant-monitor-api'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const STATUS_LABEL: Record<SignalStatus, string> = {
  ok: 'In band',
  warn: 'Warn',
  breach: 'Breach',
  no_data: 'No data',
}

const GROUP_LABEL: Record<SignalGroup, string> = {
  electrolysis: 'Electrolysis cell line',
  power: 'Power & energy mix',
  casthouse: 'Casthouse & QC',
  carbon: 'Carbon footprint',
  circularity: 'Circularity',
  verification: 'Verification & compliance',
}

const GROUP_ICON: Record<SignalGroup, React.ComponentType<{ className?: string }>> = {
  electrolysis: Cpu,
  power: Zap,
  casthouse: Factory,
  carbon: Leaf,
  circularity: Recycle,
  verification: ShieldCheck,
}

export default async function PlantMonitorPage() {
  const snap = await fetchPlantStatus()

  if (snap.accessDenied) {
    return (
      <div className="page">
        <div className="panel mx-auto max-w-xl px-8 py-12 text-center">
          <AlertTriangle className="mx-auto h-6 w-6 text-[var(--status-warn-fg)]" aria-hidden />
          <h1 className="mt-3 text-[16px] font-semibold text-[var(--fg-default)]">Access denied</h1>
          <p className="mt-1 text-[13px] text-[var(--fg-subtle)]">
            Plant monitor is restricted to tenant auditors and admins.
          </p>
        </div>
      </div>
    )
  }

  // ── Honest split: live (DB-backed) vs reference targets (pre-instrumentation)
  const live = snap.signals.filter((s) => !s.isSynthetic)
  const targets = snap.signals.filter((s) => s.isSynthetic)
  const liveAlerts = live.filter((s) => s.status === 'breach' || s.status === 'warn')
  const overall: SignalStatus =
    live.some((s) => s.status === 'breach')
      ? 'breach'
      : live.some((s) => s.status === 'warn')
        ? 'warn'
        : live.length > 0
          ? 'ok'
          : 'no_data'
  const pct = snap.signals.length === 0 ? 0 : Math.round((live.length / snap.signals.length) * 100)

  return (
    <div className="page">
      <PageHeader
        title="Plant monitor"
        lede={
          <>
            {snap.plantName || 'Smelter'} · {live.length} of {snap.signals.length} process signals
            ({pct}%) are wired to live passport data. The rest are reference targets the platform
            will read once field instrumentation lands — only live signals raise alerts.
          </>
        }
        actions={
          <span className="text-[12px] text-[var(--fg-subtle)]">
            Generated {relTime(snap.generatedAt)} · {snap.lineCount} line{snap.lineCount === 1 ? '' : 's'}
          </span>
        }
      />

      <Verdict status={overall} alerts={liveAlerts} />

      {/* Live signals — the only numbers an operator can act on today. */}
      <section className="panel mb-6 overflow-hidden">
        <header className="panel-head">
          <div>
            <p className="panel-title">Live signals</p>
            <p className="panel-sub">Aggregated from issued passport bodies · every value is auditable</p>
          </div>
          <span className="tabular text-[12px] text-[var(--fg-subtle)]">{live.length}</span>
        </header>
        {live.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-[14px] font-medium text-[var(--fg-default)]">No live signals yet</p>
            <p className="mt-1 text-[13px] text-[var(--fg-subtle)]">
              Issue a few cast events and these will populate as the platform aggregates them.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-px bg-[var(--surface-divider)] md:grid-cols-2 xl:grid-cols-4">
            {live.map((s) => (
              <LiveTile key={s.key} signal={s} />
            ))}
          </div>
        )}
      </section>

      {/* Active alerts — only from live data, otherwise it's noise */}
      {liveAlerts.length > 0 && (
        <section className="panel mb-6 scroll-mt-20 overflow-hidden" id="alerts">
          <header className="panel-head">
            <div>
              <p className="panel-title">Active alerts</p>
              <p className="panel-sub">Live signals outside their operating band</p>
            </div>
            <span className="tabular text-[12px] text-[var(--fg-subtle)]">{liveAlerts.length}</span>
          </header>
          <ul className="divide-y divide-[var(--surface-divider)]">
            {liveAlerts.map((s) => (
              <li key={s.key}>
                <Link
                  href={`/console/plant-monitor/${encodeURIComponent(s.key)}` as Route}
                  className="grid grid-cols-[minmax(0,1fr)_auto_auto_16px] items-center gap-4 px-[18px] py-3 transition-colors hover:bg-[var(--surface-hover)]"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium text-[var(--fg-default)]">{s.label}</p>
                    <p className="mt-0.5 truncate text-[12px] text-[var(--fg-subtle)]">
                      {GROUP_LABEL[s.group]}
                      {s.regulatoryAnchor ? ` · ${s.regulatoryAnchor}` : ''}
                    </p>
                  </div>
                  <p className="tabular whitespace-nowrap text-right text-[13px] max-sm:hidden">
                    <span className="font-semibold text-[var(--fg-default)]">{formatNumber(s.value)}</span>{' '}
                    <span className="text-[12px] text-[var(--fg-subtle)]">{s.unit}</span>
                    <span className="block text-[12px] text-[var(--fg-subtle)]">
                      target {formatBand(s.targetMin, s.targetMax, s.unit)}
                    </span>
                  </p>
                  <Chip tone={STATUS_TONE[s.status]}>{STATUS_LABEL[s.status]}</Chip>
                  <ArrowRight className="h-3.5 w-3.5 text-[var(--fg-faint)]" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Reference targets — collapsed by default · the BMS roadmap */}
      <details className="panel group mb-6 overflow-hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-[18px] py-4 [&::-webkit-details-marker]:hidden">
          <div>
            <p className="panel-title">Reference targets · {targets.length} awaiting sensor commissioning</p>
            <p className="panel-sub mt-0.5 max-w-3xl">
              Operating bands HZL will monitor once the SCADA, MES and ledger feeds are wired in.
              Not operating data — open one for its spec and planned lineage.
            </p>
          </div>
          <ChevronDown
            className="h-4 w-4 shrink-0 text-[var(--fg-subtle)] transition-transform group-open:rotate-180"
            aria-hidden
          />
        </summary>
        <div className="border-t border-[var(--surface-divider)]">
          <GroupedTargets signals={targets} groups={snap.groups} />
        </div>
      </details>

      {/* Always-visible explainer of how data flows in */}
      <CollectionLanes />
    </div>
  )
}

// ── Components ──────────────────────────────────────────────────────────

const STATUS_TONE: Record<SignalStatus, BadgeTone> = {
  ok: 'success',
  warn: 'warning',
  breach: 'critical',
  no_data: 'neutral',
}

function Verdict({ status, alerts }: { status: SignalStatus; alerts: Signal[] }) {
  const headline =
    status === 'breach'
      ? 'A live signal has breached its target band'
      : status === 'warn'
        ? 'A live signal is drifting — review before next shift'
        : status === 'no_data'
          ? 'No live signals available yet'
          : 'All live signals nominal'
  const bad = status === 'breach' || status === 'warn'
  const box =
    status === 'breach'
      ? 'border-[var(--status-danger-bg)] bg-[var(--status-danger-bg)] text-[var(--status-danger-fg)]'
      : status === 'warn'
        ? 'border-[var(--status-warn-bg)] bg-[var(--status-warn-bg)] text-[var(--status-warn-fg)]'
        : 'border-[var(--surface-border)] bg-[var(--surface-raised)] text-[var(--fg-muted)]'
  return (
    <section
      className={`mb-6 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-[var(--radius-lg)] border px-4 py-3 text-[13px] ${box}`}
      aria-label="Live verdict"
    >
      <span className="inline-flex items-center gap-2 font-semibold">
        {bad ? (
          <AlertTriangle className="h-4 w-4" aria-hidden />
        ) : status === 'ok' ? (
          <CheckCircle2 className="h-4 w-4 text-[var(--status-success-fg)]" aria-hidden />
        ) : (
          <Info className="h-4 w-4" aria-hidden />
        )}
        {headline}
      </span>
      {bad && alerts.length > 0 ? (
        <a href="#alerts" className="inline-flex items-center gap-1.5 hover:underline">
          {alerts.length} active alert{alerts.length === 1 ? '' : 's'} ·{' '}
          {alerts.map((a) => a.label).join(', ')}
          <ArrowRight className="h-3 w-3 rotate-90" aria-hidden />
        </a>
      ) : null}
    </section>
  )
}

function GroupedTargets({ signals, groups }: { signals: Signal[]; groups: GroupRollup[] }) {
  // Group by category, but only render groups that actually have target signals.
  const order: SignalGroup[] = ['electrolysis', 'power', 'casthouse', 'carbon', 'circularity', 'verification']
  return (
    <div className="overflow-x-auto">
      <table className="data-table">
        <thead>
          <tr>
            <th>Signal</th>
            <th>Target band</th>
            <th className="max-lg:hidden">Anchor</th>
            <th className="w-8" aria-label="Open" />
          </tr>
        </thead>
        {order.map((g) => {
          const items = signals.filter((s) => s.group === g)
          if (items.length === 0) return null
          const Icon = GROUP_ICON[g]
          const rollup = groups.find((x) => x.key === g)
          return (
            <tbody key={g}>
              <tr className="hover:!bg-transparent">
                <td colSpan={4} className="!h-9 bg-[var(--surface-page)]">
                  <span className="flex items-center gap-2 text-[12px] font-medium text-[var(--fg-default)]">
                    <Icon className="h-3.5 w-3.5 text-[var(--fg-subtle)]" aria-hidden />
                    {GROUP_LABEL[g]}
                    <span className="font-normal text-[var(--fg-subtle)]">
                      {items.length} target{items.length === 1 ? '' : 's'}
                      {rollup && rollup.total > 0
                        ? ` · ${Math.round((items.length / rollup.total) * 100)}% of group`
                        : ''}
                    </span>
                  </span>
                </td>
              </tr>
              {items.map((s) => {
                const href = `/console/plant-monitor/${encodeURIComponent(s.key)}` as Route
                return (
                  <tr key={s.key}>
                    <td className="max-w-[480px]">
                      <Link href={href} className="block font-medium text-[var(--fg-default)] hover:text-[var(--color-accent)]">
                        {s.label}
                      </Link>
                      <p className="mt-0.5 line-clamp-1 text-[12px] text-[var(--fg-subtle)]" title={s.description}>
                        {s.description}
                      </p>
                    </td>
                    <td className="tabular whitespace-nowrap !text-[var(--fg-default)]">
                      {formatBand(s.targetMin, s.targetMax, s.unit)}
                    </td>
                    <td className="max-w-[240px] max-lg:hidden">
                      <span className="line-clamp-2 text-[12px]">{s.regulatoryAnchor ?? '—'}</span>
                    </td>
                    <td>
                      <Link href={href} aria-label={`Open ${s.label}`} className="text-[var(--fg-faint)] hover:text-[var(--fg-default)]">
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          )
        })}
      </table>
    </div>
  )
}

function LiveTile({ signal }: { signal: Signal }) {
  const href = `/console/plant-monitor/${encodeURIComponent(signal.key)}` as Route
  return (
    <Link
      href={href}
      className="flex flex-col bg-[var(--surface-raised)] px-[18px] py-4 transition-colors hover:bg-[var(--surface-hover)]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13px] font-medium leading-snug text-[var(--fg-default)]">{signal.label}</p>
          <p className="mt-0.5 truncate text-[12px] text-[var(--fg-subtle)]">
            {signal.regulatoryAnchor ?? GROUP_LABEL[signal.group]}
          </p>
        </div>
        <Chip tone={STATUS_TONE[signal.status]}>{STATUS_LABEL[signal.status]}</Chip>
      </div>
      <p className="kpi-value !mt-3">
        {formatNumber(signal.value)}
        <span className="kpi-unit">{signal.unit}</span>
      </p>
      <p className="tabular mt-1 text-[12px] text-[var(--fg-subtle)]">
        Target {formatBand(signal.targetMin, signal.targetMax, signal.unit)}
      </p>
      <Sparkline trend={signal.trend} status={signal.status} />
      <p className="mt-2 line-clamp-3 text-[12px] leading-snug text-[var(--fg-muted)]">
        {signal.description}
      </p>
    </Link>
  )
}

function Sparkline({ trend, status }: { trend: number[]; status: SignalStatus }) {
  if (trend.length < 2) return <div className="mt-3 h-9" />
  const min = Math.min(...trend)
  const max = Math.max(...trend)
  const span = max - min || 1
  const w = 200
  const h = 36
  const step = w / (trend.length - 1)
  const pts = trend
    .map((v, i) => `${(i * step).toFixed(1)},${(h - 2 - ((v - min) / span) * (h - 4)).toFixed(1)}`)
    .join(' ')
  const stroke =
    status === 'breach'
      ? 'var(--status-danger-fg)'
      : status === 'warn'
        ? 'var(--status-warn-fg)'
        : status === 'no_data'
          ? 'var(--fg-faint)'
          : 'var(--color-accent)'
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      className="mt-3 h-9 w-full"
      role="img"
      aria-label={`Trend, ${trend.length} points`}
    >
      <polyline
        points={pts}
        fill="none"
        stroke={stroke}
        strokeWidth="1.5"
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function CollectionLanes() {
  const lanes = [
    {
      title: 'Sensor → MES',
      text: 'Pot SCADA · mould thermocouples · energy meters → 5-min rollups in Honeywell Experion → DPP API.',
      live: false,
    },
    {
      title: 'Weighbridge → ASI ledger',
      text: 'Each scrap truck weighed and classified · mass-balance allocator updates the ASI Chain-of-Custody ledger.',
      live: false,
    },
    {
      title: 'DPP rollups',
      text: 'CFP, recycled % and DoD coverage are SQL aggregates over the signed dpp_records.body envelope.',
      live: true,
    },
    {
      title: 'Verifier feeds',
      text: 'DNV CFP statements and ASI certificates uploaded via the verifier portal; validity scanned daily.',
      live: false,
    },
  ]
  return (
    <section className="panel overflow-hidden">
      <header className="panel-head">
        <div>
          <p className="panel-title">How monitoring data flows in</p>
          <p className="panel-sub">
            Four intake lanes cover every signal. Lane 3 is wired today; the others wait on plant-floor
            commissioning.
          </p>
        </div>
      </header>
      <ol className="grid grid-cols-1 gap-px bg-[var(--surface-divider)] md:grid-cols-2 xl:grid-cols-4">
        {lanes.map((l, i) => (
          <li key={l.title} className="bg-[var(--surface-raised)] px-[18px] py-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[12px] text-[var(--fg-subtle)]">Lane {i + 1}</p>
              {l.live ? <Chip tone="success">Live</Chip> : <Chip tone="neutral">Planned</Chip>}
            </div>
            <p className="mt-1 text-[13px] font-semibold text-[var(--fg-default)]">{l.title}</p>
            <p className="mt-1 text-[12px] leading-snug text-[var(--fg-muted)]">{l.text}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}

// ── helpers ────────────────────────────────────────────────────────────

function formatNumber(v: number | null): string {
  if (v === null || v === undefined) return '—'
  if (Math.abs(v) >= 1000) return v.toLocaleString(undefined, { maximumFractionDigits: 0 })
  if (Number.isInteger(v)) return String(v)
  return v.toFixed(2).replace(/\.?0+$/, '')
}

function formatBand(min: number | null, max: number | null, unit: string): string {
  if (min === null && max === null) return 'context'
  if (min !== null && max !== null) return `${formatNumber(min)} – ${formatNumber(max)} ${unit}`
  if (min !== null) return `≥ ${formatNumber(min)} ${unit}`
  return `≤ ${formatNumber(max!)} ${unit}`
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
