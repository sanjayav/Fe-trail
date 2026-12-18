import type { Route } from 'next'
import Link from 'next/link'
import { FileSignature } from 'lucide-react'

import { PageHeader, Panel, TableEmpty, TableScroll } from '@/components/portal/PageParts'
import { CredentialStateChip } from '@/components/verifier/CredentialStateChip'
import { listMyCredentials } from '@/lib/verifier-api'

export default async function CredentialsListPage() {
  const data = await listMyCredentials()

  return (
    <div className="page">
      <PageHeader
        title="My credentials"
        lede="Every CFP statement you have issued, with its state and the passports it governs."
        actions={
          <Link href={'/verifier/issue' as Route} className="btn-primary">
            <FileSignature className="h-3.5 w-3.5" />
            Issue credential
          </Link>
        }
      />

      <Panel title="Issuance ledger" sub={`${data.items.length} credential${data.items.length === 1 ? '' : 's'}`} flush>
        <TableScroll>
          <table className="data-table">
            <thead>
              <tr>
                <th>Brand</th>
                <th>Period</th>
                <th className="!text-right">Value (kg CO₂e/t)</th>
                <th>Statement</th>
                <th>Assurance</th>
                <th>State</th>
                <th>Issued</th>
                <th />
              </tr>
            </thead>
            <tbody className="tabular">
              {data.items.length === 0 && (
                <TableEmpty
                  colSpan={8}
                  title="No credentials issued yet"
                  hint={
                    <>
                      <Link href={'/verifier/issue' as Route} className="font-medium text-[var(--color-accent)] hover:underline">
                        Issue a credential
                      </Link>{' '}
                      to publish your first annual CFP statement.
                    </>
                  }
                />
              )}
              {data.items.map((c) => (
                <tr key={c.id}>
                  <td className="whitespace-nowrap font-medium !text-[var(--fg-default)]">{c.brand}</td>
                  <td className="whitespace-nowrap">
                    {c.periodFrom} → {c.periodTo}
                  </td>
                  <td className="text-right !text-[var(--fg-default)]">
                    {Math.round(c.valueKgCo2ePerTonne).toLocaleString()}
                  </td>
                  <td>
                    <span className="ident whitespace-nowrap">{c.statementRef}</span>
                  </td>
                  <td className="capitalize">{c.assuranceLevel}</td>
                  <td>
                    <CredentialStateChip state={c.state} />
                  </td>
                  <td className="whitespace-nowrap">{c.createdAt.slice(0, 10)}</td>
                  <td className="text-right">
                    <Link
                      href={`/verifier/credentials/${c.id}` as Route}
                      className="whitespace-nowrap font-medium text-[var(--color-accent)] hover:underline"
                    >
                      Review
                    </Link>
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
