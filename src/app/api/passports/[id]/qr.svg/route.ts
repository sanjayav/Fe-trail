/** QR code (SVG) for a passport's public URL. Public: it only encodes the link. */
import QRCode from 'qrcode'
import { findPassportUpi, publicPassportUrl } from '@/server/services/passports'

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const upi = await findPassportUpi(id)
  if (!upi) return new Response('Not found', { status: 404 })

  const url = publicPassportUrl(upi, new URL(request.url).origin)
  const svg = await QRCode.toString(url, { type: 'svg', errorCorrectionLevel: 'M', margin: 1, width: 512 })
  const download = new URL(request.url).searchParams.has('download')

  return new Response(svg, {
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800',
      ...(download ? { 'Content-Disposition': `attachment; filename="${upi}-qr.svg"` } : {}),
    },
  })
}
