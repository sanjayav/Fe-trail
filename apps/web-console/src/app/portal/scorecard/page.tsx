import type { Route } from 'next'
import Link from 'next/link'

import { LineChart } from '@/components/console/LineChart'
import {
  Kpi,
  KpiStrip,
  PageHeader,
  Panel,
  TableEmpty,
  TableScroll,
} from '@/components/portal/PageParts'
import { fetchCarbonAggregate, fetchRecycledAggregate, listCustomerDpps } from '@/lib/customer-api'

export const revalidate = 30

const INDUSTRY_AVG_CFP = 3500 // kg CO₂e/t · IZA global zinc average (RLE)

// Customer-side targets · wired in v1.5 from procurement preferences. Today
// these are sensible defaults so the scorecard can render meaningful red/
// amber/green even on a freshly-installed tenant.
const TARGETS = {
  cfpKgCo2ePerTonne: 1200, // EcoZen-aligned (low-carbon zinc, kg CO₂e/t)
  recycledContentPct: 25,
  complianceCoveragePct: 95,
}

export default async function SupplierScorecardPage() {
  const [list, carbon, recycled] = await Promise.all([
    listCustomerDpps({ limit: 500 }),
    fetchCarbonAggregate(),
    fetchRecycledAggregate(),
  ])

  // Aggregate across received DPPs.
  const totalDpps = list.items.length
  const totalWeight = list.items.reduce((s, i) => s + i.weightKg, 0)
  const weightedCfp = totalWeight
    ? list.items.reduce((s, i) => s + i.cfpKgCo2ePerTonne * i.weightKg, 0) / totalWeight
    : 0
  const weightedRecycled = totalWeight
    ? list.items.reduce((s, i) => s + i.recycledContentPct * i.weightKg, 0) / totalWeight
    : 0
  const co2eAvoided =
    list.items.reduce(
      (s, i) => s + (i.weightKg / 1000) * (INDUSTRY_AVG_CFP - i.cfpKgCo2ePerTonne),
      0,
    ) / 1000

  // Per-brand performance breakdown (already an aggregate from the API).
  const byBrand = carbon.items
    .map((b) => {
      const r = recycled.items.find((rr) => rr.brand === b.brand)
      return {
        brand: b.brand,
        avgCfp: b.avgCfpKgCo2ePerTonne,
        minCfp: b.minCfpKgCo2ePerTonne,
        maxCfp: b.maxCfpKgCo2ePerTonne,
        recycledPct: r?.recycledPct ?? 0,
        embodiedTonnes: b.embodiedTonnesCo2e,
        count: b.count,
      }
    })
    .sort((a, b) => b.embodiedTonnes - a.embodiedTonnes)

  // 12-month synthetic trend · for v1.0 we approximate from issuedAt; v1.5
  // sources from the platform's customer-portal time series endpoint.
  const monthlyTrend = synthesiseMonthlyTrend(list.items, 12)
  const monthLabels = monthlyTrend.map((p) => p.label)
  const monthCfps = monthlyTrend.map((p) => p.avgCfp)
  const monthRecycled = monthlyTrend.map((p) => p.avgRecycled)

  // Risk scoring against targets.
  const cfpStatus = scoreAgainstTarget(weightedCfp, TARGETS.cfpKgCo2ePerTonne, 'lower')
  const recycledStatus = scoreAgainstTarget(weightedRecycled, TARGETS.recycledContentPct, 'higher')

  const hasData = totalDpps > 0
  const cfpDelta = `${cfpStatus.deltaPct >= 0 ? '+' : ''}${cfpStatus.deltaPct.toFixed(1)}% vs target`
  const recycledDelta = `${recycledStatus.deltaPct >= 0 ? '+' : ''}${recycledStatus.deltaPct.toFixed(1)}% vs target`

  return (
    <div className="page">
      <PageHeader
        title="Supplier scorecard"
        lede={
          hasData
            ? `Hindustan Zinc against your procurement targets, mass-weighted across ${totalDpps} passport${totalDpps === 1 ? '' : 's'} received.`
            : 'Hindustan Zinc against your procurement targets. Figures populate once your first passport arrives.'
        }
        actions={
          <>
            <Link href={'/portal/cbam' as Route} className="btn-ghost">
              CBAM declaration
            </Link>
            <Link href={'/portal/exports' as Route} className="btn-ghost">
              Export bundle
            </Link>
          </>
        }
      />

      <KpiStrip label="Scorecard">
        <Kpi
          label="Weighted carbon footprint"
          value={hasData ? Math.round(weightedCfp).toLocaleString() : '—'}
          unit={hasData ? 'kg CO₂e/t' : undefined}
          meta={
            hasData
              ? `Target ≤${TARGETS.cfpKgCo2ePerTonne.toLocaleString()} · ${cfpDelta}`
              : `Target ≤${TARGETS.cfpKgCo2ePerTonne.toLocaleString()} kg CO₂e/t`
          }
          tone={hasData ? TIER_TONE[cfpStatus.tier] : undefined}
        />
        <Kpi
          label="Recycled content"
          value={hasData ? weightedRecycled.toFixed(1) : '—'}
          unit={hasData ? '%' : undefined}
          meta={
            hasData
              ? `Target ≥${TARGETS.recycledContentPct}% · ${recycledDelta}`
              : `Target ≥${TARGETS.recycledContentPct}%`
          }
          tone={hasData ? TIER_TONE[recycledStatus.tier] : undefined}
        />
        <Kpi
          label="CO₂e avoided"
          value={hasData ? Math.round(co2eAvoided).toLocaleString() : '—'}
          unit={hasData ? 't' : undefined}
          meta={`vs IZA ${INDUSTRY_AVG_CFP.toLocaleString()} kg/t baseline`}
        />
        <Kpi
          label="Secondary metal"
          value={
            hasData
              ? Math.round((totalWeight / 1000) * (weightedRecycled / 100)).toLocaleString()
              : '—'
          }
          unit={hasData ? 't' : undefined}
          meta="Recycled zinc and lead received"
        />
      </KpiStrip>

      <section className="mb-6 grid gap-6 lg:grid-cols-2">
        <Panel
          title="Carbon footprint trend"
          sub="Mass-weighted monthly average, kg CO₂e/t · last 12 months"
          actions={<Legend items={[{ color: 'var(--color-accent)', label: 'Weighted' }, { color: 'var(--fg-faint)', label: 'Target', dashed: true }]} />}
        >
          <LineChart
            labels={monthLabels}
            series={[
              { label: 'Weighted CFP', values: monthCfps, color: 'var(--color-accent)', unit: 'kg CO₂e/t' },
              {
                label: `Target ${TARGETS.cfpKgCo2ePerTonne}`,
                values: hasData ? monthCfps.map(() => TARGETS.cfpKgCo2ePerTonne) : monthCfps,
                color: 'var(--fg-faint)',
                dashed: true,
              },
            ]}
            ariaLabel="Monthly mass-weighted carbon footprint, last 12 months"
            emptyLabel="No passports received in the last 12 months"
          />
        </Panel>
        <Panel
          title="Recycled content trend"
          sub="Mass-weighted monthly share, % · last 12 months"
          actions={<Legend items={[{ color: 'var(--chart-2)', label: 'Recycled' }, { color: 'var(--fg-faint)', label: 'Target', dashed: true }]} />}
        >
          <LineChart
            labels={monthLabels}
            series={[
              { label: 'Recycled %', values: monthRecycled, color: 'var(--chart-2)', unit: '%' },
              {
                label: `Target ${TARGETS.recycledContentPct}%`,
                values: hasData ? monthRecycled.map(() => TARGETS.recycledContentPct) : monthRecycled,
                color: 'var(--fg-faint)',
                dashed: true,
              },
            ]}
            ariaLabel="Monthly mass-weighted recycled content, last 12 months"
            emptyLabel="No passports received in the last 12 months"
          />
        </Panel>
      </section>

      <Panel
        title="By brand"
        sub={`Status against the ${TARGETS.cfpKgCo2ePerTonne.toLocaleString()} kg CO₂e/t target · all Hindustan Zinc passports on the platform`}
        flush
      >
        <TableScroll>
          <table className="data-table">
            <thead>
              <tr>
                <th>Brand</th>
                <th className="!text-right">Passports</th>
                <th className="!text-right">Avg CFP (kg CO₂e/t)</th>
                <th className="!text-right">Range</th>
                <th className="!text-right">Recycled</th>
                <th className="!text-right">Embodied (t CO₂e)</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody className="tabular">
              {byBrand.length === 0 && (
                <TableEmpty colSpan={7} title="No passports received yet" />
              )}
              {byBrand.map((b) => {
                const status = scoreAgainstTarget(b.avgCfp, TARGETS.cfpKgCo2ePerTonne, 'lower')
                return (
                  <tr key={b.brand}>
                    <td className="font-medium !text-[var(--fg-default)]">{b.brand}</td>
                    <td className="text-right">{b.count}</td>
                    <td className="text-right !text-[var(--fg-default)]">
                      {Math.round(b.avgCfp).toLocaleString()}
                    </td>
                    <td className="whitespace-nowrap text-right">
                      {Math.round(b.minCfp).toLocaleString()}–{Math.round(b.maxCfp).toLocaleString()}
                    </td>
                    <td className="text-right">{b.recycledPct.toFixed(1)}%</td>
                    <td className="text-right !text-[var(--fg-default)]">
                      {Math.round(b.embodiedTonnes).toLocaleString()}
                    </td>
                    <td>
                      <StatusChip tier={status.tier} />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </TableScroll>
      </Panel>

      <p className="mt-4 text-[12.5px] text-[var(--fg-subtle)]">
        Targets are platform defaults (≤{TARGETS.cfpKgCo2ePerTonne.toLocaleString()} kg CO₂e/t,
        ≥{TARGETS.recycledContentPct}% recycled) until procurement preferences ship in v1.5.
      </p>
    </div>
  )
}

// ── Helpers ──────────────────────────────────────────────────────────────

interface MonthlyPoint {
  label: string
  avgCfp: number | null
  avgRecycled: number | null
}

function synthesiseMonthlyTrend(
  items: {
    issuedAt: string | null
    cfpKgCo2ePerTonne: number
    recycledContentPct: number
    weightKg: number
  }[],
  months: number,
): MonthlyPoint[] {
  const now = new Date()
  const buckets: Map<string, { weightedCfp: number; weightedRecycled: number; weight: number }> =
    new Map()
  for (let i = 0; i < months; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - (months - 1 - i), 1)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    buckets.set(key, { weightedCfp: 0, weightedRecycled: 0, weight: 0 })
  }
  for (const item of items) {
    if (!item.issuedAt) continue
    const d = new Date(item.issuedAt)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    const b = buckets.get(key)
    if (b) {
      b.weightedCfp += item.cfpKgCo2ePerTonne * item.weightKg
      b.weightedRecycled += item.recycledContentPct * item.weightKg
      b.weight += item.weightKg
    }
  }
  return Array.from(buckets, ([k, v]) => ({
    label: k.slice(5), // MM
    avgCfp: v.weight ? v.weightedCfp / v.weight : null,
    avgRecycled: v.weight ? v.weightedRecycled / v.weight : null,
  }))
}

function scoreAgainstTarget(
  actual: number,
  target: number,
  better: 'lower' | 'higher',
): { tier: 'success' | 'warn' | 'critical'; deltaPct: number } {
  const deltaPct = ((actual - target) / target) * 100
  const onTrack = better === 'lower' ? actual <= target : actual >= target
  const close = better === 'lower' ? actual <= target * 1.1 : actual >= target * 0.9
  if (onTrack) return { tier: 'success', deltaPct }
  if (close) return { tier: 'warn', deltaPct }
  return { tier: 'critical', deltaPct }
}

const TIER_TONE = { success: 'good', warn: 'warn', critical: 'bad' } as const

function StatusChip({ tier }: { tier: 'success' | 'warn' | 'critical' }) {
  if (tier === 'success') return <span className="chip chip-success">On target</span>
  if (tier === 'warn') return <span className="chip chip-warn">Watch</span>
  return <span className="chip chip-danger">Off target</span>
}

function Legend({ items }: { items: { color: string; label: string; dashed?: boolean }[] }) {
  return (
    <ul className="hidden flex-wrap gap-3 sm:flex">
      {items.map((l) => (
        <li key={l.label} className="flex items-center gap-1.5 text-[12px] text-[var(--fg-subtle)]">
          <span
            className="inline-block w-3.5"
            style={{ borderTop: `2px ${l.dashed ? 'dashed' : 'solid'} ${l.color}` }}
          />
          {l.label}
        </li>
      ))}
    </ul>
  )
}
