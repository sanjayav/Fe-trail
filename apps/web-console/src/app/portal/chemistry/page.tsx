import { ArrowUpRight, Beaker } from 'lucide-react'

import { PageHeader, Panel, TableEmpty, TableScroll } from '@/components/portal/PageParts'
import { listCustomerDpps } from '@/lib/customer-api'

export default async function ChemistryPage() {
  const list = await listCustomerDpps({ limit: 200 })

  return (
    <div className="page">
      <PageHeader
        title="Chemistry & MTC"
        lede="Grade, product form and mill test certificate for every passport you receive — zinc to IS 209, lead to IS 27."
      />

      <div className="mb-6 flex items-start gap-3 rounded-[var(--radius-lg)] border border-[var(--surface-border)] bg-[var(--surface-raised)] px-4 py-3">
        <Beaker className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fg-subtle)]" />
        <div className="text-[13px] leading-relaxed">
          <p className="font-medium text-[var(--fg-default)]">Full chemistry ships at DPP 1.5</p>
          <p className="text-[var(--fg-muted)]">
            Per-batch elemental composition (Zn, Pb, Cd, Fe, Cu, Sn, Al), smelter of origin and
            IMDS-format export need live MES integration. The schema is locked; Hindustan Zinc
            enables it through the version-upgrade workflow. Today each row links to the
            passport and its referenced MTC.
          </p>
        </div>
      </div>

      <Panel title="Passports" sub={`${list.items.length} received`} flush>
        <TableScroll>
          <table className="data-table">
            <thead>
              <tr>
                <th>UPI</th>
                <th>Grade</th>
                <th>Brand</th>
                <th>Form</th>
                <th className="!text-right">Mass (kg)</th>
                <th className="!text-right">MTC</th>
              </tr>
            </thead>
            <tbody>
              {list.items.length === 0 && (
                <TableEmpty
                  colSpan={6}
                  title="No passports received yet"
                  hint="Grade and MTC references appear here for every passport Hindustan Zinc sends you."
                />
              )}
              {list.items.map((r) => (
                <tr key={r.upi}>
                  <td>
                    <span className="ident block max-w-[280px] truncate" title={r.upi}>
                      {r.upi}
                    </span>
                  </td>
                  <td className="whitespace-nowrap !text-[var(--fg-default)]">{r.alloy}</td>
                  <td className="whitespace-nowrap">{r.brand}</td>
                  <td className="whitespace-nowrap capitalize">{r.form.replace(/_/g, ' ')}</td>
                  <td className="tabular text-right">{Math.round(r.weightKg).toLocaleString()}</td>
                  <td className="text-right">
                    {r.digitalLinkUrl ? (
                      <a
                        href={r.digitalLinkUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 whitespace-nowrap font-medium text-[var(--color-accent)] hover:underline"
                      >
                        View passport <ArrowUpRight className="h-3 w-3" />
                      </a>
                    ) : (
                      <span className="text-[var(--fg-subtle)]">Not linked</span>
                    )}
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
