import type { Route } from 'next'
import Link from 'next/link'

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

export const dynamic = 'force-dynamic'

/**
 * ISO 19011 audit-management workflow for the verifier surface.
 *
 * Today this is a server-rendered planner driven entirely by the
 * verifier's existing credential issuance history (we don't yet persist a
 * separate "audits" table · that lands in v1.5 alongside the evidence
 * locker). The sampling reference (ISO 2859-1, single-sampling AQL 1.0)
 * is static so a verifier can plan a real walk-through audit. Checklist
 * progress and findings are not shown until they are persisted — the page
 * never displays synthetic numbers.
 */
export default async function VerifierAuditsPage() {
  const data = await listMyCredentials()
  const credentials = data.items

  // Each issued credential implies an annual surveillance audit.
  // We synthesise the audit-of-record per active credential.
  const audits = credentials
    .filter((c) => c.state !== 'revoked')
    .map((c) => ({
      id: c.id,
      brand: c.brand,
      statementRef: c.statementRef,
      periodStart: new Date(c.periodFrom),
      periodEnd: new Date(c.periodTo),
      verifierName: c.verifierName,
      state: c.state,
    }))

  const active = audits.filter((a) => a.state === 'active')
  const closed = audits.filter((a) => a.state === 'superseded')

  return (
    <div className="page">
      <PageHeader
        eyebrow="ISO 19011"
        title="Audits & samples"
        lede="Each active credential implies an annual surveillance audit. Sample the production population with single-sampling AQL 1.0 (ISO 2859-1), stratified by smelter and grade; findings flow into the platform audit log."
      />

      <KpiStrip label="Audit summary">
        <Kpi
          label="Active audits"
          value={active.length}
          meta={active.length === 0 ? 'No active credentials' : `${audits.length} across all periods`}
        />
        <Kpi label="Closed periods" value={closed.length} meta="Superseded credentials" />
        <Kpi label="Checklist" value={ISO_19011_CHECKS.length} unit="checks" meta="Same template for every audit" />
      </KpiStrip>

      <Panel title="Active audits" sub="One per active credential" flush className="mb-6">
        {active.length === 0 ? (
          <BlockEmpty
            title="No active audits"
            hint="Issuing a credential opens a new surveillance period here."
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
                  <th>Audit</th>
                  <th>Statement</th>
                  <th>Period</th>
                  <th>Verifier</th>
                  <th>State</th>
                  <th />
                </tr>
              </thead>
              <tbody className="tabular">
                {active.map((a) => (
                  <tr key={a.id}>
                    <td className="whitespace-nowrap">
                      <span className="font-medium text-[var(--fg-default)]">{a.brand}</span>
                      <span className="block text-[12px] text-[var(--fg-subtle)]">
                        {a.periodStart.getFullYear()} surveillance
                      </span>
                    </td>
                    <td>
                      <span className="ident whitespace-nowrap">{a.statementRef}</span>
                    </td>
                    <td className="whitespace-nowrap">
                      {a.periodStart.toISOString().slice(0, 10)} → {a.periodEnd.toISOString().slice(0, 10)}
                    </td>
                    <td className="whitespace-nowrap">{a.verifierName}</td>
                    <td>
                      <CredentialStateChip state={a.state} />
                    </td>
                    <td className="text-right">
                      <Link
                        href={`/verifier/credentials/${a.id}` as Route}
                        className="whitespace-nowrap font-medium text-[var(--color-accent)] hover:underline"
                      >
                        Credential
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        )}
      </Panel>

      <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <Panel
          title="Sampling reference"
          sub="ISO 2859-1 single-sampling, AQL 1.0, reduced inspection"
          flush
        >
          <TableScroll>
            <table className="data-table [&_tbody_td]:!h-9">
              <thead>
                <tr>
                  <th>Passports in period</th>
                  <th className="!text-right">Sample n</th>
                  <th className="!text-right">Accept c</th>
                  <th className="!text-right">Reject r</th>
                </tr>
              </thead>
              <tbody className="tabular">
                {SAMPLING_TABLE.map((row) => (
                  <tr key={row.range}>
                    <td className="whitespace-nowrap !text-[var(--fg-default)]">{row.range}</td>
                    <td className="text-right !text-[var(--fg-default)]">{row.n}</td>
                    <td className="text-right">{row.accept}</td>
                    <td className="text-right">{row.reject}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        </Panel>

        <Panel
          title="Standard audit checklist"
          sub={`${ISO_19011_CHECKS.length} checks per ISO 19011 §6 surveillance`}
          flush
        >
          <ol className="divide-y divide-[var(--surface-divider)]">
            {ISO_19011_CHECKS.map((c, i) => (
              <li key={c.id} className="flex items-start gap-3 px-[18px] py-2.5">
                <span className="tabular mt-px w-5 shrink-0 text-[12px] text-[var(--fg-subtle)]">
                  {i + 1}
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-[var(--fg-default)]">{c.title}</p>
                  <p className="text-[12px] text-[var(--fg-subtle)]">{c.evidence}</p>
                </div>
              </li>
            ))}
          </ol>
        </Panel>
      </section>
    </div>
  )
}

// ── Sampling helpers ─────────────────────────────────────────────────────

const SAMPLING_TABLE: { range: string; n: number; accept: number; reject: number }[] = [
  { range: '2 – 8', n: 2, accept: 0, reject: 1 },
  { range: '9 – 15', n: 3, accept: 0, reject: 1 },
  { range: '16 – 25', n: 5, accept: 0, reject: 1 },
  { range: '26 – 50', n: 8, accept: 0, reject: 1 },
  { range: '51 – 90', n: 13, accept: 0, reject: 1 },
  { range: '91 – 150', n: 20, accept: 1, reject: 2 },
  { range: '151 – 280', n: 32, accept: 1, reject: 2 },
  { range: '281 – 500', n: 50, accept: 2, reject: 3 },
  { range: '501 – 1200', n: 80, accept: 3, reject: 4 },
  { range: '1201 – 3200', n: 125, accept: 5, reject: 6 },
  { range: '3201 – 10000', n: 200, accept: 7, reject: 8 },
  { range: '> 10000', n: 315, accept: 10, reject: 11 },
]

const ISO_19011_CHECKS = [
  {
    id: 1,
    title: 'Smelter identity verification',
    evidence: 'BPNS site match (CX-0010) · production schedule reconciliation',
  },
  {
    id: 2,
    title: 'Cast-event payload integrity',
    evidence: 'MES export trace · timestamp + actor logs',
  },
  {
    id: 3,
    title: 'Grade chemistry within published tolerance',
    evidence: 'Spectrometer logs · LIMS extract · MTC reference (IS 209 / IS 27)',
  },
  {
    id: 4,
    title: 'CFP value vs production parameters',
    evidence: 'Energy consumption log · electricity mix declaration',
  },
  {
    id: 5,
    title: 'Recycled content mass-balance ledger',
    evidence: 'Secondary feed intake records · mass-balance ledger',
  },
  {
    id: 6,
    title: 'Compliance certificate currency',
    evidence: 'ISO 9001/14001/45001/50001 expiry dates · EPD validity',
  },
  {
    id: 7,
    title: 'Signing-key custody attestation',
    evidence: 'KMS access log · key-rotation history',
  },
  {
    id: 8,
    title: 'Hash-chain audit log integrity',
    evidence: 'verify-chain endpoint · prev_hash continuity',
  },
  {
    id: 9,
    title: 'Withdrawal + revision events accounted for',
    evidence: 'audit_log dpp.withdrawn rows · justifications on file',
  },
  {
    id: 10,
    title: 'Verifier statement signature on each batch',
    evidence: 'envelope verifier_did · DID document resolution',
  },
] as const
