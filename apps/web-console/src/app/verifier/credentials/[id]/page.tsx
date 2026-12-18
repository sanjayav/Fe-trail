import type { Route } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'

import {
  Kpi,
  KpiStrip,
  PageHeader,
  Panel,
  TableScroll,
} from '@/components/portal/PageParts'
import { CredentialActions } from '@/components/verifier/CredentialActions'
import { CredentialStateChip } from '@/components/verifier/CredentialStateChip'
import { fetchAffectedDpps, listMyCredentials } from '@/lib/verifier-api'

interface PageProps {
  params: Promise<{ id: string }>
}

export default async function CredentialDetailPage({ params }: PageProps) {
  const { id } = await params
  const credentialId = Number(id)
  if (!Number.isInteger(credentialId)) notFound()

  const [list, affected] = await Promise.all([listMyCredentials(), fetchAffectedDpps(credentialId)])
  const credential = list.items.find((c) => c.id === credentialId)
  if (!credential) notFound()

  const affectedCount = affected?.byBrandCount ?? 0

  return (
    <div className="page">
      <Link
        href={'/verifier/credentials' as Route}
        className="mb-3 inline-flex items-center gap-1 text-[13px] text-[var(--fg-subtle)] hover:text-[var(--fg-default)]"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> My credentials
      </Link>
      <PageHeader
        eyebrow={`Credential #${credential.id}`}
        title={
          <span className="inline-flex flex-wrap items-center gap-3">
            {credential.brand}
            <CredentialStateChip state={credential.state} />
          </span>
        }
        lede={
          <>
            <span className="tabular font-medium text-[var(--fg-default)]">
              {Math.round(credential.valueKgCo2ePerTonne).toLocaleString()} kg CO₂e/t
            </span>{' '}
            · {credential.periodFrom} → {credential.periodTo} · issued{' '}
            {credential.createdAt.slice(0, 10)}
          </>
        }
      />

      <KpiStrip label="Credential summary">
        <Kpi
          label="CFP value"
          value={Math.round(credential.valueKgCo2ePerTonne).toLocaleString()}
          unit="kg CO₂e/t"
        />
        <Kpi label="Assurance" value={<span className="capitalize">{credential.assuranceLevel}</span>} />
        <Kpi
          label="Affected passports"
          value={affectedCount.toLocaleString()}
          meta={`${affected?.byStatementRefCount ?? 0} already cite this statement`}
        />
      </KpiStrip>

      <Panel title="Identifiers" flush className="mb-6">
        <dl className="divide-y divide-[var(--surface-divider)] text-[13px]">
          <div className="grid gap-1 px-[18px] py-3 sm:grid-cols-[180px_1fr]">
            <dt className="text-[var(--fg-subtle)]">Statement reference</dt>
            <dd className="ident break-all !text-[var(--fg-default)]">{credential.statementRef}</dd>
          </div>
          <div className="grid gap-1 px-[18px] py-3 sm:grid-cols-[180px_1fr]">
            <dt className="text-[var(--fg-subtle)]">Verifier DID</dt>
            <dd className="ident break-all !text-[var(--fg-default)]">{credential.verifierDid}</dd>
          </div>
          <div className="grid gap-1 px-[18px] py-3 sm:grid-cols-[180px_1fr]">
            <dt className="text-[var(--fg-subtle)]">Verifier</dt>
            <dd className="text-[var(--fg-default)]">{credential.verifierName}</dd>
          </div>
        </dl>
      </Panel>

      <CredentialActions
        credentialId={credential.id}
        state={credential.state}
        affectedCount={affectedCount}
      />

      {affected && affected.samples.length > 0 && (
        <Panel
          title="Affected passports"
          sub={`Sample of ${affected.samples.length} of ${affected.byBrandCount}`}
          flush
          className="mt-6"
        >
          <TableScroll>
            <table className="data-table">
              <thead>
                <tr>
                  <th>UPI</th>
                  <th>Issued</th>
                  <th className="!text-right">Current CFP (kg CO₂e/t)</th>
                  <th>Cites</th>
                  <th>Rollover</th>
                </tr>
              </thead>
              <tbody className="tabular">
                {affected.samples.map((s) => (
                  <tr key={s.upi}>
                    <td>
                      <span className="ident block max-w-[280px] truncate" title={s.upi}>
                        {s.upi}
                      </span>
                    </td>
                    <td className="whitespace-nowrap">{s.issuedAt?.slice(0, 10) ?? '—'}</td>
                    <td className="text-right !text-[var(--fg-default)]">
                      {Math.round(s.currentCfp).toLocaleString()}
                    </td>
                    <td>
                      {s.currentStatementRef ? (
                        <span className="ident whitespace-nowrap">{s.currentStatementRef}</span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      {s.willChange ? (
                        <span className="chip chip-warn">Pending</span>
                      ) : (
                        <span className="chip chip-success">Current</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        </Panel>
      )}
    </div>
  )
}
