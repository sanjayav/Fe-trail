/**
 * Tenant slug + workspace naming helpers for self-serve sandboxes.
 *
 * Pure module (no DB, no `next/*`): unit-tested in tests/sandbox.test.ts.
 */

const LEGAL_SUFFIXES =
  /\b(co|ltd|limited|inc|gmbh|llc|plc|corp|corporation|company|s\.?a\.?r\.?l|s\.?r\.?l|s\.?p\.?a|s\.?a|ag|jsc|a\.?s|bv|nv|oy|ab)\b\.?/g

/** ASCII slug: lower-case `a-z 0-9 -`, legal suffixes dropped, max 32 chars. May be '' (e.g. Chinese-only input). */
export function slugify(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(LEGAL_SUFFIXES, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32)
    .replace(/-+$/g, '')
}

/** A usable slug base: the slugified name, or `ws-<suffix>` when the name has fewer than 3 ASCII characters. */
export function slugBase(name: string, fallbackSuffix: string): string {
  const s = slugify(name)
  if (s.length >= 3) return s
  const suffix = fallbackSuffix
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 8)
  return `ws-${suffix || 'demo'}`
}

/** First of `base`, `base-2`, `base-3`… not in `taken`. */
export function nextFreeSlug(base: string, taken: ReadonlySet<string>): string {
  if (!taken.has(base)) return base
  for (let i = 2; i < 10_000; i++) {
    const candidate = `${base}-${i}`
    if (!taken.has(candidate)) return candidate
  }
  throw new Error('no free slug')
}

/** Workspace name for an individual explorer: "Li Wei's workspace" / "李伟的体验空间". */
export function personalWorkspaceName(personName: string): { en: string; zh: string } {
  const n = personName.trim().replace(/\s+/g, ' ')
  const possessive = /s$/i.test(n) ? `${n}'` : `${n}'s`
  return { en: `${possessive} workspace`, zh: `${n}的体验空间` }
}

/** Contains CJK ideographs (used to decide whether a company name is the Chinese name). */
export function hasCjk(s: string): boolean {
  return /[㐀-鿿]/.test(s)
}
