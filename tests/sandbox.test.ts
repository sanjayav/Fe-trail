import bcrypt from 'bcryptjs'
import { describe, expect, it } from 'vitest'
import { gtin14 } from '@/server/demo/documents'
import {
  PERSONA_KEYS,
  PERSONA_ROLE,
  SAMPLE_EMAIL_DOMAIN,
  isSampleEmail,
  personaEmail,
  unusablePasswordHash,
} from '@/server/demo/personas'
import { hasCjk, nextFreeSlug, personalWorkspaceName, slugBase, slugify } from '@/server/demo/slug'

describe('slugify', () => {
  it('makes lower-case ASCII slugs and drops legal suffixes', () => {
    expect(slugify('Aeiforo Steel Co., Ltd.')).toBe('aeiforo-steel')
    expect(slugify('Aldervale Strip Products GmbH')).toBe('aldervale-strip-products')
    expect(slugify('  Portoverde   Sections S.r.l. ')).toBe('portoverde-sections')
  })

  it('strips accents and caps the length at 32 without a trailing dash', () => {
    expect(slugify('Fönix Çelik')).toBe('fonix-celik')
    const long = slugify('a very long steel company name that keeps going and going')
    expect(long.length).toBeLessThanOrEqual(32)
    expect(long.endsWith('-')).toBe(false)
  })

  it('returns an empty string for Chinese-only input', () => {
    expect(slugify('艾弗罗钢铁有限公司')).toBe('')
  })
})

describe('slugBase', () => {
  it('uses the slugified name when it is long enough', () => {
    expect(slugBase('Aeiforo Steel', 'abc123')).toBe('aeiforo-steel')
  })

  it('falls back to ws-<suffix> for short or non-ASCII names', () => {
    expect(slugBase('艾弗罗钢铁', 'A1B2C3D4E5')).toBe('ws-a1b2c3d4')
    expect(slugBase('X', '')).toBe('ws-demo')
  })
})

describe('nextFreeSlug', () => {
  it('returns the base when free, else the first free numbered variant', () => {
    expect(nextFreeSlug('aeiforo', new Set())).toBe('aeiforo')
    expect(nextFreeSlug('aeiforo', new Set(['aeiforo']))).toBe('aeiforo-2')
    expect(nextFreeSlug('aeiforo', new Set(['aeiforo', 'aeiforo-2', 'aeiforo-3']))).toBe('aeiforo-4')
  })
})

describe('personalWorkspaceName', () => {
  it('builds English and Chinese names', () => {
    expect(personalWorkspaceName('Alex Chen')).toEqual({ en: "Alex Chen's workspace", zh: 'Alex Chen的体验空间' })
    expect(personalWorkspaceName('  陈晓梅 ')).toEqual({ en: "陈晓梅's workspace", zh: '陈晓梅的体验空间' })
  })

  it('uses a bare apostrophe after a trailing s', () => {
    expect(personalWorkspaceName('Lars').en).toBe("Lars' workspace")
  })

  it('detects CJK', () => {
    expect(hasCjk('艾弗罗')).toBe(true)
    expect(hasCjk('Aeiforo')).toBe(false)
  })
})

describe('sample personas', () => {
  it('builds undeliverable, slug-scoped emails', () => {
    expect(personaEmail('supplier', 'aeiforo')).toBe(`supplier+aeiforo@${SAMPLE_EMAIL_DOMAIN}`)
    expect(personaEmail('lab', 'Odd Slug!')).toBe(`lab+odd-slug@${SAMPLE_EMAIL_DOMAIN}`)
    expect(SAMPLE_EMAIL_DOMAIN.endsWith('.invalid')).toBe(true)
  })

  it('gives every persona of every tenant a distinct email', () => {
    const emails = ['aeiforo', 'aeiforo-2', 'ws-a1b2'].flatMap((slug) => PERSONA_KEYS.map((k) => personaEmail(k, slug)))
    expect(new Set(emails).size).toBe(emails.length)
    expect(emails.every(isSampleEmail)).toBe(true)
  })

  it('recognises sample emails case-insensitively and nothing else', () => {
    expect(isSampleEmail(`Product+X@${SAMPLE_EMAIL_DOMAIN.toUpperCase()}`)).toBe(true)
    expect(isSampleEmail('owner@aeiforo-steel.demo')).toBe(false)
    expect(isSampleEmail(`someone@evil-${SAMPLE_EMAIL_DOMAIN}`)).toBe(false)
  })

  it('maps every persona key to a role', () => {
    for (const k of PERSONA_KEYS) expect(PERSONA_ROLE[k].role).toBeTruthy()
    expect(PERSONA_ROLE.product.membership).toBe('internal')
    expect(PERSONA_ROLE.importer.membership).toBe('customer')
  })

  it('creates password hashes that nothing can match', async () => {
    const a = unusablePasswordHash()
    const b = unusablePasswordHash()
    expect(a).not.toBe(b)
    expect(await bcrypt.compare('', a)).toBe(false)
    expect(await bcrypt.compare('FeTrail-Demo-2026!', a)).toBe(false)
  })
})

describe('gtin14', () => {
  it('appends the GS1 check digit', () => {
    expect(gtin14('0400638133393')).toBe('04006381333931')
    expect(gtin14('0200001000001')).toHaveLength(14)
  })

  it('rejects malformed bodies', () => {
    expect(() => gtin14('123')).toThrow()
    expect(() => gtin14('04006381333a3')).toThrow()
  })
})
