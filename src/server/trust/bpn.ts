/**
 * Catena-X Business Partner Numbers (CX-0010).
 *
 * Layout (16 chars): `BPN` + kind (`L` legal entity · `S` site · `A` address)
 * + 10-char body + 2 check characters.
 *
 * Check: ISO/IEC 7064 MOD 1271-36 (pure system, alphabet 0-9A-Z) computed over
 * characters 5–16 (body + check), read as a base-36 number, must be ≡ 1 (mod 1271).
 * Verified against the public Catena-X examples BPNL00000003AYRE,
 * BPNL00000003CRHK, BPNL00000003B2OM and BPNL00000000BJTL.
 *
 * Pure Node — no `next/*`, no `server-only`.
 */
import { createHash } from 'node:crypto'

export type BpnKind = 'L' | 'S' | 'A'

const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const MOD = 1271
const RADIX = 36
const BPN_RE = /^BPN[LSA][0-9A-Z]{12}$/

function mod1271(chars: string): number {
  let v = 0
  for (const c of chars) {
    const d = ALPHABET.indexOf(c)
    if (d < 0) return -1
    v = (v * RADIX + d) % MOD
  }
  return v
}

/** Two check characters for a 10-char body so that body+check ≡ 1 (mod 1271). */
export function computeBpnCheck(body10: string): string {
  if (!/^[0-9A-Z]{10}$/.test(body10)) throw new Error('BPN body must be 10 chars of 0-9A-Z')
  const b = mod1271(body10)
  // (b · 36² + c) ≡ 1 (mod 1271)  →  c = (1 − b·1296) mod 1271, always < 1296
  const c = (((1 - b * RADIX * RADIX) % MOD) + MOD) % MOD
  return ALPHABET[Math.floor(c / RADIX)]! + ALPHABET[c % RADIX]!
}

export function isValidBpn(s: string | null | undefined): boolean {
  if (typeof s !== 'string') return false
  const v = s.trim().toUpperCase()
  if (!BPN_RE.test(v)) return false
  return mod1271(v.slice(4)) === 1
}

/**
 * Deterministic BPN from a seed string: body = `00` + 8 base-36 chars derived
 * from sha256(seed), then the 2 MOD 1271-36 check chars (4 + 10 + 2 = 16).
 */
export function mintBpn(kind: BpnKind, seed: string): string {
  const digest = createHash('sha256').update(`${kind}:${seed}`).digest()
  let derived = ''
  for (let i = 0; i < 8; i++) derived += ALPHABET[digest[i]! % RADIX]
  const body = `00${derived}`
  return `BPN${kind}${body}${computeBpnCheck(body)}`
}

export function parseBpn(s: string): { kind: BpnKind; body: string; check: string } | null {
  if (!isValidBpn(s)) return null
  const v = s.trim().toUpperCase()
  return { kind: v[3] as BpnKind, body: v.slice(4, 14), check: v.slice(14) }
}
