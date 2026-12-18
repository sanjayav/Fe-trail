import {
  Kpi,
  KpiStrip,
  Meter,
  PageHeader,
  Panel,
  TableEmpty,
  TableScroll,
  fmtTonnesFromKg,
} from '@/components/portal/PageParts'
import { fetchCarbonAggregate } from '@/lib/customer-api'

export default async function CarbonPage() {
  const data = await fetchCarbonAggregate()

  const total = data.items.reduce((s, i) => s + i.embodiedTonnesCo2e, 0)
  const totalCount = data.items.reduce((s, i) => s + i.count, 0)
  const overallAvg =
    data.items.length === 0
      ? 0
      : data.items.reduce((s, i) => s + i.avgCfpKgCo2ePerTonne * i.count, 0) /
        Math.max(totalCount, 1)
  const reductionVsIndustry = data.industryAverageKgCo2ePerTonne
    ? Math.round((1 - overallAvg / data.industryAverageKgCo2ePerTonne) * 100)
    : 0
  const hasData = data.items.length > 0

  // Bars are scaled to the industry average so the visual is anchored to a
  // meaningful baseline, not to whichever brand happens to be highest.
  const max = data.industryAverageKgCo2ePerTonne

  return (
    <div className="page">
      <PageHeader
        title="Carbon footprint"
        lede="Cradle-to-gate product carbon footprint per brand (ISO 14067, TfS PCF v3.0). Use the embodied tonnes for your Scope 3 category 1 reporting."
      />

      <KpiStrip label="Carbon summary">
        <Kpi
          label="Weighted average"
          value={hasData ? Math.round(overallAvg).toLocaleString() : '—'}
          unit={hasData ? 'kg CO₂e/t' : undefined}
          meta={
            hasData && reductionVsIndustry > 0
              ? `${reductionVsIndustry}% below industry average`
              : hasData
                ? 'At or above industry average'
                : 'No passports yet'
          }
          tone={hasData && reductionVsIndustry > 0 ? 'good' : undefined}
        />
        <Kpi
          label="Embodied CO₂e"
          value={Math.round(total).toLocaleString()}
          unit="t"
          meta="Sum across passports"
        />
        <Kpi label="Passports analysed" value={totalCount.toLocaleString()} />
        <Kpi
          label="Industry average"
          value={data.industryAverageKgCo2ePerTonne.toLocaleString()}
          unit="kg CO₂e/t"
          meta="Reference baseline"
        />
      </KpiStrip>

      <Panel
        title="By brand"
        sub={`Average PCF per brand · bars scaled to the ${data.industryAverageKgCo2ePerTonne.toLocaleString()} kg CO₂e/t industry average`}
        flush
      >
        <TableScroll>
          <table className="data-table">
            <thead>
              <tr>
                <th>Brand</th>
                <th>Avg CFP (kg CO₂e/t)</th>
                <th className="!text-right">Range</th>
                <th className="!text-right">Passports</th>
                <th className="!text-right">Mass (t)</th>
                <th className="!text-right">Embodied CO₂e (t)</th>
              </tr>
            </thead>
            <tbody className="tabular">
              {data.items.map((it) => (
                <tr key={it.brand}>
                  <td className="whitespace-nowrap font-medium !text-[var(--fg-default)]">
                    {it.brand}
                  </td>
                  <td>
                    <span className="inline-flex items-center gap-3">
                      <Meter pct={(it.avgCfpKgCo2ePerTonne / max) * 100} className="w-40" />
                      <span className="!text-[var(--fg-default)]">
                        {Math.round(it.avgCfpKgCo2ePerTonne).toLocaleString()}
                      </span>
                    </span>
                  </td>
                  <td className="whitespace-nowrap text-right">
                    {Math.round(it.minCfpKgCo2ePerTonne).toLocaleString()}–
                    {Math.round(it.maxCfpKgCo2ePerTonne).toLocaleString()}
                  </td>
                  <td className="text-right">{it.count.toLocaleString()}</td>
                  <td className="text-right">{fmtTonnesFromKg(it.totalWeightKg)}</td>
                  <td className="text-right !text-[var(--fg-default)]">
                    {Math.round(it.embodiedTonnesCo2e).toLocaleString()}
                  </td>
                </tr>
              ))}
              {data.items.length === 0 && (
                <TableEmpty colSpan={6} title="No passports received yet" />
              )}
            </tbody>
          </table>
        </TableScroll>
      </Panel>
    </div>
  )
}
