'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { GitBranch, ShieldOff } from 'lucide-react'

import { Button } from '@dpp/ui'

import { Callout, Panel } from '@/components/portal/PageParts'

interface RolloverResult {
  succeeded: string[]
  skipped: string[]
  failed: { upi: string; error: string }[]
}

export function CredentialActions({
  credentialId,
  state,
  affectedCount,
}: {
  credentialId: number
  state: 'active' | 'superseded' | 'revoked'
  affectedCount: number
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [rollover, setRollover] = useState<RolloverResult | null>(null)
  const [revoked, setRevoked] = useState<{ affected: string[] } | null>(null)
  const [confirmRevoke, setConfirmRevoke] = useState(false)

  function runRollover(dryRun: boolean) {
    setError(null)
    setRollover(null)
    start(async () => {
      const res = await fetch(`/api/verifier/credentials/${credentialId}/rollover`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ dry_run: dryRun }),
      })
      const body = (await res.json().catch(() => ({}))) as
        | (RolloverResult & { detail?: string })
        | { detail?: string }
      if (!res.ok) {
        setError((body as { detail?: string }).detail ?? `HTTP ${res.status}`)
        return
      }
      setRollover(body as RolloverResult)
      if (!dryRun) router.refresh()
    })
  }

  function revoke() {
    if (!confirmRevoke) {
      setConfirmRevoke(true)
      return
    }
    setError(null)
    start(async () => {
      const res = await fetch(`/api/verifier/credentials/${credentialId}/revoke`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
      })
      const body = (await res.json().catch(() => ({}))) as {
        affectedDppUpis?: string[]
        detail?: string
      }
      if (!res.ok) {
        setError(body.detail ?? `HTTP ${res.status}`)
        return
      }
      setRevoked({ affected: body.affectedDppUpis ?? [] })
      setConfirmRevoke(false)
      router.refresh()
    })
  }

  return (
    <Panel title="Actions">
      {state !== 'active' && (
        <p className="text-[13px] text-[var(--fg-muted)]">
          This credential is <span className="font-medium text-[var(--fg-default)]">{state}</span>.
          Rollover and revocation are unavailable. Issue a new credential to publish updated values.
        </p>
      )}

      {state === 'active' && (
        <div className="grid gap-3 md:grid-cols-2">
          <ActionCard
            icon={GitBranch}
            title="Roll forward"
            blurb={`${affectedCount} active passport${affectedCount === 1 ? '' : 's'} can be regenerated and re-signed against this credential.`}
          >
            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => runRollover(true)}
                disabled={pending}
              >
                Dry run
              </Button>
              <Button size="sm" onClick={() => runRollover(false)} disabled={pending} loading={pending}>
                {pending ? 'Rolling over…' : 'Run rollover'}
              </Button>
            </div>
          </ActionCard>

          <ActionCard
            icon={ShieldOff}
            title="Revoke"
            blurb="Mark this credential revoked. Existing passport envelopes are preserved; affected passports are surfaced for follow-up."
          >
            <Button
              variant={confirmRevoke ? 'destructive' : 'secondary'}
              size="sm"
              onClick={revoke}
              disabled={pending}
            >
              {confirmRevoke ? 'Confirm revoke' : 'Revoke credential'}
            </Button>
          </ActionCard>
        </div>
      )}

      {error && (
        <Callout tone="danger" className="mt-4">
          {error}
        </Callout>
      )}

      {rollover && (
        <Callout tone="success" title="Rollover complete" className="mt-4">
          <p>
            {rollover.succeeded.length} re-signed · {rollover.skipped.length} already current ·{' '}
            {rollover.failed.length} failed
          </p>
          {rollover.failed.length > 0 && (
            <ul className="mt-2 list-disc pl-5 text-[12px]">
              {rollover.failed.map((f) => (
                <li key={f.upi}>
                  <code className="ident !text-current">{f.upi}</code> · {f.error}
                </li>
              ))}
            </ul>
          )}
        </Callout>
      )}

      {revoked && (
        <Callout tone="danger" title="Credential revoked" className="mt-4">
          {revoked.affected.length > 0 && (
            <p>
              {revoked.affected.length} passport{revoked.affected.length === 1 ? '' : 's'} cite the
              now-revoked statement and require follow-up.
            </p>
          )}
        </Callout>
      )}
    </Panel>
  )
}

function ActionCard({
  icon: Icon,
  title,
  blurb,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>
  title: string
  blurb: string
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-2 rounded-[10px] border border-[var(--surface-divider)] bg-[var(--surface-recessed)] p-4">
      <p className="flex items-center gap-2.5 text-[13.5px] font-semibold text-[var(--fg-default)]">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-[var(--radius-md)] border border-[var(--surface-border)] bg-[var(--surface-raised)]">
          <Icon className="h-3.5 w-3.5 text-[var(--fg-muted)]" />
        </span>
        {title}
      </p>
      <p className="text-[13px] text-[var(--fg-muted)]">{blurb}</p>
      <div className="mt-1">{children}</div>
    </div>
  )
}
