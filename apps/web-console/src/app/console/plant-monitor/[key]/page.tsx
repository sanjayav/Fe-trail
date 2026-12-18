import type { Route } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Database,
  Factory,
  Gauge,
  Network,
  Server,
  Workflow,
  Zap,
} from 'lucide-react'

import type { BadgeTone } from '@dpp/ui'

import { Chip } from '@/components/console/Chip'
import { PageHeader } from '@/components/console/PageHeader'
import {
  fetchSignalDetail,
  type BreachEvent,
  type PipelineStop,
  type Provenance,
  type SignalSeriesPoint,
  type SignalStatus,
  type SourceKind,
} from '@/lib/plant-monitor-api'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const RANGE_OPTIONS: { key: '24h' | '7d' | '30d'; label: string }[] = [
  { key: '24h', label: 'Last 24h' },
  { key: '7d', label: 'Last 7 days' },
  { key: '30d', label: 'Last 30 days' },
]

const STATUS_LABEL: Record<SignalStatus, string> = {
  ok: 'In band',
  warn: 'Warn',
  breach: 'Breach',
  no_data: 'No data',
}

const SOURCE_KIND_LABEL: Record<SourceKind, string> = {
  sensor: 'Field sensor',
  mes: 'MES rollup',
  spectrometer: 'Lab spectrometer',
  weighbridge: 'Weighbridge',
  ems: 'Energy mgmt system',
  ledger: 'Mass-balance ledger',
  external_feed: 'External feed',
  derived: 'Derived signal',
  manual: 'Manual entry',
}

const KIND_ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  device: Gauge,
  system: Factory,
  api: Server,
  store: Database,
  aggregator: Workflow,
  dashboard: Network,
}

interface PageProps {
  params: Promise<{ key: string }>
  searchParams: Promise<{ range?: string }>
}

