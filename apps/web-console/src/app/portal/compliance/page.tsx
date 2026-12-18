import {
  Kpi,
  KpiStrip,
  Meter,
  PageHeader,
  Panel,
  TableEmpty,
  TableScroll,
} from '@/components/portal/PageParts'
import { fetchComplianceSummary } from '@/lib/customer-api'

export default async function CompliancePage() {
  const data = await fetchComplianceSummary()

  const fullCoverage = data.items.filter((i) => i.coveragePct === 100).length
  const partial = data.items.filter((i) => i.coveragePct > 0 && i.coveragePct < 100).length
  const gaps = data.items.filter((i) => i.coveragePct === 0).length
  const tracked = data.items.length

  return (
    <div className="page">
      <PageHeader
        title="Compliance"
        lede="Regulatory and certification coverage across the passports you receive — BIS, REACH, RoHS, CBAM, EPD and the ISO management systems."
      />

      <KpiStrip label="Compliance summary">
        <Kpi
          label="Passports covered"
          value={data.totalDpps.toLocaleString()}
          meta={data.totalDpps === 0 ? 'None received yet' : undefined}
        />
        <Kpi
          label="Full coverage"
          value={fullCoverage}
          meta={`of ${tracked} programme${tracked === 1 ? '' : 's'}`}
          tone={tracked > 0 && fullCoverage === tracked ? 'good' : undefined}
        />
        <Kpi
          label="Partial coverage"
          value={partial}
          meta={partial > 0 ? 'Needs follow-up' : 'Nothing outstanding'}
          tone={partial > 0 ? 'warn' : undefined}
        />
        <Kpi
          label="Gaps"
          value={gaps}
          meta={gaps === 0 ? 'All clear' : 'Requires action'}
          tone={gaps === 0 ? (tracked > 0 ? 'good' : undefined) : 'bad'}
        />
      </KpiStrip>

      <Panel title="Programmes" sub="Coverage is the share of passports carrying a valid claim" flush>
        <TableScroll>
          <table className="data-table">
            <thead>
              <tr>
                <th>Programme</th>
                <th>Status</th>
                <th>Coverage</th>
                <th className="!text-right">Compliant</th>
                <th className="!text-right">Pending</th>
                <th className="!text-right">Gaps</th>
              </tr>
            </thead>
            <tbody className="tabular">
              {data.items.length === 0 && (
                <TableEmpty
                  colSpan={6}
                  title="No passports received yet"
                  hint="Coverage appears here once Hindustan Zinc issues and sends your first passport."
                />
              )}
              {data.items.map((item) => {
                const full = item.coveragePct === 100
                const none = item.coveragePct === 0
                return (
                  <tr key={item.name}>
                    <td className="whitespace-nowrap font-medium !text-[var(--fg-default)]">
                      {item.name}
                    </td>
                    <td>
                      {full ? (
                        <span className="chip chip-success">Compliant</span>
                      ) : none ? (
                        <span className="chip chip-danger">Gap</span>
                      ) : (
                        <span className="chip chip-warn">Partial</span>
                      )}
                    </td>
                    <td>
                      <span className="inline-flex items-center gap-3">
                        <Meter
                          pct={item.coveragePct}
                          color={
                            full
                              ? 'var(--status-success-fg)'
                              : none
                                ? 'var(--status-danger-fg)'
                                : 'var(--color-trail-amber)'
                          }
                        />
                        <span className="w-10 text-right !text-[var(--fg-default)]">
                          {item.coveragePct.toFixed(0)}%
                        </span>
                      </span>
                    </td>
                    <td className="text-right !text-[var(--fg-default)]">
                      {item.compliant.toLocaleString()}
                    </td>
                    <td className="text-right">{item.pending.toLocaleString()}</td>
                    <td className="text-right">{item.nonCompliant.toLocaleString()}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </TableScroll>
      </Panel>
    </div>
  )
}
