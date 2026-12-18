/**
 * GET /api/auth/clear?next=/console/... — where require*() sends a page render whose session
 * can't be loaded (user deleted, sessions revoked). Server components can't write cookies, so
 * this route clears the stale ones (host-only AND shared-domain variants) and continues to
 * /login?next=…&reason=expired.
 *
 * It never redirects back to `next` itself (no loops), and it leaves a session that still loads
 * untouched, so a cross-site link here can't sign anyone out.
 */
import { NextResponse, type NextRequest } from 'next/server'
import { loginUrl } from '@/lib/security/safe-next'
import { appendAuthCookieClears, requestHost } from '@/server/auth/clear-cookies'
import { getRealSession } from '@/server/auth/session'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const next = req.nextUrl.searchParams.get('next')
  const live = await getRealSession().catch(() => null)
  // Relative Location: stays on whichever host (platform or passport) the browser used.
  const res = new NextResponse(null, {
    status: 303,
    headers: { Location: loginUrl(next, live ? undefined : 'expired'), 'Cache-Control': 'no-store' },
  })
  if (!live) appendAuthCookieClears(res, requestHost(req.headers))
  return res
}
