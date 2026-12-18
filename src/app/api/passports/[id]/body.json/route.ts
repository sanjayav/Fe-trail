/**
 * Machine-readable passport.
 *
 * - Internal members of the issuing tenant (and platform owners) receive the full
 *   signed body plus its Ed25519 proof, so they can verify it offline.
 * - External members of the tenant's network (customers, suppliers) receive the
 *   public + legitimate-interest projection; everyone else the public tier only. The signature covers
 *   the full body, so the projection carries no proof; anonymous readers verify
 *   via /api/passports/[id]/verify. Per-attribute selective disclosure is a v2 item.
 */
import { getSession, getTenantCtx } from '@/server/auth/session'
import { getPublicPassport } from '@/server/services/passports'
import { asPassportBody, type PassportProof } from '@/domain/passport-body'
import { rateLimit } from '@/lib/rate-limit'
import { clientIpFrom } from '@/lib/security/client-ip'
import { LIMITS } from '@/lib/security/limits'
import { tooManyRequests } from '@/lib/security/responses'

export const dynamic = 'force-dynamic'

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const limited = await rateLimit(LIMITS.passportApi, clientIpFrom(request.headers))
  if (!limited.ok) return tooManyRequests(limited)
  const { id } = await params
  const data = await getPublicPassport(id)
  if (!data) return Response.json({ error: 'not_found' }, { status: 404 })

  const { passport, version } = data
  const [session, ctx] = await Promise.all([getSession(), getTenantCtx('any')])
  const inTenant = ctx?.tenantId === passport.tenantId
  const privileged = session?.platformRole === 'owner' || (inTenant && ctx?.membership.kind === 'internal')
  const tiers: string[] = inTenant ? ['public', 'legitimate'] : ['public']
  const filename = `${passport.upi}-v${version.version}${privileged ? '' : '-projection'}.json`

  if (privileged) {
    const proof: PassportProof = {
      type: 'Ed25519Signature2020',
      verificationMethod: version.keyId,
      keyId: version.keyId,
      bodySha256: version.bodySha256,
      signature: version.signature,
      created: version.createdAt.toISOString(),
    }
    return Response.json(
      { state: passport.state, body: version.body, proof },
      { headers: { 'Cache-Control': 'private, no-store', 'Content-Disposition': `inline; filename="${filename}"` } },
    )
  }

  const body = asPassportBody(version.body)
  if (!body) return Response.json({ error: 'unreadable_body' }, { status: 500 })
  const attributes = Object.fromEntries(Object.entries(body.attributes).filter(([, a]) => tiers.includes(a.tier)))

  return Response.json(
    {
      state: passport.state,
      view: inTenant ? 'customer' : 'public',
      body: { ...body, attributes },
      integrity: {
        bodySha256: version.bodySha256,
        keyId: version.keyId,
        verify: `/api/passports/${encodeURIComponent(passport.upi)}/verify`,
        note: 'Projection of a signed passport. Fields above your access tier are withheld.',
      },
    },
    {
      headers: {
        // The customer projection depends on the session cookie: never let a shared cache keep it.
        'Cache-Control': inTenant ? 'private, no-store' : 'public, max-age=60',
        Vary: 'Cookie',
        'Content-Disposition': `inline; filename="${filename}"`,
      },
    },
  )
}
