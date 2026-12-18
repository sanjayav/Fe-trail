import { Chip } from '@/components/console/Chip'
import { PageHeader } from '@/components/console/PageHeader'
import { RoleFrame } from '@/components/console/RoleFrame'
import { listAuditEntries, listDpps } from '@/lib/api'

export const dynamic = 'force-dynamic'

/**
 * Authority Dashboard · read-only regulator surface (SDD §11).
 *
 * Auth: the calling principal must hold the `authority` role JWT, with the
 * `tnt` claim pinning the tenant under examination. The API enforces this
 * via `require_authority` on tier=authority reads; if the bearer token is
 * missing or wrong-role this page returns empty data with a clear notice.
 */
export default async function AuthorityPage() {
  const [list, audit] = await Promise.all([
    listDpps({ limit: 100 }),
    listAuditEntries({ limit: 100 }),
  ])

  const latest = list.items[0]?.issuedAt
    ? new Date(list.items[0].issuedAt).toISOString().slice(0, 10)
    : null

  return (
    <RoleFrame surface="Authority access">
      <PageHeader
        title="Market surveillance"
        lede="Credential-gated read of every issued passport, the audit log and tamper-evidence checks for customs, CBAM and market-surveillance authorities. Data is scoped to the tenant declared in your authority token."
      />

      <section className="kpi-strip mb-6 max-md:!grid-flow-row max-md:[&>*+*]:!border-l-0 max-md:[&>*+*]:border-t max-md:[&>*+*]:border-[var(--surface-divider)]" aria-label="Summary">
        <div className="kpi">
          <p className="kpi-label">Issued passports</p>
          <p className="kpi-value">{list.total.toLocaleString()}</p>
        </div>
        <div className="kpi">
          <p className="kpi-label">Audit entries</p>
          <p className="kpi-value">{audit.items.length.toLocaleString()}</p>
          <p className="kpi-meta">Most recent page</p>
        </div>
        <div className="kpi">
          <p className="kpi-label">Latest issuance</p>
          <p className="kpi-value">{latest ?? '—'}</p>
        </div>
      </section>

      <section className="panel mb-6">
        <header className="panel-head">
          <div>
            <p className="panel-title">Recently issued</p>
            <p className="panel-sub">
              {list.items.length > 25
                ? `Showing 25 of ${list.total.toLocaleString()} · bulk export by jurisdiction lands in Sprint 7`
                : `${list.items.length} passport${list.items.length === 1 ? '' : 's'}`}
            </p>
          </div>
        </header>
        {list.items.length === 0 ? (
          <Empty
            title="No passports visible"
            body="Either none have been issued yet, or your authority token is missing the matching tenant claim."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>UPI</th>
                  <th>Product</th>
                  <th>Form</th>
                  <th className="!text-right">Carbon footprint</th>
                  <th className="!text-right">Recycled</th>
                  <th>State</th>
                  <th>Issued</th>
                </tr>
              </thead>
              <tbody>
                {list.items.slice(0, 25).map((d) => (
                  <tr key={d.upi}>
                    <td className="max-w-[280px]">
                      <span className="ident block truncate" title={d.upi}>
                        {d.upi}
                      </span>
                    </td>
                    <td className="whitespace-nowrap !text-[var(--fg-default)]">{d.brand}</td>
                    <td className="whitespace-nowrap">{d.form}</td>
                    <td className="tabular whitespace-nowrap text-right !text-[var(--fg-default)]">
                      {Math.round(d.cfpKgCo2ePerTonne).toLocaleString()}
                      <span className="ml-1 text-[12px] text-[var(--fg-subtle)]">kg CO₂e/t</span>
                    </td>
                    <td className="tabular whitespace-nowrap text-right">
                      {d.recycledContentPct.toFixed(1)}%
                    </td>
                    <td>
                      <Chip tone={d.state === 'published' ? 'success' : 'neutral'}>
                        {d.state}
                      </Chip>
                    </td>
                    <td className="tabular whitespace-nowrap">
                      {d.issuedAt ? d.issuedAt.slice(0, 10) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel">
        <header className="panel-head">
          <div>
            <p className="panel-title">Recent audit entries</p>
            <p className="panel-sub">Hash-chained · newest first</p>
          </div>
        </header>
        {audit.items.length === 0 ? (
          <Empty
            title="No audit entries visible"
            body="Nothing has been recorded for this tenant yet, or your token does not grant audit read."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Time (UTC)</th>
                  <th>Action</th>
                  <th>Target</th>
                  <th>Actor</th>
                  <th>Hash</th>
                </tr>
              </thead>
              <tbody>
                {audit.items.slice(0, 20).map((a) => (
                  <tr key={a.id}>
                    <td className="tabular whitespace-nowrap">
                      {a.occurredAt.slice(0, 19).replace('T', ' ')}
                    </td>
                    <td className="whitespace-nowrap !text-[var(--fg-default)]">{a.action}</td>
                    <td className="max-w-[320px]">
                      <span className="block truncate" title={a.targetId ?? undefined}>
                        {a.targetKind}
                        {a.targetId ? <span className="ident"> · {a.targetId}</span> : null}
                      </span>
                    </td>
                    <td className="max-w-[220px]">
                      <span className="block truncate">{a.actorId ?? a.actorKind}</span>
                    </td>
                    <td>
                      <span className="ident" title={a.currentHash}>
                        {a.currentHash.slice(0, 12)}…
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </RoleFrame>
  )
}

function Empty({ title, body }: { title: string; body: string }) {
  return (
    <div className="px-6 py-12 text-center">
      <p className="text-[14px] font-medium text-[var(--fg-default)]">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-[13px] text-[var(--fg-subtle)]">{body}</p>
    </div>
  )
}
