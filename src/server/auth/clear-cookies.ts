/**
 * Clearing every auth cookie from a route handler or middleware response, in both variants
 * (host-only and shared `.aeiforo.co.uk`). See src/lib/security/cookies.ts for why raw headers.
 * Edge-safe: no database, no next/headers.
 */
import { expireCookieHeaders } from '@/lib/security/cookies'
import { cookieDomainForHost } from '@/lib/site'
import { SESSION_COOKIE, TENANT_COOKIE } from './jwt'

/** Cookie holding the signed "view as" token (mirrors session.ts, which is not edge-safe). */
export const VIEW_AS_COOKIE_NAME = 'ft_view_as'

export function requestHost(h: { get(name: string): string | null }): string | null {
  return h.get('x-forwarded-host') ?? h.get('host')
}

/** Append Set-Cookie headers that remove the session, tenant and "view as" cookies. */
export function appendAuthCookieClears(res: { headers: Headers }, host: string | null, names?: string[]): void {
  const domain = cookieDomainForHost(host)
  const secure = process.env.NODE_ENV === 'production'
  for (const value of expireCookieHeaders(names ?? [SESSION_COOKIE, TENANT_COOKIE, VIEW_AS_COOKIE_NAME], {
    domain,
    secure,
  })) {
    res.headers.append('Set-Cookie', value)
  }
}
