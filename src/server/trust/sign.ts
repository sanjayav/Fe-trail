/**
 * Passport signing: RFC 8785 JCS canonicalisation + Ed25519 (node:crypto).
 *
 * Keys come from env:
 *  - ISSUER_KEY_PKCS8_B64   private key, DER pkcs8, base64
 *  - ISSUER_PUBKEY_SPKI_B64 public key, DER spki, base64
 *  - ISSUER_KEY_ID          key id fragment (e.g. `key-2026-12`)
 *  - PASSPORT_BASE_URL      e.g. https://passport.example → did:web:passport.example
 *                           (falls back to PUBLIC_BASE_URL)
 *
 * Pure Node — no `next/*`, no `server-only` (the seed runs this under tsx).
 */
import canonicalizeJcs from 'canonicalize'
import {
  createHash,
  createPrivateKey,
  createPublicKey,
  sign as edSign,
  verify as edVerify,
  type KeyObject,
} from 'node:crypto'

export function canonicalize(obj: unknown): string {
  const out = canonicalizeJcs(obj)
  if (out === undefined) throw new Error('Value cannot be canonicalised')
  return out
}

export function sha256Hex(input: string | Buffer | Uint8Array): string {
  return createHash('sha256').update(input).digest('hex')
}

function env(name: string): string {
  const v = process.env[name]
  if (!v) throw new Error(`${name} is not set`)
  return v
}

let cachedPriv: KeyObject | null = null
let cachedPub: KeyObject | null = null

function privateKey(): KeyObject {
  if (!cachedPriv) {
    cachedPriv = createPrivateKey({
      key: Buffer.from(env('ISSUER_KEY_PKCS8_B64'), 'base64'),
      format: 'der',
      type: 'pkcs8',
    })
  }
  return cachedPriv
}

function publicKey(): KeyObject {
  if (!cachedPub) {
    const spki = process.env.ISSUER_PUBKEY_SPKI_B64
    cachedPub = spki
      ? createPublicKey({ key: Buffer.from(spki, 'base64'), format: 'der', type: 'spki' })
      : createPublicKey(privateKey())
  }
  return cachedPub
}

/** did:web for the issuer — host of PASSPORT_BASE_URL, else PUBLIC_BASE_URL (port colon percent-encoded per did:web). */
export function issuerDid(): string {
  const base = process.env.PASSPORT_BASE_URL || process.env.PUBLIC_BASE_URL || 'http://localhost:3100'
  let host: string
  try {
    host = new URL(base).host
  } catch {
    host = 'localhost'
  }
  return `did:web:${host.replace(/:/g, '%3A')}`
}

/** Fully-qualified verification method id, e.g. `did:web:host#key-2026-12`. */
export function keyId(): string {
  return `${issuerDid()}#${process.env.ISSUER_KEY_ID ?? 'key-1'}`
}

export interface SignedBody {
  signature: string // base64url Ed25519 over the JCS bytes
  keyId: string
  bodySha256: string // hex sha256 of the JCS string
}

export function signBody(body: unknown): SignedBody {
  const canonical = canonicalize(body)
  const bytes = Buffer.from(canonical, 'utf8')
  const signature = edSign(null, bytes, privateKey()).toString('base64url')
  return { signature, keyId: keyId(), bodySha256: sha256Hex(bytes) }
}

export function verifyBody(body: unknown, signature: string): boolean {
  try {
    const bytes = Buffer.from(canonicalize(body), 'utf8')
    return edVerify(null, bytes, publicKey(), Buffer.from(signature, 'base64url'))
  } catch {
    return false
  }
}

export function publicKeyJwk(): { kty: string; crv: string; x: string; kid: string; alg: 'EdDSA'; use: 'sig' } {
  const jwk = publicKey().export({ format: 'jwk' }) as { kty?: string; crv?: string; x?: string }
  return {
    kty: jwk.kty ?? 'OKP',
    crv: jwk.crv ?? 'Ed25519',
    x: jwk.x ?? '',
    kid: keyId(),
    alg: 'EdDSA',
    use: 'sig',
  }
}
