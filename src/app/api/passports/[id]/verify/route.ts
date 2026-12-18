/**
 * Public signature verification for the latest published version.
 * Re-canonicalises the stored body (RFC 8785), checks the SHA-256 and the
 * Ed25519 signature against the issuer key.
 */
import { getPublicPassport } from '@/server/services/passports'
import { canonicalize, issuerDid, publicKeyJwk, sha256Hex, verifyBody } from '@/server/trust/sign'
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
  if (!data) return Response.json({ valid: false, error: 'not_found' }, { status: 404 })

  const { passport, version, body } = data
  let hashMatches = false
  let signatureValid = false
  try {
    hashMatches = sha256Hex(canonicalize(version.body)) === version.bodySha256
    signatureValid = verifyBody(version.body, version.signature)
  } catch {
    /* invalid stays false */
  }
  let jwk: ReturnType<typeof publicKeyJwk> | null = null
  try {
    jwk = publicKeyJwk()
  } catch {
    jwk = null
  }

  return Response.json(
    {
      valid: hashMatches && signatureValid,
      upi: passport.upi,
      version: version.version,
      state: passport.state,
      bodySha256: version.bodySha256,
      hashMatches,
      signatureValid,
      keyId: version.keyId,
      issuer: body.issuer.did || issuerDid(),
      publicKeyJwk: jwk,
      signedAt: version.createdAt.toISOString(),
      algorithm: 'Ed25519 over RFC 8785 (JCS) canonical JSON',
    },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
