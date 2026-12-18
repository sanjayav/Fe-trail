import { Chip } from '@/components/console/Chip'
import { PageHeader } from '@/components/console/PageHeader'
import { RoleFrame } from '@/components/console/RoleFrame'
import { fetchPlatformOverview, fetchTrustList, listTenantsAdmin } from '@/lib/admin-api'

export const dynamic = 'force-dynamic'

const PENDING = [
  'Tenant provisioning wizard with first-run config',
  'Stripe Billing for subscription tier and usage metering',
  'Per-tenant feature flag matrix',
  'Schema manifest version manager (DPP 1.0 → 4)',
  'Editable trust list with revocation propagation',
  'Tenant impersonation log and on-call runbooks',
]

export default async function AdminPage() {
  const [overview, tenants, trust] = await Promise.all([
    fetchPlatformOverview(),
    listTenantsAdmin(),
    fetchTrustList(),
  ])

  return (
    <RoleFrame surface="Platform admin">
      <PageHeader
        title="Platform overview"
        lede="Read-only view of every tenant, active verifier credentials and the trust list of issuer DIDs. Provisioning and billing land in Sprint 8 — until then, manage tenants via the migration and KMS path."
      />

      <section className="kpi-strip mb-6 max-md:!grid-flow-row max-md:[&>*+*]:!border-l-0 max-md:[&>*+*]:border-t max-md:[&>*+*]:border-[var(--surface-divider)]" aria-label="Platform totals">
        <div className="kpi">
          <p className="kpi-label">Tenants</p>
          <p className="kpi-value">{(overview?.tenants ?? 0).toLocaleString()}</p>
        </div>
        <div className="kpi">
          <p className="kpi-label">Passports issued</p>
          <p className="kpi-value">{(overview?.dpps ?? 0).toLocaleString()}</p>
        </div>
        <div className="kpi">
          <p className="kpi-label">Active credentials</p>
          <p className="kpi-value">{(overview?.activeCredentials ?? 0).toLocaleString()}</p>
        </div>
      </section>

      <section className="panel mb-6">
        <header className="panel-head">
          <div>
            <p className="panel-title">Tenants</p>
            <p className="panel-sub">
              {tenants.length} tenant{tenants.length === 1 ? '' : 's'}
            </p>
          </div>
        </header>
        {tenants.length === 0 ? (
          <Empty
            title="No tenants yet"
            body="Provision one via the migration and a manual seed. Auto-provisioning lands in Sprint 8."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Tenant</th>
                  <th>Slug</th>
                  <th>Tier</th>
                  <th>Status</th>
                  <th className="!text-right">Passports</th>
                  <th className="!text-right">Active credentials</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {tenants.map((t) => (
                  <tr key={t.id}>
                    <td className="whitespace-nowrap font-medium !text-[var(--fg-default)]">
                      {t.legalName}
                    </td>
                    <td>
                      <span className="ident">{t.slug}</span>
                    </td>
                    <td className="whitespace-nowrap capitalize">{t.tier}</td>
                    <td>
                      <Chip tone={t.status === 'active' ? 'success' : 'neutral'}>{t.status}</Chip>
                    </td>
                    <td className="tabular text-right">{t.dppCount.toLocaleString()}</td>
                    <td className="tabular text-right">{t.activeCredentialCount}</td>
                    <td className="tabular whitespace-nowrap">{t.createdAt.slice(0, 10)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel mb-6">
        <header className="panel-head">
          <div>
            <p className="panel-title">Trust list</p>
            <p className="panel-sub">
              Verifier DIDs that have issued a credential on the platform · the authoritative
              ledger until the editable allow-list ships
            </p>
          </div>
        </header>
        {trust.length === 0 ? (
          <Empty title="No verifiers yet" body="No verifier has signed a credential on this platform." />
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Verifier</th>
                  <th>DID</th>
                  <th className="!text-right">Credentials</th>
                  <th>Latest</th>
                </tr>
              </thead>
              <tbody>
                {trust.map((v) => (
                  <tr key={v.did}>
                    <td className="whitespace-nowrap font-medium !text-[var(--fg-default)]">
                      {v.name}
                    </td>
                    <td className="max-w-[420px]">
                      <span className="ident block truncate" title={v.did}>
                        {v.did}
                      </span>
                    </td>
                    <td className="tabular text-right">{v.credentials}</td>
                    <td className="tabular whitespace-nowrap">
                      {v.latest ? v.latest.slice(0, 10) : '—'}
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
            <p className="panel-title">Planned for Sprint 8</p>
            <p className="panel-sub">Not available yet</p>
          </div>
        </header>
        <ul className="grid grid-cols-1 gap-x-8 gap-y-2 px-[18px] py-4 text-[13px] text-[var(--fg-muted)] md:grid-cols-2">
          {PENDING.map((p) => (
            <li key={p} className="flex items-start gap-2">
              <span
                className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--fg-faint)]"
                aria-hidden
              />
              {p}
            </li>
          ))}
        </ul>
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
