import { AlertTriangle } from 'lucide-react'

import type { BadgeTone } from '@dpp/ui'

import { Chip } from '@/components/console/Chip'
import { FirePresetButton } from '@/components/console/FirePresetButton'
import { PageHeader } from '@/components/console/PageHeader'
import { fmtPcf, presetFacts } from '@/components/console/presetFacts'
import { Sparkline } from '@/components/console/Sparkline'
import { listPresets } from '@/lib/api'
import { fetchMetrics, fetchRecentEvents, type RecentEvent } from '@/lib/pipeline-api'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const STATUS_TONE: Record<RecentEvent['status'], BadgeTone> = {
  received: 'info',
  validated: 'info',
  generated: 'info',
  signed: 'info',
  published: 'success',
  failed: 'critical',
}

type Metrics = Awaited<ReturnType<typeof fetchMetrics>>
type Presets = Awaited<ReturnType<typeof listPresets>>

export default async function PipelinePage() {
  const [metrics, events, presets] = await Promise.all([
    fetchMetrics(),
    fetchRecentEvents(50),
    listPresets(),
  ])

  return (
    <div className="page">
      <PageHeader
        title="Data collection"
        lede="Cast events moving through ingest → validate → generate → sign → publish. Fire a simulator preset to issue a passport through the real pipeline."
        actions={
          metrics ? (
            <span className="tabular text-[12px] text-[var(--fg-subtle)]">
              As of {new Date().toISOString().slice(11, 19)} UTC
            </span>
          ) : (
            <span className="chip chip-danger">API unreachable</span>
          )
        }
      />

      <KpiStrip metrics={metrics} />
      <PresetPanel presets={presets} />

      <div className="grid grid-cols-1 gap-6 2xl:grid-cols-[minmax(0,1fr)_300px]">
        <ActivityPanel events={events} />
        <SidePanel metrics={metrics} events={events} />
      </div>
    </div>
  )
}

// ── KPI strip ──────────────────────────────────────────────────────────────

function fmtSeconds(s: number): string {
  return s < 1 ? `${(s * 1000).toFixed(0)} ms` : `${s.toFixed(2)} s`
}

function KpiStrip({ metrics: m }: { metrics: Metrics }) {
  const success = m?.successRatePct ?? null
  return (
    <section
      className="kpi-strip mb-6 max-xl:!grid-flow-row max-xl:grid-cols-3 max-md:grid-cols-2"
      aria-label="Pipeline KPIs"
    >
      <Kpi label="Issued today" value={m ? m.issuedToday.toLocaleString() : '—'} meta={m ? `${m.issued24h} in last 24h` : undefined} />
      <div className="kpi">
        <div className="flex items-center justify-between gap-2">
          <p className="kpi-label">Throughput</p>
          {m?.sparkline15min?.length ? (
            <Sparkline values={m.sparkline15min} width={64} height={18} />
          ) : null}
        </div>
        <p className="kpi-value">
          {m ? m.issuedPerMinute.toLocaleString() : '—'}
          {m ? <span className="kpi-unit">/min</span> : null}
        </p>
        <p className="kpi-meta">Last 15 min</p>
      </div>
      <Kpi
        label="Success rate"
        value={success === null ? '—' : success.toFixed(1)}
        unit={success === null ? undefined : '%'}
        meta={m ? `${m.errorCount24h} failure${m.errorCount24h === 1 ? '' : 's'} · 24h` : undefined}
        tone={success === null ? undefined : success >= 99 ? 'good' : success >= 95 ? 'warn' : 'bad'}
      />
      <Kpi
        label="Latency p95"
        value={m?.p95LatencySeconds == null ? '—' : fmtSeconds(m.p95LatencySeconds)}
        meta={m?.p50LatencySeconds == null ? 'No data' : `p50 ${fmtSeconds(m.p50LatencySeconds)}`}
      />
      <Kpi
        label="Queue depth"
        value={m ? m.queueDepth.toLocaleString() : '—'}
        meta="Cast events in flight"
        tone={m && m.queueDepth > 50 ? 'warn' : undefined}
      />
      <Kpi
        label="Average carbon · 24h"
        value={m?.avgCfp24h == null ? '—' : Math.round(m.avgCfp24h).toLocaleString()}
        unit={m?.avgCfp24h == null ? undefined : 'kg CO₂e/t'}
      />
    </section>
  )
}

function Kpi({
  label,
  value,
  unit,
  meta,
  tone,
}: {
  label: string
  value: string
  unit?: string
  meta?: string
  tone?: 'good' | 'warn' | 'bad'
}) {
  const metaColor =
    tone === 'good'
      ? '!text-[var(--status-success-fg)]'
      : tone === 'warn'
        ? '!text-[var(--status-warn-fg)]'
        : tone === 'bad'
          ? '!text-[var(--status-danger-fg)]'
          : ''
  return (
    <div className="kpi">
      <p className="kpi-label">{label}</p>
      <p className="kpi-value">
        {value}
        {unit ? <span className="kpi-unit">{unit}</span> : null}
      </p>
      {meta ? <p className={`kpi-meta ${metaColor}`}>{meta}</p> : null}
    </div>
  )
}

