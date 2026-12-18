/**
 * POST /api/auth/signout — sign out on this device (the user menu posts here).
 * A route handler, not a server action, because it must clear the session cookie in BOTH its
 * host-only and shared-domain variants, which needs two Set-Cookie headers with the same name.
 *
 * CSRF: only same-origin (or same-site, i.e. the passport host) POSTs are honoured.
 */
import { NextResponse, type NextRequest } from 'next/server'
import { appendAuthCookieClears, requestHost } from '@/server/auth/clear-cookies'

export const dynamic = 'force-dynamic'

function sameSiteRequest(req: NextRequest): boolean {
  const site = req.headers.get('sec-fetch-site')
  if (site) return site === 'same-origin' || site === 'same-site' || site === 'none'
  const origin = req.headers.get('origin')
  if (!origin) return true // non-browser clients and old browsers without Origin on same-origin POSTs
  try {
    return new URL(origin).host === requestHost(req.headers)
  } catch {
    return false
  }
}

export async function POST(req: NextRequest) {
  if (!sameSiteRequest(req)) return NextResponse.json({ error: 'forbidden' }, { status: 403 })
  const res = new NextResponse(null, { status: 303, headers: { Location: '/login', 'Cache-Control': 'no-store' } })
  appendAuthCookieClears(res, requestHost(req.headers))
  return res
}
