import { NextResponse } from 'next/server'
import QRCode from 'qrcode'

import { fetchDpp } from '@/lib/dpp-client'

/**
 * Passport downloads for the viewer's Download menu and the console's export
 * links: `/api/demo-export/<upi>/<file>`.
 *
 *   dpp.json            the passport body exactly as the public viewer renders it
 *   credential.vc.json  the signed W3C VC envelope, when the API exposes one at
 *                       this tier (it is never synthesised here)
 *   qr.svg              QR code resolving to the live viewer page
 *   report.pdf          redirect to the archival PDF route
 *
 * The UPI may arrive URL-encoded as one segment (`BPNL…%2F<uuid>`) or as raw
 * path segments; both resolve to the same passport.
 */

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8000'

interface Ctx {
  params: Promise<{ path: string[] }>
}

export async function GET(req: Request, ctx: Ctx) {
  const { path } = await ctx.params
  const file = path[path.length - 1] ?? ''
  const upi = path
    .slice(0, -1)
    .map((s) => decodeURIComponent(s))
    .join('/')
  if (!upi) return NextResponse.json({ error: 'Missing passport identifier' }, { status: 400 })

  const origin = new URL(req.url).origin
  const slug = upi.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(-48)

  switch (file) {
    case 'dpp.json': {
      const dpp = await fetchDpp(upi, 'public')
      if (!dpp) return NextResponse.json({ error: 'Passport not found' }, { status: 404 })
      const body = {
        upi: dpp.upi,
        state: dpp.state,
        tier: dpp.tier,
        isDemo: dpp.isDemo,
        issuedAt: dpp.issuedAt,
        expiresAt: dpp.expiresAt,
        signatureRef: dpp.signatureRef,
        dpp: dpp.dpp,
      }
      return new NextResponse(JSON.stringify(body, null, 2), {
        headers: {
          'content-type': 'application/json; charset=utf-8',
          'content-disposition': `attachment; filename="passport-${slug}.json"`,
        },
      })
    }

    case 'credential.vc.json': {
      const res = await fetch(`${API_BASE}/api/v1/dpps/${encodeURIComponent(upi)}?tier=public`, {
        cache: 'no-store',
      }).catch(() => null)
      const live = res?.ok ? ((await res.json()) as { envelope?: unknown }) : null
      if (!live?.envelope) {
        return NextResponse.json(
          {
            error: 'Verifiable credential not available',
            detail:
              'The signed W3C VC envelope is released to authenticated customer, verifier and authority tiers. The public tier carries the signature reference inside dpp.json.',
          },
          { status: 404 },
        )
      }
      return new NextResponse(JSON.stringify(live.envelope, null, 2), {
        headers: {
          'content-type': 'application/vc+ld+json; charset=utf-8',
          'content-disposition': `attachment; filename="credential-${slug}.vc.json"`,
        },
      })
    }

    case 'qr.svg': {
      const svg = await QRCode.toString(`${origin}/dpp/${upi}`, {
        type: 'svg',
        margin: 1,
        errorCorrectionLevel: 'M',
        color: { dark: '#0a0a0f', light: '#ffffff' },
      })
      return new NextResponse(svg, {
        headers: {
          'content-type': 'image/svg+xml; charset=utf-8',
          'content-disposition': `inline; filename="qr-${slug}.svg"`,
        },
      })
    }

    case 'report.pdf':
      return NextResponse.redirect(`${origin}/api/dpp-pdf/${upi}`, 307)

    default:
      return NextResponse.json({ error: `Unknown export "${file}"` }, { status: 404 })
  }
}