export default async function SignalDetailPage({ params, searchParams }: PageProps) {
  const { key } = await params
  const { range: rangeRaw } = await searchParams
  const range = (RANGE_OPTIONS.find((o) => o.key === rangeRaw)?.key ?? '24h') as
    | '24h'
    | '7d'
    | '30d'
  const detail = await fetchSignalDetail(key, range)

  if (detail.accessDenied) {
    return (
      <div className="page">
        <div className="panel mx-auto max-w-xl px-8 py-12 text-center">
          <AlertTriangle className="mx-auto h-6 w-6 text-[var(--status-warn-fg)]" aria-hidden />
          <h1 className="mt-3 text-[16px] font-semibold text-[var(--fg-default)]">Access denied</h1>
          <p className="mt-1 text-[13px] text-[var(--fg-subtle)]">
            Signal detail is restricted to tenant auditors and admins.
          </p>
        </div>
      </div>
    )
  }
  if (detail.notFound) notFound()

  const r = detail.reading
  const inBand =
    r.value !== null &&
    (r.targetMin === null || r.value >= r.targetMin) &&
    (r.targetMax === null || r.value <= r.targetMax)
  const isLive = r.provenance.realData

  const back = (
    <Link
      href="/console/plant-monitor"
      className="mb-3 inline-flex items-center gap-1.5 text-[13px] text-[var(--fg-subtle)] hover:text-[var(--fg-default)]"
    >
      <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
      Plant monitor
    </Link>
  )

  // Stand-in signals get a different layout — no fake chart, no fake stats,
  // no fake breach trail. Just the operating-band spec, the regulatory
  // anchor, and the planned data lineage.
  if (!isLive) {
    return (
      <div className="page">
        {back}
        <PageHeader
          eyebrow={`Reference target · ${r.group}`}
          title={r.label}
          lede={r.description}
          actions={<Chip tone="neutral">Sensor not yet commissioned</Chip>}
        />

        {/* Spec card · operating band + regulatory anchor */}
        <section className="panel mb-6">
          <header className="panel-head">
            <p className="panel-title">Operating band</p>
          </header>
          <div className="px-[18px] py-4">
            <p className="kpi-value !mt-0 !text-[28px]">{formatBand(r.targetMin, r.targetMax, r.unit)}</p>
            <p className="mt-2 max-w-2xl text-[13px] text-[var(--fg-muted)]">
              Once the sensor described below comes online, values inside this band are marked in
              band; outside it, the platform raises an alert and links the breach in the Compliance
              Report.
            </p>
            {r.regulatoryAnchor && (
              <p className="mt-3 text-[13px] text-[var(--fg-subtle)]">
                Regulatory anchor · <span className="text-[var(--fg-default)]">{r.regulatoryAnchor}</span>
              </p>
            )}
          </div>
        </section>

        {/* Planned provenance — same component, but the headline reads
         * differently because `realData=false` */}
        <ProvenancePanel provenance={r.provenance} />
      </div>
    )
  }

  const stats: [string, number | undefined][] = [
    ['Min', detail.stats.min],
    ['Max', detail.stats.max],
    ['Mean', detail.stats.mean],
    ['p50', detail.stats.p50],
    ['p95', detail.stats.p95],
    ['Std dev', detail.stats.stddev],
  ]

  return (
    <div className="page">
      {back}
      <PageHeader
        eyebrow={`Live signal · ${r.group}`}
        title={r.label}
        lede={r.description}
        actions={<Chip tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status]}</Chip>}
      />

      {/* Hero metric + range chooser + chart */}
      <section className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.2fr)]">
        <article className="panel">
          <header className="panel-head">
            <p className="panel-title">Current value</p>
          </header>
          <div className="px-[18px] py-4">
            <p className="kpi-value !mt-0 !text-[34px]">
              {formatNumber(r.value)}
              <span className="kpi-unit">{r.unit}</span>
            </p>
            <p className="tabular mt-2 text-[13px] text-[var(--fg-subtle)]">
              Target {formatBand(r.targetMin, r.targetMax, r.unit)}
            </p>
            <p
              className={`mt-1 text-[13px] ${
                inBand ? 'text-[var(--status-success-fg)]' : 'text-[var(--status-danger-fg)]'
              }`}
            >
              {inBand ? 'Inside the operating band' : 'Outside the operating band'}
            </p>
          </div>
          <dl className="grid grid-cols-3 border-t border-[var(--surface-divider)]">
            {stats.map(([k, v], i) => (
              <div
                key={k}
                className={`px-[18px] py-2.5 ${i % 3 !== 0 ? 'border-l border-[var(--surface-divider)]' : ''} ${
                  i >= 3 ? 'border-t border-[var(--surface-divider)]' : ''
                }`}
              >
                <dt className="text-[12px] text-[var(--fg-subtle)]">{k}</dt>
                <dd className="tabular text-[13px] font-medium text-[var(--fg-default)]">
                  {v === undefined ? '—' : formatNumber(v)}
                </dd>
              </div>
            ))}
          </dl>
          {r.regulatoryAnchor && (
            <p className="border-t border-[var(--surface-divider)] px-[18px] py-3 text-[12px] text-[var(--fg-subtle)]">
              Regulatory anchor · <span className="text-[var(--fg-default)]">{r.regulatoryAnchor}</span>
            </p>
          )}
        </article>

        <article className="panel">
          <header className="panel-head !items-center">
            <div>
              <p className="panel-title">Trend</p>
              <p className="panel-sub">{detail.rangeLabel}</p>
            </div>
            <nav className="seg" aria-label="Range">
              {RANGE_OPTIONS.map((o) => (
                <Link
                  key={o.key}
                  href={`/console/plant-monitor/${encodeURIComponent(r.key)}?range=${o.key}` as Route}
                  className="seg-item"
                  aria-current={o.key === range ? 'page' : undefined}
                >
                  {o.label}
                </Link>
              ))}
            </nav>
          </header>
          <div className="px-[18px] py-4">
            <BigChart series={detail.series} status={r.status} targetMin={r.targetMin} targetMax={r.targetMax} />
            {detail.breachEvents.length > 0 && (
              <p className="mt-2 text-[12px] text-[var(--status-danger-fg)]">
                {detail.breachEvents.length} breach event{detail.breachEvents.length === 1 ? '' : 's'} in
                this window
              </p>
            )}
          </div>
        </article>
      </section>

      {/* Provenance — "How we collect this" */}
      <ProvenancePanel provenance={r.provenance} />

      {/* Breach trail */}
      {detail.breachEvents.length > 0 && (
        <section className="panel mt-6 overflow-hidden">
          <header className="panel-head">
            <div>
              <p className="panel-title">Breach events in this window</p>
              <p className="panel-sub">Contiguous periods outside the operating band</p>
            </div>
            <Chip tone="critical">{detail.breachEvents.length}</Chip>
          </header>
          <table className="data-table">
            <thead>
              <tr>
                <th>From</th>
                <th>To</th>
                <th className="!text-right">Extreme</th>
              </tr>
            </thead>
            <tbody>
              {detail.breachEvents.map((b, i) => (
                <BreachItem key={i} event={b} unit={r.unit} />
              ))}
            </tbody>
          </table>
        </section>
      )}

      {/* Recycled-content extra: per-batch breakdown */}
      {detail.recentBatches && detail.recentBatches.length > 0 && (
        <section className="panel mt-6 overflow-hidden">
          <header className="panel-head">
            <div>
              <p className="panel-title">Recent batches contributing to this number</p>
              <p className="panel-sub">
                Each row is a published passport. The rolling figure is the volume-weighted mean of
                every cast issued since the cut-off, read from the signed envelope.
              </p>
            </div>
          </header>
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>UPI</th>
                  <th>Product</th>
                  <th>Cast number</th>
                  <th className="!text-right">Recycled</th>
                  <th>Issued</th>
                </tr>
              </thead>
              <tbody>
                {detail.recentBatches.map((b) => (
                  <tr key={b.upi}>
                    <td className="max-w-[320px]">
                      <span className="ident block truncate" title={b.upi}>
                        {b.upi}
                      </span>
                    </td>
                    <td className="whitespace-nowrap !text-[var(--fg-default)]">{b.brand}</td>
                    <td>
                      <span className="ident">{b.castNumber}</span>
                    </td>
                    <td className="tabular text-right">{b.recycledContentPct.toFixed(1)}%</td>
                    <td className="whitespace-nowrap">{relTime(b.issuedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}

const STATUS_TONE: Record<SignalStatus, BadgeTone> = {
  ok: 'success',
  warn: 'warning',
  breach: 'critical',
  no_data: 'neutral',
}

function ProvenancePanel({ provenance }: { provenance: Provenance }) {
  return (
    <section className="panel overflow-hidden">
      <header className="panel-head">
        <div>
          <p className="panel-title">How we collect this</p>
          <p className="panel-sub">Data lineage from instrument to dashboard</p>
        </div>
        {provenance.realData ? (
          <Chip tone="success">Live data</Chip>
        ) : (
          <Chip tone="neutral">Planned · not yet wired</Chip>
        )}
      </header>

      <dl className="grid grid-cols-1 gap-px bg-[var(--surface-divider)] sm:grid-cols-2 lg:grid-cols-4">
        <ProvFact label="Source">
          {SOURCE_KIND_LABEL[provenance.sourceKind] ?? provenance.sourceKind}
          <span className="mt-0.5 block text-[12px] font-normal text-[var(--fg-subtle)]">
            {provenance.sourceLabel}
          </span>
        </ProvFact>
        <ProvFact label="Read frequency">{humanFrequency(provenance.frequencySeconds)}</ProvFact>
        <ProvFact label="End-to-end latency (p50)">{humanDuration(provenance.latencySecondsP50)}</ProvFact>
        <ProvFact label="Pipeline hops">{provenance.pipeline.length}</ProvFact>
      </dl>

      {/* Pipeline diagram */}
      <ol className="flex flex-wrap items-stretch gap-y-3 border-t border-[var(--surface-divider)] px-[18px] py-4">
        {provenance.pipeline.map((stop, i) => {
          const Icon = KIND_ICON[stop.kind] ?? Workflow
          return (
            <li key={`${stop.name}-${i}`} className="flex min-w-[180px] flex-1 items-center">
              <div className="flex min-w-0 flex-1 items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--surface-border)] bg-[var(--surface-raised)] px-3 py-2.5">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-[var(--radius-sm)] bg-[var(--surface-recessed)] text-[var(--fg-muted)]">
                  <Icon className="h-3.5 w-3.5" aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-medium leading-snug text-[var(--fg-default)]">{stop.name}</p>
                  <p className="text-[12px] capitalize text-[var(--fg-subtle)]">{stop.kind}</p>
                  {stop.note && <p className="mt-0.5 text-[12px] text-[var(--fg-muted)]">{stop.note}</p>}
                </div>
              </div>
              {i < provenance.pipeline.length - 1 && (
                <ArrowRight className="mx-1.5 h-3.5 w-3.5 shrink-0 text-[var(--fg-faint)]" aria-hidden />
              )}
            </li>
          )
        })}
      </ol>

      {provenance.dataQuality && (
        <p className="border-t border-[var(--surface-divider)] px-[18px] py-3 text-[13px] text-[var(--fg-muted)]">
          <span className="text-[var(--fg-subtle)]">Data quality · </span>
          {provenance.dataQuality}
        </p>
      )}
    </section>
  )
}

function ProvFact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="bg-[var(--surface-raised)] px-[18px] py-3">
      <dt className="text-[12px] text-[var(--fg-subtle)]">{label}</dt>
      <dd className="tabular mt-0.5 text-[13px] font-medium text-[var(--fg-default)]">{children}</dd>
    </div>
  )
}

/**
 * Dense process-signal chart. Same construction as the shared LineChart
 * (SVG strokes, HTML labels so text never distorts) but without per-point
 * markers — these series carry 96–720 points — and with the operating band
 * shaded. The y-range is fitted to data ∪ band, as is usual for process
 * monitoring; the band keeps the scale honest.
 */
function BigChart({
  series,
  status,
  targetMin,
  targetMax,
}: {
  series: SignalSeriesPoint[]
  status: SignalStatus
  targetMin: number | null
  targetMax: number | null
}) {
  const height = 224
  if (series.length < 2) {
    return (
      <div
        className="grid place-items-center rounded-[var(--radius-md)] border border-dashed border-[var(--surface-border)] text-[13px] text-[var(--fg-subtle)]"
        style={{ height }}
      >
        Not enough data to plot.
      </div>
    )
  }
  const values = series.map((p) => p.value)
  const bands = [targetMin, targetMax].filter((v): v is number => v !== null)
  const dataMin = Math.min(...values, ...bands)
  const dataMax = Math.max(...values, ...bands)
  const raw = (dataMax - dataMin || Math.abs(dataMax) || 1) / 4
  const mag = 10 ** Math.floor(Math.log10(raw))
  const norm = raw / mag
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag
  const lo = Math.floor(dataMin / step) * step
  const hi = Math.ceil(dataMax / step) * step || lo + step
  const ticks: number[] = []
  for (let t = lo; t <= hi + step / 2; t += step) ticks.push(t)
  const W = 1000
  const H = 100
  const n = series.length
  const x = (i: number) => (i / (n - 1)) * W
  const yPct = (v: number) => 100 - ((v - lo) / (hi - lo || 1)) * 100
  const line = values.map((v, i) => `${x(i).toFixed(1)},${((yPct(v) / 100) * H).toFixed(2)}`).join(' ')
  const stroke =
    status === 'breach'
      ? 'var(--status-danger-fg)'
      : status === 'warn'
        ? 'var(--status-warn-fg)'
        : status === 'no_data'
          ? 'var(--fg-subtle)'
          : 'var(--color-accent)'
  const bandTop = targetMax !== null ? yPct(targetMax) : 0
  const bandBottom = targetMin !== null ? yPct(targetMin) : 100
  const every = Math.max(1, Math.ceil(n / 6))
  const xIdx = series.map((_, i) => i).filter((i) => i % every === 0 && n - 1 - i >= every / 2)
  xIdx.push(n - 1)
  const decimals = step >= 1 ? 0 : Math.min(3, Math.ceil(-Math.log10(step)))
  const first = series[0]
  const last = series[n - 1]
  const multiDay =
    first && last ? Date.parse(last.ts) - Date.parse(first.ts) > 36 * 3600 * 1000 : false

  return (
    <>
      <div className="flex gap-2" role="img" aria-label={`Signal trend, ${n} points`}>
        <div className="relative w-12 shrink-0" style={{ height }}>
          {ticks.map((t) => (
            <span
              key={t}
              className="tabular absolute right-0 -translate-y-1/2 text-[11px] text-[var(--fg-subtle)]"
              style={{ top: `${yPct(t)}%` }}
            >
              {t.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative" style={{ height }}>
            {bands.length > 0 ? (
              <div
                className="absolute inset-x-0 border-y border-dashed border-[var(--status-success-fg)] bg-[var(--status-success-bg)] opacity-60"
                style={{ top: `${bandTop}%`, height: `${Math.max(0, bandBottom - bandTop)}%` }}
                aria-hidden
              />
            ) : null}
            <svg
              viewBox={`0 0 ${W} ${H}`}
              preserveAspectRatio="none"
              width="100%"
              height="100%"
              className="absolute inset-0 overflow-visible"
              aria-hidden
            >
              {ticks.map((t, i) => (
                <line
                  key={t}
                  x1={0}
                  x2={W}
                  y1={(yPct(t) / 100) * H}
                  y2={(yPct(t) / 100) * H}
                  stroke={i === 0 ? 'var(--surface-border-strong)' : 'var(--surface-divider)'}
                  strokeWidth="1"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              <polyline
                points={line}
                stroke={stroke}
                strokeWidth="1.75"
                fill="none"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          </div>
          <div className="relative mt-2 h-4">
            {xIdx.map((i) => {
              const pt = series[i]
              return pt ? (
                <span
                  key={i}
                  className="tabular absolute -translate-x-1/2 whitespace-nowrap text-[11px] text-[var(--fg-subtle)]"
                  style={{ left: `${(i / (n - 1)) * 100}%` }}
                >
                  {multiDay ? dayLabel(pt.ts) : tickLabel(pt.ts)}
                </span>
              ) : null
            })}
          </div>
        </div>
      </div>
      {bands.length > 0 ? (
        <p className="mt-3 flex items-center gap-1.5 text-[12px] text-[var(--fg-subtle)]">
          <span
            className="inline-block h-2.5 w-3.5 rounded-[2px] border border-dashed border-[var(--status-success-fg)] bg-[var(--status-success-bg)]"
            aria-hidden
          />
          Operating band
        </p>
      ) : null}
    </>
  )
}

function BreachItem({ event, unit }: { event: BreachEvent; unit: string }) {
  return (
    <tr>
      <td className="tabular whitespace-nowrap">{fullTime(event.from)}</td>
      <td className="tabular whitespace-nowrap">{fullTime(event.to)}</td>
      <td className="tabular whitespace-nowrap text-right !text-[var(--fg-default)]">
        {formatNumber(event.extreme)} <span className="text-[12px] text-[var(--fg-subtle)]">{unit}</span>
      </td>
    </tr>
  )
}

function formatNumber(v: number | null | undefined): string {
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

function tickLabel(iso: string): string {
  const d = new Date(iso)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}

function dayLabel(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function fullTime(iso: string): string {
  const d = new Date(iso)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} ${hh}:${mm}`
}

function humanFrequency(s: number): string {
  if (s <= 1) return `${s} s · real-time`
  if (s < 60) return `every ${s} s`
  if (s < 3600) return `every ${Math.round(s / 60)} min`
  if (s < 86400) return `every ${Math.round(s / 3600)} h`
  return `every ${Math.round(s / 86400)} d`
}

function humanDuration(s: number): string {
  if (s < 60) return `${s} s`
  if (s < 3600) return `${Math.round(s / 60)} min`
  if (s < 86400) return `${Math.round(s / 3600)} h`
  return `${Math.round(s / 86400)} d`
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
