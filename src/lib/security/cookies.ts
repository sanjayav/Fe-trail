/**
 * Raw cookie helpers for the session cookie. Pure (no `next/*`), edge-safe.
 *
 * Why raw headers: Next's `cookies()` / `res.cookies` keep one entry per cookie NAME, but with
 * COOKIE_DOMAIN a browser can hold two `ft_session` cookies at once: a host-only one (set before
 * the shared domain was configured) and the `.aeiforo.co.uk` one. Clearing both needs two
 * `Set-Cookie` headers with the same name, which only raw headers can express.
 */

/** Every value of cookie `name` in a `Cookie` request header, in the order the browser sent them. */
export function cookieValues(cookieHeader: string | null | undefined, name: string): string[] {
  if (!cookieHeader) return []
  const out: string[] = []
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=')
    if (eq < 0) continue
    if (part.slice(0, eq).trim() !== name) continue
    const v = part.slice(eq + 1).trim()
    if (v) out.push(v)
  }
  return out
}

/** The `Cookie` header with every `name` cookie replaced by a single `name=value` (or removed when value is null). */
export function withSingleCookie(cookieHeader: string | null | undefined, name: string, value: string | null): string {
  const kept = (cookieHeader ?? '')
    .split(';')
    .map((p) => p.trim())
    .filter((p) => p && p.slice(0, Math.max(p.indexOf('='), 0)).trim() !== name)
  if (value) kept.push(`${name}=${value}`)
  return kept.join('; ')
}

export interface ExpireOptions {
  /** Shared parent domain (e.g. `.aeiforo.co.uk`) when the request host is under it. */
  domain?: string
  secure: boolean
}

/**
 * `Set-Cookie` header values that delete each named cookie in BOTH its host-only and its
 * shared-domain variant (the latter only when `domain` is given).
 */
export function expireCookieHeaders(names: string[], opts: ExpireOptions): string[] {
  const base = `Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0; HttpOnly; SameSite=Lax${opts.secure ? '; Secure' : ''}`
  const out: string[] = []
  for (const name of names) {
    out.push(`${name}=; ${base}`)
    if (opts.domain) out.push(`${name}=; Domain=${opts.domain}; ${base}`)
  }
  return out
}
