import type { VerifierCredential } from '@/lib/verifier-api'

const STATE: Record<VerifierCredential['state'], { cls: string; label: string }> = {
  active: { cls: 'chip-success', label: 'Active' },
  superseded: { cls: 'chip-neutral', label: 'Superseded' },
  revoked: { cls: 'chip-danger', label: 'Revoked' },
}

export function CredentialStateChip({ state }: { state: VerifierCredential['state'] }) {
  const s = STATE[state]
  return <span className={`chip ${s.cls}`}>{s.label}</span>
}
