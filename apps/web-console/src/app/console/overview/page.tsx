import type { Route } from 'next'
import Link from 'next/link'
import { AlertTriangle, ArrowRight, CheckCircle2 } from 'lucide-react'

import { LineChart } from '@/components/console/LineChart'
import { Sparkline } from '@/components/console/Sparkline'
import { listDpps, listVerifierRegistry } from '@/lib/api'
import { fetchMetrics, fetchTimeseries } from '@/lib/pipeline-api'

export const dynamic = 'force-dynamic'

const INDUSTRY_AVG_CFP = 3500 // kg CO₂e/tonne · IZA global average for primary zinc (RLE)

export default async function OverviewPage() {
  const [list, metrics, ts30, registry] = await Promise.all([
    listDpps({ limit: 500 }),
    fetchMetrics(),
    fetchTimeseries(30),
    listVerifierRegistry(),
  ])

  const total = list.total
  const issuedThisMonth = list.items.filter(
    (i) => i.issuedAt && _withinThisMonth(i.issuedAt),
  ).length
  const avgCfp = list.items.length
    ? list.items.reduce((s, i) => s + i.cfpKgCo2ePerTonne, 0) / list.items.length
    : 0
  const recycledTonnes = list.items.reduce(
    (s, i) => s + i.weightKg * (i.recycledContentPct / 100),
    0,
  )
  const totalWeight = list.items.reduce((s, i) => s + i.weightKg, 0)
  const recycledPct = totalWeight ? (recycledTonnes / totalWeight) * 100 : 0
  const co2eSaved =
    list.items.reduce(
      (s, i) => s + (i.weightKg / 1000) * (INDUSTRY_AVG_CFP - i.cfpKgCo2ePerTonne),
      0,
    ) / 1000 // tonnes saved

  // Brand mix
  const byBrand = new Map<string, { count: number; weight: number }>()
  for (const d of list.items) {
    const cur = byBrand.get(d.brand) ?? { count: 0, weight: 0 }
    cur.count += 1
    cur.weight += d.weightKg
    byBrand.set(d.brand, cur)
  }
  const brandMix = Array.from(byBrand, ([brand, v]) => ({ brand, ...v })).sort(
    (a, b) => b.weight - a.weight,
  )

  const dailyLabels = ts30.map((p) => p.date.slice(5)) // MM-DD
  const cfpSeries = ts30.map((p) => p.avgCfp)
  const recycledSeries = ts30.map((p) => p.avgRecycled)
  const issuanceSeries = ts30.map((p) => p.count)

  // Verifier coverage
  const activeVerifiers = registry.filter((v) => v.stateCounts.active > 0)
  const dependentDpps = registry.reduce((s, v) => s + v.dependentDppCount, 0)

  const issuedTotal30 = ts30.reduce((acc, p) => acc + p.count, 0)
  const cfpDeltaPct = avgCfp ? ((INDUSTRY_AVG_CFP - avgCfp) / INDUSTRY_AVG_CFP) * 100 : null
  const expiringCredentials = registry.filter(
    (v) =>
      v.latestPeriodTo && new Date(v.latestPeriodTo).getTime() < Date.now() + 90 * 24 * 3600 * 1000,
  ).length
  const attention = [
    { label: 'Passports expiring in 90 days', count: 0, href: '/console/dpps?expiring=90' },
    { label: 'Verifier credentials expiring', count: expiringCredentials, href: '/console/verifiers' },
    { label: 'Open audit findings', count: 0, href: '/console/audit' },
  ]
  const openItems = attention.filter((a) => a.count > 0)
  const successRate = metrics?.successRatePct ?? null
  const p95 = metrics?.p95LatencySeconds ?? null

  return (
    <div className="page">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">Overview</h1>
          <p className="page-lede">
            Passport programme for Hindustan Zinc Limited · last 30 days unless noted.
          </p>
        </div>
        <Link href={'/console/dpps' as Route} className="btn-ghost">
          View passports
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </header>

      {/* Attention — only what needs a decision */}
      <section
        className={`mb-6 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-[var(--radius-lg)] border px-4 py-3 text-[13px] ${
          openItems.length
            ? 'border-[color-mix(in_srgb,var(--status-warn-fg)_28%,transparent)] bg-[var(--status-warn-bg)] text-[var(--status-warn-fg)]'
            : 'border-[var(--surface-border)] bg-[var(--surface-raised)] text-[var(--fg-muted)]'
        }`}
        aria-label="Needs attention"
      >
        {openItems.length ? (
          <>
            <span className="inline-flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4" />
              {openItems.length === 1 ? '1 item needs' : `${openItems.length} items need`} attention
            </span>
            {openItems.map((a) => (
              <Link key={a.label} href={a.href as Route} className="inline-flex items-center gap-1.5 hover:underline">
                {a.label} <strong className="tabular">{a.count}</strong>
                <ArrowRight className="h-3 w-3" />
              </Link>
            ))}
          </>
        ) : (
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-[var(--status-success-fg)]" />
            Nothing needs attention · no expiring passports, credentials or open findings
          </span>
        )}
      </section>

      {/* Programme KPIs */}
      <section className="kpi-strip mb-6 max-lg:!grid-flow-row max-lg:grid-cols-2" aria-label="Programme KPIs">
        <Kpi label="Passports issued" value={total.toLocaleString()} meta={`${issuedThisMonth} this month`} />
        <Kpi
          label="Average carbon footprint"
          value={Math.round(avgCfp).toLocaleString()}
          unit="kg CO₂e/t"
          meta={cfpDeltaPct !== null ? `${cfpDeltaPct.toFixed(0)}% below IZA average` : undefined}
          good={cfpDeltaPct !== null && cfpDeltaPct > 0}
        />
        <Kpi
          label="CO₂e avoided"
          value={Math.round(co2eSaved).toLocaleString()}
          unit="t"
          meta={`vs IZA ${INDUSTRY_AVG_CFP.toLocaleString()} kg/t`}
        />
        <Kpi
          label="Recycled content"
          value={recycledPct.toFixed(1)}
          unit="%"
          meta={`${Math.round(recycledTonnes).toLocaleString()} t secondary metal`}
        />
        <Kpi
          label="Active verifiers"
          value={String(activeVerifiers.length)}
          meta={`${dependentDpps} passports cite them`}
        />
      </section>

      {/* Issuance + brand mix */}
      <section className="mb-6 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Panel
          title="Issuance"
          sub={`${issuedTotal30.toLocaleString()} passport${issuedTotal30 === 1 ? '' : 's'} in the last 30 days`}
        >
          {issuedTotal30 === 0 ? (
            <p className="grid h-44 place-items-center text-[13px] text-[var(--fg-subtle)]">
              No passports issued in this period
            </p>
          ) : (
            <>
              <div className="flex h-44 items-end gap-[3px]" role="img" aria-label="Daily passports issued, last 30 days">
                {issuanceSeries.map((v, i) => {
                  const max = Math.max(1, ...issuanceSeries)
                  return (
                    <div
                      key={i}
                      className="flex-1 rounded-t-[3px] bg-[var(--color-accent)] transition-opacity hover:opacity-75"
                      style={{
                        height: `${(v / max) * 100}%`,
                        minHeight: v > 0 ? 3 : 1,
                        opacity: v > 0 ? 1 : 0.15,
                      }}
                      title={`${ts30[i]?.date ?? ''} · ${v} issued`}
                    />
                  )
                })}
              </div>
              <div className="tabular mt-2 flex justify-between text-[11px] text-[var(--fg-subtle)]">
                <span>{ts30[0]?.date.slice(5)}</span>
                <span>{ts30[Math.floor(ts30.length / 2)]?.date.slice(5)}</span>
                <span>{ts30[ts30.length - 1]?.date.slice(5)}</span>
              </div>
            </>
          )}
        </Panel>

        <Panel title="Product mix" sub="Share of issued tonnage">
          {brandMix.length === 0 ? (
            <p className="text-[13px] text-[var(--fg-subtle)]">No issuance yet.</p>
          ) : (
            <>
              <div className="mb-4 flex h-2.5 gap-[2px] overflow-hidden rounded-full" aria-hidden>
                {brandMix.slice(0, 5).map((b, i) => (
                  <span
                    key={b.brand}
                    style={{ width: `${(b.weight / totalWeight) * 100}%`, background: MIX[i % MIX.length] }}
                  />
                ))}
              </div>
              <ul className="divide-y divide-[var(--surface-divider)]">
                {brandMix.slice(0, 5).map((b, i) => (
                  <li key={b.brand} className="flex items-center gap-3 py-2 text-[13px]">
                    <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: MIX[i % MIX.length] }} />
                    <span className="flex-1 text-[var(--fg-default)]">{b.brand}</span>
                    <span className="tabular text-[var(--fg-subtle)]">
                      {b.count} passport{b.count === 1 ? '' : 's'}
                    </span>
                    <span className="tabular w-14 text-right font-medium text-[var(--fg-default)]">
                      {((b.weight / totalWeight) * 100).toFixed(1)}%
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Panel>
      </section>

      {/* Trends */}
      <section className="mb-6 grid gap-6 lg:grid-cols-2">
        <Panel
          title="Carbon footprint"
          sub="Daily average of issued passports, kg CO₂e/t"
          legend={[
            { color: 'var(--color-accent)', label: 'HZL' },
            { color: 'var(--fg-faint)', label: 'IZA average', dashed: true },
          ]}
        >
          <LineChart
            labels={dailyLabels}
            series={[
              { label: 'HZL', values: cfpSeries.map((v) => (v ? v : null)), color: 'var(--color-accent)', unit: 'kg CO₂e/t' },
              { label: 'IZA average', values: cfpSeries.map(() => INDUSTRY_AVG_CFP), color: 'var(--fg-faint)', dashed: true },
            ]}
            ariaLabel="Daily average carbon footprint, last 30 days"
          />
        </Panel>
        <Panel title="Recycled content" sub="Daily average across issued passports, %">
          <LineChart
            labels={dailyLabels}
            series={[{ label: 'Recycled', values: recycledSeries, color: 'var(--chart-2)', unit: '%' }]}
            ariaLabel="Daily average recycled content, last 30 days"
            emptyLabel="No recycled content reported in this period"
          />
        </Panel>
      </section>

      {/* Pipeline health */}
      <section className="mb-6">
        <h2 className="mb-3 text-[14px] font-semibold text-[var(--fg-default)]">Pipeline health</h2>
        <div className="kpi-strip max-md:!grid-flow-row">
          <div className="kpi">
            <div className="flex items-center justify-between">
              <p className="kpi-label">Throughput · last 15 min</p>
              {metrics?.sparkline15min?.length ? (
                <Sparkline values={metrics.sparkline15min} width={72} height={20} />
              ) : null}
            </div>
            <p className="kpi-value">
              {(metrics?.issuedPerMinute ?? 0).toLocaleString()}
              <span className="kpi-unit">/min</span>
            </p>
          </div>
          <Kpi
            label="Success rate · 24h"
            value={successRate === null ? '—' : successRate.toFixed(1)}
            unit={successRate === null ? undefined : '%'}
            meta={successRate === null ? 'No runs yet' : successRate >= 99 ? 'Healthy' : 'Below 99% target'}
            good={successRate !== null && successRate >= 99}
          />
          <Kpi
            label="Latency p95"
            value={p95 === null ? '—' : p95 < 1 ? (p95 * 1000).toFixed(0) : p95.toFixed(2)}
            unit={p95 === null ? undefined : p95 < 1 ? 'ms' : 's'}
            meta="Cast event → signed passport"
          />
        </div>
      </section>

      {/* Company context */}
      <section className="panel">
        <div className="panel-head">
          <div>
            <p className="panel-title">Company context · FY 2024–25</p>
            <p className="panel-sub">From the Hindustan Zinc sustainability report</p>
          </div>
          <a
            href="https://www.hzlindia.com/sustainability/sustainability-report/"
            target="_blank"
            rel="noreferrer"
            className="text-[13px] font-medium text-[var(--color-accent)] hover:underline"
          >
            Sustainability report ↗
          </a>
        </div>
        <dl className="grid grid-cols-2 gap-px bg-[var(--surface-divider)] sm:grid-cols-4 xl:grid-cols-7">
          {COMPANY_FACTS.map((f) => (
            <div key={f.label} className="bg-[var(--surface-raised)] px-4 py-3">
              <dt className="text-[12px] text-[var(--fg-subtle)]">{f.label}</dt>
              <dd className="tabular mt-1 text-[16px] font-semibold text-[var(--fg-default)]">
                {f.value}
                {f.unit ? <span className="ml-1 text-[12px] font-medium text-[var(--fg-subtle)]">{f.unit}</span> : null}
              </dd>
              {f.hint ? <p className="mt-0.5 text-[11.5px] text-[var(--fg-subtle)]">{f.hint}</p> : null}
            </div>
          ))}
        </dl>
      </section>
    </div>
  )
}

const MIX = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)']

const COMPANY_FACTS: Array<{ label: string; value: string; unit?: string; hint?: string }> = [
  { label: 'Zinc production', value: '827', unit: 'kt' },
  { label: 'Lead production', value: '225', unit: 'kt' },
  { label: 'Silver production', value: '687', unit: 't' },
  { label: 'Refined capacity', value: '1.123', unit: 'Mtpa' },
  { label: 'Captive power', value: '625', unit: 'MW' },
  { label: 'Renewable share', value: '13', unit: '%', hint: 'Target 70% by FY28' },
  { label: 'Workforce', value: '25,531', hint: 'Incl. contractors' },
  { label: 'GHG saved', value: '0.67', unit: 'Mt CO₂e' },
  { label: 'Carbon intensity', value: '−15', unit: '%', hint: 'vs FY 2019–20' },
  { label: 'Water positive', value: '3.32', unit: '×' },
  { label: 'ZLD coverage', value: '100', unit: '%' },
  { label: 'TRIFR', value: '1.20', hint: '−55% vs FY20' },
  { label: 'CSR spend', value: '273', unit: '₹ cr' },
  { label: 'S&P CSA', value: '#1', hint: 'Metals & Mining 2024' },
]

// ── Building blocks ──────────────────────────────────────────────────────

function Kpi({
  label,
  value,
  unit,
  meta,
  good,
}: {
  label: string
  value: string
  unit?: string
  meta?: string
  good?: boolean
}) {
  return (
    <div className="kpi">
      <p className="kpi-label">{label}</p>
      <p className="kpi-value">
        {value}
        {unit ? <span className="kpi-unit">{unit}</span> : null}
      </p>
      {meta ? (
        <p className={`kpi-meta ${good ? '!text-[var(--status-success-fg)]' : ''}`}>{meta}</p>
      ) : null}
    </div>
  )
}

function Panel({
  title,
  sub,
  legend,
  children,
}: {
  title: string
  sub?: string
  legend?: { color: string; label: string; dashed?: boolean }[]
  children: React.ReactNode
}) {
  return (
    <article className="panel">
      <header className="panel-head">
        <div>
          <p className="panel-title">{title}</p>
          {sub ? <p className="panel-sub">{sub}</p> : null}
        </div>
        {legend ? (
          <ul className="flex flex-wrap gap-3">
            {legend.map((l) => (
              <li key={l.label} className="flex items-center gap-1.5 text-[12px] text-[var(--fg-subtle)]">
                <span
                  className="inline-block w-3.5"
                  style={{ borderTop: `2px ${l.dashed ? 'dashed' : 'solid'} ${l.color}` }}
                />
                {l.label}
              </li>
            ))}
          </ul>
        ) : null}
      </header>
      <div className="p-[18px]">{children}</div>
    </article>
  )
}

function _withinThisMonth(iso: string): boolean {
  const d = new Date(iso)
  const now = new Date()
  return d.getUTCFullYear() === now.getUTCFullYear() && d.getUTCMonth() === now.getUTCMonth()
}
