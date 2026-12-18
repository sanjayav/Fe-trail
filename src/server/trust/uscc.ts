/**
 * Unified Social Credit Code (统一社会信用代码), GB 32100-2015.
 *
 * 18 chars: registration authority (1) · entity type (1) · administrative
 * division code (6 digits) · organisation code (9, GB 11714) · check (1).
 * Check: weights 3^i mod 31 over the first 17 chars, check = 31 − (Σ mod 31),
 * with 31 → 0, over the alphabet 0-9 A-H J-N P-R T U W-Y (no I O S V Z).
 *
 * Pure Node — no `next/*`, no `server-only`.
 */

export const USCC_ALPHABET = '0123456789ABCDEFGHJKLMNPQRTUWXY'
const WEIGHTS = [1, 3, 9, 27, 19, 26, 16, 17, 20, 29, 25, 13, 8, 24, 10, 30, 28] as const
const USCC_RE = /^[0-9A-HJ-NPQRTUWXY]{2}\d{6}[0-9A-HJ-NPQRTUWXY]{10}$/

/** Check character for the first 17 characters of a USCC. */
export function computeUsccCheck(first17: string): string {
  const s = first17.toUpperCase()
  if (s.length !== 17) throw new Error('USCC check needs exactly 17 characters')
  let sum = 0
  for (let i = 0; i < 17; i++) {
    const v = USCC_ALPHABET.indexOf(s[i]!)
    if (v < 0) throw new Error(`Invalid USCC character: ${s[i]}`)
    sum += v * WEIGHTS[i]!
  }
  const c = 31 - (sum % 31)
  return USCC_ALPHABET[c === 31 ? 0 : c]!
}

export function isValidUscc(s: string | null | undefined): boolean {
  if (typeof s !== 'string') return false
  const v = s.trim().toUpperCase()
  if (!USCC_RE.test(v)) return false
  return computeUsccCheck(v.slice(0, 17)) === v[17]
}

/** GB 11714 organisation-code check character (9th char of the org code). */
export function computeOrgCodeCheck(first8: string): string {
  const w = [3, 7, 9, 10, 5, 8, 4, 2]
  const A = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'
  let sum = 0
  for (let i = 0; i < 8; i++) {
    const v = A.indexOf(first8[i]!.toUpperCase())
    if (v < 0) throw new Error('Invalid organisation code character')
    sum += v * w[i]!
  }
  const c = 11 - (sum % 11)
  return c === 10 ? 'X' : c === 11 ? '0' : String(c)
}

/**
 * Build a structurally valid USCC: `91` (enterprise, AIC-registered) +
 * 6-digit division code + 8-digit org-code base + its GB 11714 check + USCC check.
 */
export function buildUscc(divisionCode: string, orgBase8: string, prefix = '91'): string {
  if (!/^\d{6}$/.test(divisionCode)) throw new Error('division code must be 6 digits')
  if (!/^[0-9A-Z]{8}$/.test(orgBase8)) throw new Error('org code base must be 8 chars')
  const first17 = `${prefix}${divisionCode}${orgBase8}${computeOrgCodeCheck(orgBase8)}`
  return first17 + computeUsccCheck(first17)
}