// ── Preset firing ──────────────────────────────────────────────────────────

function PresetPanel({ presets }: { presets: Presets }) {
  return (
    <section className="panel mb-6">
      <header className="panel-head">
        <div>
          <p className="panel-title">Fire a preset</p>
          <p className="panel-sub">Synthetic cast event with verified HZL reference values</p>
        </div>
      </header>
      {presets.length === 0 ? (
        <p className="px-[18px] py-4 text-[13px] text-[var(--fg-subtle)]">No presets loaded.</p>
      ) : (
        <ul className="grid grid-cols-1 divide-[var(--surface-divider)] md:grid-cols-3 md:divide-x max-md:divide-y">
          {presets.map((p) => {
            const f = presetFacts(p)
            return (
              <li key={p.id} className="flex items-center justify-between gap-3 px-[18px] py-3">
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-medium text-[var(--fg-default)]" title={p.label}>
                    {p.label}
                  </p>
                  <p className="tabular mt-0.5 text-[12px] text-[var(--fg-subtle)]">
                    {fmtPcf(f.pcfKgPerKg)} kg CO₂e/kg · {f.form}
                  </p>
                </div>
                <FirePresetButton presetId={p.id} variant="secondary" size="sm" />
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

// ── Activity ───────────────────────────────────────────────────────────────

function ActivityPanel({ events }: { events: RecentEvent[] }) {
  return (
    <section className="panel min-w-0">
      <header className="panel-head">
        <div>
          <p className="panel-title">Activity</p>
          <p className="panel-sub">
            {events.length} most recent of the last 50 cast events
          </p>
        </div>
      </header>
      {events.length === 0 ? (
        <div className="px-6 py-14 text-center">
          <p className="text-[14px] font-medium text-[var(--fg-default)]">No cast events yet</p>
          <p className="mt-1 text-[13px] text-[var(--fg-subtle)]">
            Fire a preset above to send a synthetic event through the pipeline.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Received</th>
                <th>Product</th>
                <th className="!text-right">Weight</th>
                <th className="!text-right">Carbon</th>
                <th className="!text-right">Duration</th>
                <th className="max-lg:hidden">Progress</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {events.map((e) => (
                <EventRows key={`${e.castEventId}:${e.upi ?? 'pending'}`} event={e} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

function EventRows({ event: e }: { event: RecentEvent }) {
  const isError = e.status === 'failed'
  return (
    <>
      <tr>
        <td className="tabular whitespace-nowrap">{e.receivedAt.slice(11, 19)}</td>
        <td className="max-w-[300px]">
          <p className="truncate font-medium text-[var(--fg-default)]">
            {e.brand ?? '—'} · {e.alloy ?? '—'}
          </p>
          <p className="mt-0.5 truncate text-[12px] text-[var(--fg-subtle)]" title={e.upi ?? undefined}>
            {e.castNumber ? <span className="ident">{e.castNumber}</span> : null}
            {e.castNumber && e.upi ? ' · ' : null}
            {e.upi ? <span className="ident">{e.upi}</span> : null}
          </p>
        </td>
        <td className="tabular whitespace-nowrap text-right">
          {e.weightKg != null ? `${e.weightKg.toLocaleString()} kg` : '—'}
        </td>
        <td className="tabular whitespace-nowrap text-right">
          {e.cfpKgCo2ePerTonne != null ? (
            <>
              {Math.round(e.cfpKgCo2ePerTonne).toLocaleString()}
              <span className="ml-1 text-[12px] text-[var(--fg-subtle)]">kg/t</span>
            </>
          ) : (
            '—'
          )}
        </td>
        <td className="tabular whitespace-nowrap text-right">
          {e.pipelineSeconds != null ? fmtSeconds(e.pipelineSeconds) : '—'}
        </td>
        <td className="max-lg:hidden">
          <PipelineSteps event={e} />
        </td>
        <td>
          <Chip tone={STATUS_TONE[e.status]}>{e.status}</Chip>
        </td>
      </tr>
      {isError && e.error ? (
        <tr>
          <td colSpan={7} className="!h-auto !pt-0">
            <div className="flex items-start gap-2 rounded-[var(--radius-md)] bg-[var(--status-danger-bg)] px-3 py-2 text-[12px] text-[var(--status-danger-fg)]">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              <span className="break-words leading-snug">{e.error}</span>
            </div>
          </td>
        </tr>
      ) : null}
    </>
  )
}

// ── Per-event step indicator ───────────────────────────────────────────────

const PIPELINE_STEPS = [
  { id: 'received', label: 'Ingest' },
  { id: 'validated', label: 'Validate' },
  { id: 'generated', label: 'Generate' },
  { id: 'signed', label: 'Sign' },
  { id: 'published', label: 'Publish' },
] as const

function statusOrder(status: RecentEvent['status']): number {
  const map: Record<RecentEvent['status'], number> = {
    received: 1,
    validated: 2,
    generated: 3,
    signed: 4,
    published: 5,
    failed: 0,
  }
  return map[status]
}

function PipelineSteps({ event }: { event: RecentEvent }) {
  const reached = statusOrder(event.status)
  const failed = event.status === 'failed'
  const summary = failed
    ? 'Failed'
    : PIPELINE_STEPS.map((s, i) => `${s.label}: ${reached >= i + 1 ? 'done' : 'pending'}`).join(', ')
  return (
    <div className="flex items-center gap-1" role="img" aria-label={summary} title={summary}>
      {PIPELINE_STEPS.map((s, i) => {
        const num = i + 1
        const done = reached >= num
        const isFailed = failed && i === Math.max(0, reached - 1)
        return (
          <span key={s.id} className="flex items-center gap-1">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isFailed
                  ? 'bg-[var(--status-danger-fg)]'
                  : done
                    ? 'bg-[var(--color-accent)]'
                    : 'bg-[var(--surface-border-strong)]'
              }`}
            />
            {i < PIPELINE_STEPS.length - 1 ? (
              <span
                className={`h-px w-3 ${
                  done && reached > num ? 'bg-[var(--color-accent)]' : 'bg-[var(--surface-border)]'
                }`}
              />
            ) : null}
          </span>
        )
      })}
    </div>
  )
}

// ── Side panel ─────────────────────────────────────────────────────────────

function SidePanel({ metrics, events }: { metrics: Metrics; events: RecentEvent[] }) {
  const failures = events.filter((e) => e.status === 'failed').slice(0, 5)
  const inFlight = events.filter((e) => !['published', 'failed'].includes(e.status)).slice(0, 5)
  return (
    <aside
      className="panel grid h-fit grid-cols-1 gap-px overflow-hidden bg-[var(--surface-divider)] md:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-1 max-2xl:order-first"
      aria-label="Pipeline summary"
    >
      <SideSection title="Status mix · 24h">
        {!metrics || metrics.byStatus24h.length === 0 ? (
          <Quiet>No events in window.</Quiet>
        ) : (
          <CountList items={metrics.byStatus24h.map((s) => ({ key: s.status, label: s.status, count: s.count }))} capitalize />
        )}
      </SideSection>

      <SideSection title="Top products · 24h">
        {!metrics || metrics.byBrand24h.length === 0 ? (
          <Quiet>No issuance yet today.</Quiet>
        ) : (
          <CountList items={metrics.byBrand24h.slice(0, 5).map((b) => ({ key: b.brand, label: b.brand, count: b.count }))} />
        )}
      </SideSection>

      <SideSection title="In flight">
        {inFlight.length === 0 ? (
          <Quiet>Pipeline idle.</Quiet>
        ) : (
          <ul className="space-y-2">
            {inFlight.map((e) => (
              <li key={`${e.castEventId}:${e.upi ?? 'pending'}`} className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-[13px]"><span className="ident">{e.castNumber ?? e.trackingId}</span></p>
                  <p className="truncate text-[12px] text-[var(--fg-subtle)]">
                    {e.brand} · {e.alloy}
                  </p>
                </div>
                <Chip tone="info">{e.status}</Chip>
              </li>
            ))}
          </ul>
        )}
      </SideSection>

      <SideSection title="Failures">
        {failures.length === 0 ? (
          <Quiet>No failures in the last 50 events.</Quiet>
        ) : (
          <ul className="space-y-2">
            {failures.map((e) => (
              <li key={`${e.castEventId}:${e.upi ?? 'pending'}`}>
                <p className="text-[13px]">
                  <span className="ident !text-[var(--status-danger-fg)]">{e.castNumber ?? e.trackingId}</span>
                </p>
                {e.error ? (
                  <p className="mt-0.5 break-words text-[12px] text-[var(--fg-muted)]">{e.error}</p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </SideSection>
    </aside>
  )
}

function SideSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="bg-[var(--surface-raised)] px-[18px] py-4">
      <p className="mb-2 text-[12px] font-medium text-[var(--fg-subtle)]">{title}</p>
      {children}
    </section>
  )
}

function CountList({
  items,
  capitalize,
}: {
  items: { key: string; label: string; count: number }[]
  capitalize?: boolean
}) {
  return (
    <ul className="space-y-1">
      {items.map((it) => (
        <li key={it.key} className="flex items-center justify-between text-[13px]">
          <span className={`text-[var(--fg-default)] ${capitalize ? 'capitalize' : ''}`}>{it.label}</span>
          <span className="tabular text-[var(--fg-muted)]">{it.count.toLocaleString()}</span>
        </li>
      ))}
    </ul>
  )
}

function Quiet({ children }: { children: React.ReactNode }) {
  return <p className="text-[13px] text-[var(--fg-subtle)]">{children}</p>
}
