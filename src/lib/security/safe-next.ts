/**
 * Post-sign-in return paths. Pure (no `next/*`).
 *
 * Only same-origin absolute paths into the signed-in surfaces (`/console`, `/portal`, `/admin`)
 * or a public passport (`/p/...`) are accepted: never `//evil`, `/\evil`, a scheme, control
 * characters or encoded slashes/backslashes that a browser could normalise into another origin.
 */
const ALLOWED = /^\/(console|portal|admin|p)(\/|\?|#|$)/
const MAX_LEN = 500

export function safeNext(next: string | null | undefined): string | null {
  if (!next || typeof next !== 'string' || next.length > MAX_LEN) return null
  if (!next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return null
  // Control characters, whitespace and backslashes have no place in an internal path.
  if (/[\u0000- \u007f\\]/.test(next)) return null
  // Percent-encoded slash / backslash / dot-segments could be decoded into `//host` by a proxy.
  if (/%(2f|5c|2e)/i.test(next)) return null
  if (!ALLOWED.test(next)) return null
  return next
}

/** `/login` with an optional validated return path and a reason (`expired`, `signout`). */
export function loginUrl(next: string | null | undefined, reason?: 'expired' | 'signout'): string {
  const params = new URLSearchParams()
  const safe = safeNext(next)
  if (safe) params.set('next', safe)
  if (reason) params.set('reason', reason)
  const qs = params.toString()
  return qs ? `/login?${qs}` : '/login'
}
