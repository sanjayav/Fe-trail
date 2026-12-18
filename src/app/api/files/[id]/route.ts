import { NextResponse } from 'next/server'
import { getSession } from '@/server/auth/session'
import { canAccessFile, fileResponseHeaders, getFileBytes, getFileMeta } from '@/server/services/files'

export const dynamic = 'force-dynamic'

/**
 * Authenticated file download: same-tenant members (external users: their party's files only).
 * Access is decided on the metadata; the bytes are only read once access is granted.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  const meta = await getFileMeta(id)
  // 404 rather than 403 so ids of other tenants' files can't be probed.
  if (!meta) return NextResponse.json({ error: 'not_found' }, { status: 404 })
  const allowed = await canAccessFile(session.userId, session.platformRole, meta)
  if (!allowed) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  const bytes = await getFileBytes(id)
  if (!bytes) return NextResponse.json({ error: 'not_found' }, { status: 404 })
  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: { ...fileResponseHeaders(meta), 'Cache-Control': 'private, max-age=300' },
  })
}
