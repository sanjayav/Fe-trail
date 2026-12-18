import { NextResponse } from 'next/server'
import { getSession } from '@/server/auth/session'
import { canAccessFile, fileResponseHeaders, getFile } from '@/server/services/files'

export const dynamic = 'force-dynamic'

/** Authenticated file download: same-tenant members (external users: their party's files only). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  const file = await getFile(id)
  if (!file) return NextResponse.json({ error: 'not_found' }, { status: 404 })
  const allowed = await canAccessFile(session.userId, session.platformRole, file)
  // 404 rather than 403 so ids of other tenants' files can't be probed.
  if (!allowed) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  return new NextResponse(new Uint8Array(file.bytes), {
    status: 200,
    headers: { ...fileResponseHeaders(file), 'Cache-Control': 'private, max-age=300' },
  })
}
