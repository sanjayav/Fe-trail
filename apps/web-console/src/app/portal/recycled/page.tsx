import {
  Kpi,
  KpiStrip,
  Meter,
  PageHeader,
  Panel,
  TableEmpty,
  TableScroll,
  fmtTonnes,
  fmtTonnesFromKg,
} from '@/components/portal/PageParts'
import { fetchRecycledAggregate } from '@/lib/customer-api'

export default async function RecycledPage() {
  const data = await fetchRecycledAggregate()

  const max = data.items.length ? Math.max(...data.items.map((i) => i.recycledPct)) : 100
  const recycledTotal = data.items.reduce((s, i) => s + i.recycledTonnes, 0)

  return (
    <div className="page">
      <PageHeader
        title="Recycled content"
        lede="Secondary (recycled) zinc and lead declared on each passport, mass-weighted per brand. Use it for recycled-content claims and supplier targets."
      />

      <KpiStrip label="Recycled content summary">
        <Kpi
          label="Weighted average"
          value={data.weightedAvgRecycledPct.toFixed(1)}
          unit="%"
          meta="Weighted by mass"
        />
        <Kpi label="Total mass" value={fmtTonnesFromKg(data.totalWeightKg)} unit="t" />
        <Kpi
          label="Recycled mass"
          value={fmtTonnes(recycledTotal)}
          unit="t"
          meta={`Across ${data.items.length} brand${data.items.length === 1 ? '' : 's'}`}
        />
      </KpiStrip>

      <Panel title="By brand" sub="Bars relative to the highest-scoring brand" flush>
        <TableScroll>
          <table className="data-table">
            <thead>
              <tr>
                <th>Brand</th>
                <th className="!text-right">Total mass (t)</th>
                <th className="!text-right">Recycled (t)</th>
                <th>Recycled share</th>
              </tr>
            </thead>
            <tbody className="tabular">
              {data.items.length === 0 && (
                <TableEmpty colSpan={4} title="No passports received yet" />
              )}
              {data.items.map((it) => (
                <tr key={it.brand}>
                  <td className="whitespace-nowrap font-medium !text-[var(--fg-default)]">
                    {it.brand}
                  </td>
                  <td className="text-right">{fmtTonnesFromKg(it.totalWeightKg)}</td>
                  <td className="text-right">{fmtTonnes(it.recycledTonnes)}</td>
                  <td>
                    <span className="inline-flex items-center gap-3">
                      <Meter
                        pct={max ? (it.recycledPct / max) * 100 : 0}
                        color="var(--chart-2)"
                        className="w-40"
                      />
                      <span className="w-12 text-right !text-[var(--fg-default)]">
                        {it.recycledPct.toFixed(1)}%
                      </span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      </Panel>
    </div>
  )
}
