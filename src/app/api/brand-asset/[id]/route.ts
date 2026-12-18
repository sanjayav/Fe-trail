import { NextResponse } from 'next/server'
import { fileResponseHeaders, getFileBytes, getFileMeta, isBrandAsset } from '@/server/services/files'

export const dynamic = 'force-dynamic'

/**
 * Public brand assets (logos, cover) — only files referenced by a brand_themes row, and only
 * images (served inline under the sandbox CSP from fileResponseHeaders). Bytes are read last.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!(await isBrandAsset(id))) return NextResponse.json({ error: 'not_found' }, { status: 404 })
  const meta = await getFileMeta(id)
  if (!meta || !meta.mime.startsWith('image/')) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  const etag = `"${meta.sha256}"`
  // Content-addressed: a file id never changes bytes, so it can be cached hard.
  const cache = 'public, max-age=86400, stale-while-revalidate=604800'
  if (req.headers.get('if-none-match') === etag) {
    return new NextResponse(null, { status: 304, headers: { ETag: etag, 'Cache-Control': cache } })
  }
  const bytes = await getFileBytes(id)
  if (!bytes) return NextResponse.json({ error: 'not_found' }, { status: 404 })
  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: { ...fileResponseHeaders(meta), 'Content-Disposition': 'inline', 'Cache-Control': cache },
  })
}
