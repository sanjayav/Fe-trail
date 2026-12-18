import { publicKeyJwk } from '@/server/trust/sign'

export const dynamic = 'force-dynamic'

/**
 * did:web document for the passport issuer (W3C did:web method).
 *
 * `did:web:<host>` resolves to `https://<host>/.well-known/did.json`, so anyone can fetch the
 * Ed25519 public key and check a passport signature without trusting our own verify endpoint.
 * The DID follows the host the document is served from: passports signed under an earlier
 * host (e.g. the original deployment URL) stay verifiable there with the same key.
 */
export function GET(request: Request) {
  const host = request.headers.get('x-forwarded-host') ?? new URL(request.url).host
  const did = `did:web:${host.replace(/:/g, '%3A')}`
  const { kty, crv, x, kid } = publicKeyJwk()
  const fragment = kid.slice(kid.indexOf('#') + 1)
  const methodId = `${did}#${fragment}`

  const doc = {
    '@context': ['https://www.w3.org/ns/did/v1', 'https://w3id.org/security/suites/jws-2020/v1'],
    id: did,
    verificationMethod: [
      {
        id: methodId,
        type: 'JsonWebKey2020',
        controller: did,
        publicKeyJwk: { kty, crv, x },
      },
    ],
    assertionMethod: [methodId],
    authentication: [methodId],
  }

  return Response.json(doc, {
    headers: {
      'Content-Type': 'application/did+json',
      'Cache-Control': 'public, max-age=300',
      'Access-Control-Allow-Origin': '*',
    },
  })
}
