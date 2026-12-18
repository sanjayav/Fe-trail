/**
 * "View as" personas — GET /api/guide/personas
 * Wraps SANDBOX's perspective module for the zero-prop <PerspectiveSwitcher />.
 * Returns the personas the user may switch to (empty when not a demo workspace
 * or not permitted) and the active perspective, if any.
 */
import { NextResponse, type NextRequest } from 'next/server'
import { getPerspective, listPersonas } from '@/server/auth/perspective'
import { getSession, getTenantCtx } from '@/server/auth/session'
import { kindFor } from '@/server/services/guide'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'unauthenticated' }, { status: 401 })
  const ctx = await getTenantCtx(kindFor(req.nextUrl.searchParams.get('surface')))
  const [perspective, personas] = await Promise.all([
    getPerspective().catch(() => null),
    ctx ? listPersonas(ctx).catch(() => []) : Promise.resolve([]),
  ])
  return NextResponse.json(
    { currentUserId: session.userId, perspective, personas },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
