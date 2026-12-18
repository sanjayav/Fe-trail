import Link from 'next/link'

import { Chip } from '@/components/console/Chip'
import { PageHeader } from '@/components/console/PageHeader'
import { listVerifierRegistry, type VerifierRegistryEntry } from '@/lib/api'

export const dynamic = 'force-dynamic'

export default async function VerifiersPage() {
  const items = await listVerifierRegistry()

  const totalActive = items.reduce((acc, v) => acc + v.stateCounts.active, 0)
  const totalDependent = items.reduce((acc, v) => acc + v.dependentDppCount, 0)

  return (
    <div className="page">
      <PageHeader
        title="External verifiers"
        lede="Third-party assurance bodies whose signed credentials back the carbon figures on your passports."
      />

      {items.length > 0 ? (
        <section className="kpi-strip mb-6 max-md:!grid-flow-row max-md:[&>*+*]:!border-l-0 max-md:[&>*+*]:border-t max-md:[&>*+*]:border-[var(--surface-divider)]" aria-label="Verifier totals">
          <div className="kpi">
            <p className="kpi-label">Verifiers</p>
            <p className="kpi-value">{items.length.toLocaleString()}</p>
          </div>
          <div className="kpi">
            <p className="kpi-label">Active credentials</p>
            <p className="kpi-value">{totalActive.toLocaleString()}</p>
          </div>
          <div className="kpi">
            <p className="kpi-label">Dependent passports</p>
            <p className="kpi-value">{totalDependent.toLocaleString()}</p>
            <p className="kpi-meta">Cite one of these signatures</p>
          </div>
        </section>
      ) : null}

      {items.length === 0 ? (
        <EmptyState />
      ) : (
        <div className={`grid grid-cols-1 gap-6 ${items.length > 1 ? 'xl:grid-cols-2' : ''}`}>
          {items.map((v) => (
            <VerifierCard key={v.verifierDid} verifier={v} />
          ))}
        </div>
      )}
    </div>
  )
}

function VerifierCard({ verifier: v }: { verifier: VerifierRegistryEntry }) {
  const today = new Date().toISOString().slice(0, 10)
  const expiring = v.latestPeriodTo && v.latestPeriodTo < today

  return (
    <article className="panel flex flex-col">
      <header className="flex items-start justify-between gap-4 border-b border-[var(--surface-divider)] px-[18px] py-4">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-[var(--fg-default)]">{v.verifierName}</h2>
          <p className="mt-0.5 truncate text-[13px]" title={v.verifierDid}>
            <span className="ident">{v.verifierDid}</span>
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {v.stateCounts.active > 0 && <Chip tone="success">{v.stateCounts.active} active</Chip>}
            {v.stateCounts.superseded > 0 && (
              <Chip tone="neutral">{v.stateCounts.superseded} superseded</Chip>
            )}
            {v.stateCounts.revoked > 0 && (
              <Chip tone="critical">{v.stateCounts.revoked} revoked</Chip>
            )}
            {expiring && (
              <Chip tone="warning">Latest period ended {v.latestPeriodTo}</Chip>
            )}
          </div>
        </div>
        <div className="shrink-0 text-right">
          <p className="tabular font-[family-name:var(--font-display)] text-[22px] font-semibold leading-none text-[var(--fg-default)]">
            {v.dependentDppCount.toLocaleString()}
          </p>
          <p className="mt-1 text-[12px] text-[var(--fg-subtle)]">dependent passports</p>
        </div>
      </header>

      <div className="flex-1 overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th>Product</th>
              <th>Period</th>
              <th className="!text-right">Value</th>
              <th>State</th>
            </tr>
          </thead>
          <tbody>
            {v.brands.slice(0, 6).map((b) => (
              <tr key={b.id}>
                <td className="whitespace-nowrap font-medium !text-[var(--fg-default)]">{b.brand}</td>
                <td className="tabular whitespace-nowrap">
                  {b.periodFrom} → {b.periodTo}
                </td>
                <td className="tabular whitespace-nowrap text-right">
                  {Math.round(b.valueKgCo2ePerTonne).toLocaleString()}
                  <span className="ml-1 text-[12px] text-[var(--fg-subtle)]">kg CO₂e/t</span>
                </td>
                <td>
                  <Chip
                    tone={
                      b.state === 'active' ? 'success' : b.state === 'revoked' ? 'critical' : 'neutral'
                    }
                  >
                    {b.state}
                  </Chip>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {v.brands.length > 6 && (
        <p className="border-t border-[var(--surface-divider)] px-[18px] py-2 text-[12px] text-[var(--fg-subtle)]">
          + {v.brands.length - 6} earlier credential{v.brands.length - 6 === 1 ? '' : 's'} in history
        </p>
      )}

      <footer className="flex items-center justify-between gap-3 border-t border-[var(--surface-divider)] px-[18px] py-3 text-[13px]">
        <span className="truncate text-[12px] text-[var(--fg-subtle)]">
          {v.latestStatementRef ? (
            <>
              Latest statement <span className="ident">{v.latestStatementRef}</span>
            </>
          ) : (
            'No active credential'
          )}
        </span>
        <Link
          href={`/console/audit?actorKind=external_verifier`}
          className="shrink-0 font-medium text-[var(--color-accent)] hover:underline"
        >
          Activity in audit log →
        </Link>
      </footer>
    </article>
  )
}

function EmptyState() {
  return (
    <div className="panel px-8 py-14 text-center">
      <p className="text-[14px] font-medium text-[var(--fg-default)]">No external verifiers yet</p>
      <p className="mx-auto mt-1 max-w-md text-[13px] text-[var(--fg-subtle)]">
        Once a verifier (DNV, Bureau Veritas, ASI, a notified body) issues their first credential on
        this tenant, they will appear here.
      </p>
    </div>
  )
}
