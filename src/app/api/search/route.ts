/**
 * Command palette search — GET /api/search?q=…&limit=5
 * Tenant-scoped and permission-aware (see services/guide.ts). 401 JSON without
 * a session, 403 JSON without a workspace membership.
 */
import { getLocale } from 'next-intl/server'
import { NextResponse, type NextRequest } from 'next/server'
import { z } from 'zod'
import { rateLimit } from '@/lib/rate-limit'
import { LIMITS } from '@/lib/security/limits'
import { tooManyRequests } from '@/lib/security/responses'
import { getSession, getTenantCtx } from '@/server/auth/session'
import { kindFor, searchWorkspace } from '@/server/services/guide'

export const dynamic = 'force-dynamic'

const Query = z.object({
  q: z.string().trim().max(80).default(''),
  limit: z.coerce.number().int().min(1).max(10).default(5),
})

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'unauthenticated' }, { status: 401 })
  const ctx = await getTenantCtx(kindFor(req.nextUrl.searchParams.get('surface')))
  if (!ctx) return NextResponse.json({ error: 'forbidden' }, { status: 403 })
  const limited = await rateLimit(LIMITS.search, session.userId)
  if (!limited.ok) return tooManyRequests(limited)

  const parsed = Query.safeParse({
    q: req.nextUrl.searchParams.get('q') ?? undefined,
    limit: req.nextUrl.searchParams.get('limit') ?? undefined,
  })
  if (!parsed.success) return NextResponse.json({ error: 'invalid_query' }, { status: 400 })

  const hits = parsed.data.q
    ? await searchWorkspace(ctx, parsed.data.q, { limit: parsed.data.limit, locale: await getLocale() })
    : []
  return NextResponse.json({ q: parsed.data.q, hits }, { headers: { 'Cache-Control': 'no-store' } })
}
