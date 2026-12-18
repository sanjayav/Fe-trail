import { generateKeyPairSync } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import { computeBpnCheck, isValidBpn, mintBpn, parseBpn } from '@/server/trust/bpn'
import { buildUscc, computeUsccCheck, isValidUscc } from '@/server/trust/uscc'

const ALPHA36 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'

describe('BPN (CX-0010, ISO/IEC 7064 MOD 1271-36)', () => {
  it('validates the public Catena-X examples', () => {
    for (const b of ['BPNL00000003AYRE', 'BPNL00000003CRHK', 'BPNL00000003B2OM', 'BPNL00000000BJTL']) {
      expect(isValidBpn(b)).toBe(true)
    }
  })

  it('recomputes the check chars of the public examples', () => {
    expect(computeBpnCheck('00000003AY')).toBe('RE')
    expect(computeBpnCheck('00000000BJ')).toBe('TL')
  })

  it('mints deterministic, valid 16-char BPNs of every kind', () => {
    for (const kind of ['L', 'S', 'A'] as const) {
      for (const seed of ['aeiforo-steel', 'site:bf2', 'pellet', '唐山', '']) {
        const a = mintBpn(kind, seed)
        expect(a).toHaveLength(16)
        expect(a.startsWith(`BPN${kind}`)).toBe(true)
        expect(isValidBpn(a)).toBe(true)
        expect(mintBpn(kind, seed)).toBe(a)
        expect(parseBpn(a)?.kind).toBe(kind)
      }
    }
    expect(mintBpn('L', 'a')).not.toBe(mintBpn('L', 'b'))
  })

  it('rejects any single-character flip', () => {
    const bpns = [mintBpn('L', 'aeiforo-steel'), mintBpn('S', 'bof'), 'BPNL00000003AYRE']
    for (const b of bpns) {
      for (let i = 4; i < 16; i++) {
        for (const c of ALPHA36) {
          if (c === b[i]) continue
          const flipped = b.slice(0, i) + c + b.slice(i + 1)
          expect(isValidBpn(flipped), `${b} → ${flipped}`).toBe(false)
        }
      }
    }
  })

  it('rejects malformed input', () => {
    for (const bad of [
      '',
      'BPNX00000003AYRE',
      'BPNL00000003AYR',
      'BPNL00000003AYRE0',
      'bpnl0000000-AYRE',
      null,
      undefined,
    ]) {
      expect(isValidBpn(bad)).toBe(false)
    }
  })
})

describe('USCC (GB 32100-2015)', () => {
  it('validates known-good codes', () => {
    // Published example codes with a correct mod-31 check.
    expect(isValidUscc('91350100M000100Y43')).toBe(true)
    expect(isValidUscc('91110000600037341L')).toBe(true)
  })

  it('builds valid codes with the Tangshan prefix', () => {
    const code = buildUscc('130200', '7700451A')
    expect(code).toHaveLength(18)
    expect(code.startsWith('91130200')).toBe(true)
    expect(isValidUscc(code)).toBe(true)
    expect(computeUsccCheck(code.slice(0, 17))).toBe(code[17])
  })

  it('rejects a changed check character and forbidden letters', () => {
    const code = buildUscc('130200', '12345678')
    const alt = code[17] === '0' ? '1' : '0'
    expect(isValidUscc(code.slice(0, 17) + alt)).toBe(false)
    expect(isValidUscc(code.slice(0, 10) + 'I' + code.slice(11))).toBe(false)
    expect(isValidUscc('91130200')).toBe(false)
  })
})

describe('signing (JCS + Ed25519)', () => {
  let sign: typeof import('@/server/trust/sign')

  beforeAll(async () => {
    const { privateKey, publicKey } = generateKeyPairSync('ed25519')
    process.env.ISSUER_KEY_PKCS8_B64 = privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64')
    process.env.ISSUER_PUBKEY_SPKI_B64 = publicKey.export({ format: 'der', type: 'spki' }).toString('base64')
    process.env.ISSUER_KEY_ID = 'key-test'
    process.env.PUBLIC_BASE_URL = 'https://passport.example.com'
    sign = await import('@/server/trust/sign')
  })

  it('canonicalises key order (RFC 8785)', () => {
    expect(sign.canonicalize({ b: 1, a: [2, { d: 1, c: 'x' }] })).toBe('{"a":[2,{"c":"x","d":1}],"b":1}')
  })

  it('round-trips a signature regardless of key order', () => {
    const body = { id: 'FT-AEI-H263K1187-05523', attributes: { 'carbon.pcf': { value: 2.08 } }, version: 1 }
    const s = sign.signBody(body)
    expect(s.bodySha256).toMatch(/^[0-9a-f]{64}$/)
    expect(s.keyId).toBe('did:web:passport.example.com#key-test')
    expect(
      sign.verifyBody({ version: 1, attributes: { 'carbon.pcf': { value: 2.08 } }, id: body.id }, s.signature),
    ).toBe(true)
  })

  it('detects tampering', () => {
    const body = { id: 'x', pcf: 2.08 }
    const s = sign.signBody(body)
    expect(sign.verifyBody({ id: 'x', pcf: 1.08 }, s.signature)).toBe(false)
    // Flip a whole decoded byte: editing trailing base64url chars can land in padding bits and decode identically.
    const bytes = Buffer.from(s.signature, 'base64url')
    bytes[10] = (bytes[10] ?? 0) ^ 0xff
    expect(sign.verifyBody(body, bytes.toString('base64url'))).toBe(false)
    expect(sign.verifyBody(body, 'not-a-signature')).toBe(false)
  })

  it('exposes the issuer DID and public JWK', () => {
    expect(sign.issuerDid()).toBe('did:web:passport.example.com')
    const jwk = sign.publicKeyJwk()
    expect(jwk.kty).toBe('OKP')
    expect(jwk.crv).toBe('Ed25519')
    expect(jwk.x.length).toBeGreaterThan(40)
  })

  it('hashes deterministically', () => {
    expect(sign.sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  })
})
