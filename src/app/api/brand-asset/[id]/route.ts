import { NextResponse } from 'next/server'
import { fileResponseHeaders, getFile, isBrandAsset } from '@/server/services/files'

export const dynamic = 'force-dynamic'

/** Public brand assets (logos, cover) — only files referenced by a brand_themes row. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!(await isBrandAsset(id))) return NextResponse.json({ error: 'not_found' }, { status: 404 })
  const file = await getFile(id)
  if (!file) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  const etag = `"${file.sha256}"`
  // Content-addressed: a file id never changes bytes, so it can be cached hard.
  const cache = 'public, max-age=86400, stale-while-revalidate=604800'
  if (req.headers.get('if-none-match') === etag) {
    return new NextResponse(null, { status: 304, headers: { ETag: etag, 'Cache-Control': cache } })
  }
  return new NextResponse(new Uint8Array(file.bytes), {
    status: 200,
    headers: { ...fileResponseHeaders(file), 'Content-Disposition': 'inline', 'Cache-Control': cache },
  })
}
