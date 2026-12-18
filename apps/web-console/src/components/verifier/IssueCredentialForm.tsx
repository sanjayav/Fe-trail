'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

import { Button } from '@dpp/ui'

import { Callout, FIELD_CLS, FIELD_LABEL_CLS, Panel } from '@/components/portal/PageParts'

interface FormDefaults {
  brand: string
  periodFrom: string
  periodTo: string
  valueKgCo2ePerTonne: number
  statementRef: string
  verifierName: string
}

interface IssueResult {
  credentialId: number
  supersededIds: number[]
  affectedDppCount: number
}

const BRANDS = [
  'EcoZen SHG 99.995',
  'CGG Jumbo',
  'Refined Lead 99.99',
  'High-Purity Zinc',
  'Zinc Die-Cast Alloy',
]

export function IssueCredentialForm({ defaults }: { defaults: FormDefaults }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<IssueResult | null>(null)

  const [brand, setBrand] = useState(defaults.brand)
  const [periodFrom, setPeriodFrom] = useState(defaults.periodFrom)
  const [periodTo, setPeriodTo] = useState(defaults.periodTo)
  const [value, setValue] = useState(String(defaults.valueKgCo2ePerTonne))
  const [statementRef, setStatementRef] = useState(defaults.statementRef)
  const [verifierName, setVerifierName] = useState(defaults.verifierName)
  const [assurance, setAssurance] = useState<'limited' | 'reasonable'>('limited')

  function submit() {
    setError(null)
    setResult(null)
    const numeric = Number(value)
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setError('CFP value must be a positive number')
      return
    }
    start(async () => {
      const res = await fetch('/api/verifier/credentials', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          brand,
          period_from: periodFrom,
          period_to: periodTo,
          value_kg_co2e_per_tonne: numeric,
          statement_ref: statementRef,
          verifier_name: verifierName,
          assurance_level: assurance,
        }),
      })
      const body = (await res.json().catch(() => ({}))) as {
        credentialId?: number
        supersededIds?: number[]
        affectedDppCount?: number
        detail?: string
      }
      if (!res.ok || !body.credentialId) {
        setError(body.detail ?? `HTTP ${res.status}`)
        return
      }
      setResult({
        credentialId: body.credentialId,
        supersededIds: body.supersededIds ?? [],
        affectedDppCount: body.affectedDppCount ?? 0,
      })
      router.refresh()
    })
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <Panel title="Statement" sub="Values are signed exactly as entered">
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Brand">
            <select value={brand} onChange={(e) => setBrand(e.target.value)} className={FIELD_CLS}>
              {BRANDS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Assurance level">
            <select
              value={assurance}
              onChange={(e) => setAssurance(e.target.value as 'limited' | 'reasonable')}
              className={FIELD_CLS}
            >
              <option value="limited">Limited</option>
              <option value="reasonable">Reasonable</option>
            </select>
          </Field>
          <Field label="Reporting period from">
            <input
              type="date"
              value={periodFrom}
              onChange={(e) => setPeriodFrom(e.target.value)}
              className={`${FIELD_CLS} tabular`}
            />
          </Field>
          <Field label="Reporting period to">
            <input
              type="date"
              value={periodTo}
              onChange={(e) => setPeriodTo(e.target.value)}
              className={`${FIELD_CLS} tabular`}
            />
          </Field>
          <Field label="CFP value (kg CO₂e/t)">
            <input
              type="number"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              step="any"
              className={`${FIELD_CLS} tabular`}
            />
          </Field>
          <Field label="Statement reference">
            <input
              value={statementRef}
              onChange={(e) => setStatementRef(e.target.value)}
              className={`${FIELD_CLS} font-mono !text-[12.5px]`}
            />
          </Field>
          <Field label="Verifier name (display)" full>
            <input
              value={verifierName}
              onChange={(e) => setVerifierName(e.target.value)}
              className={FIELD_CLS}
            />
          </Field>
        </div>
        {error && (
          <Callout tone="danger" className="mt-4">
            {error}
          </Callout>
        )}
        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[var(--surface-divider)] pt-4">
          <Button onClick={submit} disabled={pending} loading={pending}>
            {pending ? 'Issuing…' : 'Issue credential'}
          </Button>
          <p className="text-[12.5px] text-[var(--fg-subtle)]">
            Supersedes the active credential for{' '}
            <span className="font-medium text-[var(--fg-default)]">{brand}</span>. Rollover is a
            separate step.
          </p>
        </div>
      </Panel>

      <aside className="space-y-4">
        {result && (
          <Callout tone="success" title="Credential issued">
            <p>
              ID #{result.credentialId} · {result.supersededIds.length} prior credential
              {result.supersededIds.length === 1 ? '' : 's'} marked superseded.
            </p>
            <p className="mt-1">
              {result.affectedDppCount} active passport
              {result.affectedDppCount === 1 ? '' : 's'} can be rolled forward.
            </p>
            <a
              href={`/verifier/credentials/${result.credentialId}`}
              className="mt-2 inline-block font-medium underline underline-offset-4"
            >
              Review affected passports →
            </a>
          </Callout>
        )}
        <Panel title="Methodology">
          <p className="text-[13px] leading-relaxed text-[var(--fg-muted)]">
            Cradle-to-gate product carbon footprint per ISO 14067:2018. The platform records the
            full methodology string on the credential.
          </p>
        </Panel>
      </aside>
    </div>
  )
}

function Field({
  label,
  children,
  full = false,
}: {
  label: string
  children: React.ReactNode
  full?: boolean
}) {
  return (
    <label className={`block ${full ? 'md:col-span-2' : ''}`}>
      <span className={FIELD_LABEL_CLS}>{label}</span>
      {children}
    </label>
  )
}
