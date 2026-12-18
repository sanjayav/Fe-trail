import type { Route } from 'next'
import Link from 'next/link'
import { ChevronRight, ClipboardList, FileSignature, History, Layers } from 'lucide-react'

import {
  BlockEmpty,
  Kpi,
  KpiStrip,
  PageHeader,
  Panel,
  TableScroll,
} from '@/components/portal/PageParts'
import { CredentialStateChip } from '@/components/verifier/CredentialStateChip'
import { listMyCredentials } from '@/lib/verifier-api'

export default async function VerifierLanding() {
  const data = await listMyCredentials()

  const active = data.items.filter((c) => c.state === 'active').length
  const superseded = data.items.filter((c) => c.state === 'superseded').length
  const revoked = data.items.filter((c) => c.state === 'revoked').length
  const brands = new Set(data.items.map((c) => c.brand)).size
  const recent = [...data.items].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5)

  const shortcuts = [
    {
      href: '/verifier/issue',
      title: 'Issue credential',
      description: 'Publish an annual CFP statement; supersedes the prior one for that brand',
      icon: FileSignature,
    },
    {
      href: '/verifier/credentials',
      title: 'My credentials',
      description: 'Roll forward, revoke or inspect signature continuity',
      icon: Layers,
    },
    {
      href: '/verifier/audit',
      title: 'Audit trail',
      description: 'Every issue, supersede, revoke and rollover, hash-chained to your DID',
      icon: History,
    },
    {
      href: '/verifier/audits',
      title: 'Audits & samples',
      description: 'ISO 19011 surveillance plan and ISO 2859-1 sampling reference',
      icon: ClipboardList,
    },
  ]

  return (
    <div className="page">
      <PageHeader
        title="Overview"
        lede="Credentials you issue are signed into the platform reference store, roll forward to active passports on demand, and stay independently verifiable from the audit log."
        actions={
          <Link href={'/verifier/issue' as Route} className="btn-primary">
            <FileSignature className="h-3.5 w-3.5" />
            Issue credential
          </Link>
        }
      />

      <KpiStrip label="Credential summary">
        <Kpi label="Active credentials" value={active} meta={active === 0 ? 'None issued yet' : undefined} />
        <Kpi label="Superseded" value={superseded} meta="Historical record retained" />
        <Kpi label="Revoked" value={revoked} tone={revoked > 0 ? 'bad' : undefined} />
        <Kpi label="Brands covered" value={brands} />
      </KpiStrip>

      <section className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Panel
          title="Recent credentials"
          sub={`${data.items.length} on file`}
          actions={
            data.items.length > 0 ? (
              <Link
                href={'/verifier/credentials' as Route}
                className="text-[13px] font-medium text-[var(--color-accent)] hover:underline"
              >
                View all
              </Link>
            ) : undefined
          }
          flush
        >
          {recent.length === 0 ? (
            <BlockEmpty
              title="No credentials issued yet"
              hint="Issue your first annual CFP statement to start the ledger. You can then roll it forward to matching passports."
              action={
                <Link href={'/verifier/issue' as Route} className="btn-ghost">
                  Issue credential
                </Link>
              }
            />
          ) : (
            <TableScroll>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Brand</th>
                    <th className="!text-right">Value (kg CO₂e/t)</th>
                    <th>State</th>
                    <th>Issued</th>
                  </tr>
                </thead>
                <tbody className="tabular">
                  {recent.map((c) => (
                    <tr key={c.id}>
                      <td className="whitespace-nowrap">
                        <Link
                          href={`/verifier/credentials/${c.id}` as Route}
                          className="font-medium text-[var(--fg-default)] hover:text-[var(--color-accent)]"
                        >
                          {c.brand}
                        </Link>
                      </td>
                      <td className="text-right !text-[var(--fg-default)]">
                        {Math.round(c.valueKgCo2ePerTonne).toLocaleString()}
                      </td>
                      <td>
                        <CredentialStateChip state={c.state} />
                      </td>
                      <td className="whitespace-nowrap">{c.createdAt.slice(0, 10)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
          )}
        </Panel>

        <Panel title="Shortcuts" flush>
          <ul className="divide-y divide-[var(--surface-divider)]">
            {shortcuts.map((s) => (
              <li key={s.href}>
                <Link
                  href={s.href as Route}
                  className="group flex items-center gap-3 px-[18px] py-3 transition-colors hover:bg-[var(--surface-hover)]"
                >
                  <s.icon className="h-4 w-4 shrink-0 text-[var(--fg-subtle)]" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13.5px] font-medium text-[var(--fg-default)]">
                      {s.title}
                    </span>
                    <span className="block text-[12.5px] text-[var(--fg-subtle)]">{s.description}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[var(--fg-faint)] group-hover:text-[var(--fg-muted)]" />
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      </section>
    </div>
  )
}
