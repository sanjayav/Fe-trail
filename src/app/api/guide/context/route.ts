/**
 * Guide context — GET /api/guide/context
 * Surface, allowed nav keys, quick actions and sample ids for tours. Used by
 * the command palette and guide panel (client components with no props).
 */
import { NextResponse, type NextRequest } from 'next/server'
import { getSession, getTenantCtx } from '@/server/auth/session'
import { guideContext, kindFor } from '@/server/services/guide'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'unauthenticated' }, { status: 401 })
  const ctx = await getTenantCtx(kindFor(req.nextUrl.searchParams.get('surface')))
  if (!ctx) return NextResponse.json({ error: 'forbidden' }, { status: 403 })
  return NextResponse.json(await guideContext(ctx), { headers: { 'Cache-Control': 'no-store' } })
}
