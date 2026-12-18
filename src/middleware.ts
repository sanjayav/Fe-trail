/**
 * Edge gate for the authenticated surfaces. Verifies the `ft_session` JWT with jose (edge-safe);
 * whether the user still exists, their session version, role and tenant are checked server-side
 * in require*() (see session.ts), which also handles stale-but-signed tokens.
 *
 * On every matched request it also:
 *  - stamps `x-ft-pathname`, `x-ft-url` (path + query) and `x-ft-method`, overwriting anything the
 *    client sent: requireTenant() uses them to keep /console/workspace reachable for an expired
 *    sandbox, to refuse writes to an expired workspace, and to return to the page after sign-in;
 *  - resolves duplicate `ft_session` cookies (a legacy host-only cookie next to the shared
 *    `.aeiforo.co.uk` one): the newest valid token wins for this request and the host-only copy
 *    is deleted from the browser.
 */
import { NextResponse, type NextRequest } from 'next/server'
import { cookieValues, expireCookieHeaders, withSingleCookie } from '@/lib/security/cookies'
import { loginUrl } from '@/lib/security/safe-next'
import { cookieDomainForHost } from '@/lib/site'
import { appendAuthCookieClears, requestHost } from '@/server/auth/clear-cookies'
import { SESSION_COOKIE, newestValidToken } from '@/server/auth/jwt'

const PROTECTED = /^\/(console|portal|admin)(\/|$)/
const PATHNAME_HEADER = 'x-ft-pathname'
const URL_HEADER = 'x-ft-url'
const METHOD_HEADER = 'x-ft-method'

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl
  const headers = new Headers(req.headers)
  headers.set(PATHNAME_HEADER, pathname)
  headers.set(URL_HEADER, pathname + search)
  headers.set(METHOD_HEADER, req.method)

  const host = requestHost(req.headers)
  const rawCookie = req.headers.get('cookie')
  const tokens = cookieValues(rawCookie, SESSION_COOKIE)
  const needsToken = PROTECTED.test(pathname)
  const best = tokens.length > 1 || (needsToken && tokens.length) ? await newestValidToken(tokens) : null

  if (needsToken && !best) {
    const url = req.nextUrl.clone()
    const target = new URL(loginUrl(pathname + search, tokens.length ? 'expired' : undefined), url.origin)
    const res = NextResponse.redirect(target)
    if (tokens.length) appendAuthCookieClears(res, host)
    return res
  }

  let dropHostOnlyCopy = false
  if (tokens.length > 1) {
    headers.set('cookie', withSingleCookie(rawCookie, SESSION_COOKIE, best?.token ?? null))
    // Only shared-domain session cookies are issued on these hosts, so any second copy is a legacy host-only one.
    dropHostOnlyCopy = cookieDomainForHost(host) !== undefined
  }

  const res = NextResponse.next({ request: { headers } })
  if (dropHostOnlyCopy) {
    for (const v of expireCookieHeaders([SESSION_COOKIE], { secure: process.env.NODE_ENV === 'production' })) {
      res.headers.append('Set-Cookie', v)
    }
  }
  return res
}

export const config = {
  // Skip Next internals, the public passport (/p/...) and static files (anything with a dot,
  // which also skips qr.svg / body.json / leads.csv). API routes run through it for the stamps above.
  matcher: ['/((?!_next/|p/|favicon\\.ico|robots\\.txt|.*\\..*).*)'],
}
