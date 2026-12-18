/**
 * Edge gate for the authenticated surfaces. Verifies the `ft_session` JWT with
 * jose (edge-safe) — role / tenant checks happen server-side in require*().
 */
import { NextResponse, type NextRequest } from 'next/server'
import { SESSION_COOKIE, verifySessionToken } from '@/server/auth/jwt'

const PROTECTED = /^\/(console|portal|admin)(\/|$)/

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl
  if (!PROTECTED.test(pathname)) return NextResponse.next()

  const token = req.cookies.get(SESSION_COOKIE)?.value
  const userId = await verifySessionToken(token)
  if (userId) return NextResponse.next()

  const url = req.nextUrl.clone()
  url.pathname = '/login'
  url.search = `?next=${encodeURIComponent(pathname + search)}`
  const res = NextResponse.redirect(url)
  if (token) res.cookies.delete(SESSION_COOKIE)
  return res
}

export const config = {
  // Skip Next internals, API routes, the public passport (/p/...) and static files.
  matcher: ['/((?!_next/|api/|p/|favicon\\.ico|robots\\.txt|.*\\..*).*)'],
}
