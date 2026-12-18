import { SignJWT } from 'jose'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// session.ts / rate-limit.ts are server modules: run them against mocks, without a database.
const dbRows: { users: Record<string, unknown>[] } = { users: [] }
const cookieJar = new Map<string, string>()
let rawCookieHeader = ''

vi.mock('server-only', () => ({}))
vi.mock('@/server/db/client', () => {
  const chain = (): unknown =>
    new Proxy(() => {}, {
      get: (_t, prop) => {
        if (prop === 'then') return (resolve: (v: unknown) => void) => resolve(dbRows.users)
        return chain
      },
      apply: () => chain(),
    })
  return { db: { select: () => chain(), execute: () => Promise.reject(new Error('no database in tests')) } }
})
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (cookieJar.has(name) ? { name, value: cookieJar.get(name)! } : undefined),
    has: (name: string) => cookieJar.has(name),
  }),
  headers: async () => new Headers(rawCookieHeader ? { cookie: rawCookieHeader } : {}),
}))
vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`)
  },
}))

import { evaluateWindow, rateLimit, rateLimitKey, windowStartFor } from '@/lib/rate-limit'
import { clientIpFrom } from '@/lib/security/client-ip'
import { cookieValues, expireCookieHeaders, withSingleCookie } from '@/lib/security/cookies'
import { loginUrl, safeNext } from '@/lib/security/safe-next'
import { sniffType, trustedMime } from '@/lib/security/sniff'
import { sanitizeSvg, svgHasActiveContent } from '@/lib/security/svg'
import { assertSessionSecret, newestValidToken, signSessionToken, verifySessionClaims } from '@/server/auth/jwt'
import {
  assertWritable,
  getSession,
  isTrialExpired,
  readOnlyReason,
  ReadOnlyWorkspaceError,
  sessionVersionMatches,
} from '@/server/auth/session'
import { withActingAs } from '@/server/services/audit'

const SECRET = 'test-secret-that-is-definitely-longer-than-32-chars'
const USER = '0b8f2c3e-1d4a-4f5b-9c6d-7e8f9a0b1c2d'

beforeEach(() => {
  vi.stubEnv('SESSION_SECRET', SECRET)
  dbRows.users = []
  cookieJar.clear()
  rawCookieHeader = ''
})
afterEach(() => vi.unstubAllEnvs())

// ─── Rate limiter ────────────────────────────────────────────────────────────
describe('rate limiter windows', () => {
  it('aligns fixed windows to multiples of the window length', () => {
    expect(windowStartFor(Date.UTC(2026, 0, 1, 10, 7, 30), 15 * 60)).toBe(Date.UTC(2026, 0, 1, 10, 0, 0))
    expect(windowStartFor(Date.UTC(2026, 0, 1, 10, 15, 0), 15 * 60)).toBe(Date.UTC(2026, 0, 1, 10, 15, 0))
    expect(windowStartFor(59_999, 60)).toBe(0)
    expect(windowStartFor(60_000, 60)).toBe(60_000)
  })

  it('allows up to the limit and blocks the hit after it', () => {
    const rule = { limit: 3, windowSec: 60 }
    const start = 120_000
    expect(evaluateWindow(rule, 1, start, start + 1000)).toMatchObject({ ok: true, remaining: 2 })
    expect(evaluateWindow(rule, 3, start, start + 1000)).toMatchObject({ ok: true, remaining: 0 })
    const blocked = evaluateWindow(rule, 4, start, start + 15_000)
    expect(blocked).toMatchObject({ ok: false, remaining: 0, retryAfterSec: 45 })
    expect(blocked.resetAt.getTime()).toBe(start + 60_000)
  })

  it('never reports less than one second to wait', () => {
    expect(evaluateWindow({ limit: 1, windowSec: 60 }, 2, 0, 59_999).retryAfterSec).toBe(1)
  })

  it('hashes identifiers into keys (no raw emails or IPs stored)', () => {
    const k = rateLimitKey('signin:pair', '203.0.113.9|Li.Wei@Example.com')
    expect(k.startsWith('signin:pair:')).toBe(true)
    expect(k).not.toContain('example')
    expect(k).not.toContain('203.0.113.9')
    expect(k).toBe(rateLimitKey('signin:pair', '203.0.113.9|li.wei@example.com'))
  })

  it('fails open when the database is unavailable', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const r = await rateLimit({ bucket: 'test', limit: 1, windowSec: 60 }, 'x')
    expect(r.ok).toBe(true)
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })
})

describe('client IP', () => {
  it('takes the first x-forwarded-for entry (set by the platform edge)', () => {
    expect(clientIpFrom(new Headers({ 'x-forwarded-for': '203.0.113.7, 10.0.0.1' }))).toBe('203.0.113.7')
    expect(clientIpFrom(new Headers({ 'x-real-ip': '2001:db8::1' }))).toBe('2001:db8::1')
  })
  it('ignores garbage and falls back to "unknown"', () => {
    expect(clientIpFrom(new Headers({ 'x-forwarded-for': '<script>' }))).toBe('unknown')
    expect(clientIpFrom(new Headers())).toBe('unknown')
  })
})

// ─── Session tokens and versions ─────────────────────────────────────────────
describe('session tokens', () => {
  it('requires a secret of at least 32 characters, without echoing it', () => {
    expect(() => assertSessionSecret('short-secret')).toThrow(/at least 32/)
    expect(() => assertSessionSecret('short-secret')).not.toThrow(/short-secret/)
    expect(() => assertSessionSecret('')).toThrow()
    expect(() => assertSessionSecret(SECRET)).not.toThrow()
  })

  it('carries sub, sv, iss, iat and exp', async () => {
    const token = await signSessionToken(USER, 3)
    const claims = await verifySessionClaims(token)
    expect(claims).toMatchObject({ userId: USER, sv: 3 })
    const payload = JSON.parse(Buffer.from(token.split('.')[1]!, 'base64url').toString()) as Record<string, unknown>
    expect(payload).toMatchObject({ iss: 'fe-trail', sub: USER, sv: 3 })
    expect(typeof payload.iat).toBe('number')
    expect(typeof payload.exp).toBe('number')
  })

  it('treats tokens issued before `sv` existed as version 0', async () => {
    const legacy = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(USER)
      .setIssuer('fe-trail')
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode(SECRET))
    expect((await verifySessionClaims(legacy))?.sv).toBe(0)
  })

  it('rejects tokens signed with another key or by another issuer', async () => {
    const other = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(USER)
      .setIssuer('someone-else')
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode(SECRET))
    expect(await verifySessionClaims(other)).toBeNull()
    const token = await signSessionToken(USER)
    vi.stubEnv('SESSION_SECRET', 'a-different-secret-also-longer-than-32-chars')
    expect(await verifySessionClaims(token)).toBeNull()
  })

  it('matches versions exactly', () => {
    expect(sessionVersionMatches(0, 0)).toBe(true)
    expect(sessionVersionMatches(undefined, 0)).toBe(true)
    expect(sessionVersionMatches(0, 1)).toBe(false)
    expect(sessionVersionMatches(2, 1)).toBe(false)
  })

  it('picks the newest valid token of several cookie copies', async () => {
    const older = await new SignJWT({ sv: 0 })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('old-user')
      .setIssuer('fe-trail')
      .setIssuedAt(Math.floor(Date.now() / 1000) - 3600)
      .setExpirationTime('2h')
      .sign(new TextEncoder().encode(SECRET))
    const newer = await signSessionToken(USER)
    const best = await newestValidToken([older, 'garbage', newer])
    expect(best?.claims.userId).toBe(USER)
    expect(await newestValidToken(['garbage'])).toBeNull()
  })
})

describe('session loading (sv revocation)', () => {
  const user = (sessionVersion: number) => ({
    id: USER,
    email: 'li.wei@example.com',
    name: 'Li Wei',
    locale: 'zh-CN',
    platformRole: null,
    sessionVersion,
  })

  it('loads a session whose sv matches the user', async () => {
    cookieJar.set('ft_session', await signSessionToken(USER, 2))
    dbRows.users = [user(2)]
    expect((await getSession())?.userId).toBe(USER)
  })

  it('rejects a token after the user’s sessions were revoked', async () => {
    cookieJar.set('ft_session', await signSessionToken(USER, 0))
    dbRows.users = [user(1)]
    expect(await getSession()).toBeNull()
  })

  it('rejects a token for a user that no longer exists', async () => {
    cookieJar.set('ft_session', await signSessionToken(USER, 0))
    dbRows.users = []
    expect(await getSession()).toBeNull()
  })
})

// ─── Expired workspaces ──────────────────────────────────────────────────────
describe('read-only workspaces', () => {
  const now = Date.UTC(2026, 11, 18)
  const past = new Date(now - 1000)
  const future = new Date(now + 86_400_000)

  it('treats an expired trial as read-only, never a full plan', () => {
    expect(isTrialExpired({ plan: 'trial', trialEndsAt: past }, now)).toBe(true)
    expect(isTrialExpired({ plan: 'trial', trialEndsAt: future }, now)).toBe(false)
    expect(isTrialExpired({ plan: 'trial', trialEndsAt: null }, now)).toBe(false)
    expect(isTrialExpired({ plan: 'full', trialEndsAt: past }, now)).toBe(false)
  })

  it('reports why a tenant is read-only', () => {
    const base = { kind: 'pilot', expiresAt: null, plan: 'full', trialEndsAt: null }
    expect(readOnlyReason(base, now)).toBeNull()
    expect(readOnlyReason({ ...base, kind: 'sandbox', expiresAt: past }, now)).toBe('sandbox_expired')
    expect(readOnlyReason({ ...base, plan: 'trial', trialEndsAt: past }, now)).toBe('trial_expired')
  })

  it('assertWritable throws for read-only tenants', () => {
    const tenant = { kind: 'pilot' as const, expiresAt: null, plan: 'trial' as const, trialEndsAt: past }
    expect(() => assertWritable({ tenant } as never, now)).toThrow(ReadOnlyWorkspaceError)
    expect(() => assertWritable({ tenant: { ...tenant, trialEndsAt: future } } as never, now)).not.toThrow()
  })
})

// ─── Return paths ────────────────────────────────────────────────────────────
describe('safeNext', () => {
  it('accepts paths into the signed-in surfaces and passports', () => {
    for (const ok of ['/console', '/console/suppliers', '/portal/tasks?x=1', '/admin', '/p/FT-AEI-1#top'])
      expect(safeNext(ok)).toBe(ok)
  })
  it('rejects anything that could leave the origin or reach other pages', () => {
    for (const bad of [
      null,
      '',
      'https://evil.example/console',
      '//evil.example/console',
      '/\\evil.example',
      '/console\\..\\evil',
      '/%2F%2Fevil.example',
      '/console/%2e%2e/%2f%2fevil',
      '/console\r\nSet-Cookie: x=y',
      '/console\tx',
      '/login',
      '/api/auth/clear',
      '/consolex',
      `/console/${'a'.repeat(600)}`,
    ])
      expect(safeNext(bad)).toBeNull()
  })
  it('builds login URLs that keep only a safe next and the reason', () => {
    expect(loginUrl('/console/suppliers', 'expired')).toBe('/login?next=%2Fconsole%2Fsuppliers&reason=expired')
    expect(loginUrl('//evil.example', 'expired')).toBe('/login?reason=expired')
    expect(loginUrl(null)).toBe('/login')
  })
})

// ─── Cookies ─────────────────────────────────────────────────────────────────
describe('session cookie helpers', () => {
  it('finds every copy of a cookie and keeps only one', () => {
    const header = 'a=1; ft_session=OLD; b=2; ft_session=NEW'
    expect(cookieValues(header, 'ft_session')).toEqual(['OLD', 'NEW'])
    expect(withSingleCookie(header, 'ft_session', 'NEW')).toBe('a=1; b=2; ft_session=NEW')
    expect(withSingleCookie(header, 'ft_session', null)).toBe('a=1; b=2')
  })
  it('expires both the host-only and the shared-domain variants', () => {
    const h = expireCookieHeaders(['ft_session'], { domain: '.aeiforo.co.uk', secure: true })
    expect(h).toHaveLength(2)
    expect(h[0]).toMatch(/^ft_session=; Path=\/; .*Max-Age=0; HttpOnly; SameSite=Lax; Secure$/)
    expect(h[0]).not.toContain('Domain=')
    expect(h[1]).toContain('Domain=.aeiforo.co.uk')
    expect(expireCookieHeaders(['ft_session'], { secure: false })).toHaveLength(1)
  })
})

// ─── Uploads ─────────────────────────────────────────────────────────────────
describe('SVG sanitisation', () => {
  const evil = [
    '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><rect width="1" height="1"/></svg>',
    '<svg onload="alert(1)"><circle r="1"/></svg>',
    "<svg><a href='javascript:alert(1)'><text>x</text></a></svg>",
    '<svg><a xlink:href="data:text/html;base64,PHNjcmlwdD4=">x</a></svg>',
    '<svg><foreignObject><iframe src="https://evil.example"></iframe></foreignObject></svg>',
    '<svg><scr<script>ipt>alert(1)</scr</script>ipt></svg>',
    '<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY x SYSTEM "file:///etc/passwd">]><svg>&x;</svg>',
    '<svg><set attributeName="onmouseover" to="alert(1)"/></svg>',
    '<svg><image href=" javascript:alert(1)"/></svg>',
  ]
  it('detects active content', () => {
    for (const s of evil) expect(svgHasActiveContent(s)).toBe(true)
    expect(svgHasActiveContent('<svg viewBox="0 0 10 10"><path d="M0 0h10v10z" fill="#123"/></svg>')).toBe(false)
  })
  it('strips scripts, handlers, javascript: URLs, foreignObject and entities', () => {
    for (const s of evil) {
      const clean = sanitizeSvg(s)
      expect(svgHasActiveContent(clean), clean).toBe(false)
      expect(clean.toLowerCase()).not.toContain('alert(1)<')
    }
  })
  it('leaves a clean logo untouched', () => {
    const logo = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 0h10v10z"/></svg>'
    expect(sanitizeSvg(logo)).toBe(logo)
  })
})

describe('upload type detection', () => {
  const bytes = (...b: number[]) => new Uint8Array([...b, ...new Array(16).fill(0)])
  const PNG = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)
  const PDF = new TextEncoder().encode('%PDF-1.7\n...')
  const HTML = new TextEncoder().encode('<html><script>alert(1)</script></html>')
  const SVG = new TextEncoder().encode('<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"></svg>')

  it('reads the type from magic bytes', () => {
    expect(sniffType(PNG)).toBe('image/png')
    expect(sniffType(PDF)).toBe('application/pdf')
    expect(sniffType(SVG)).toBe('image/svg+xml')
    expect(sniffType(bytes(0x50, 0x4b, 0x03, 0x04))).toBe('application/zip')
  })
  it('never trusts a client claim the bytes contradict', () => {
    expect(trustedMime('image/png', HTML)).toBe('text/plain')
    expect(trustedMime('application/pdf', PNG)).toBe('image/png')
    expect(trustedMime('image/jpeg', bytes(0x00, 0x01, 0x02))).toBe('application/octet-stream')
    expect(trustedMime('text/html', HTML)).toBe('text/plain')
    expect(trustedMime('image/png', SVG)).toBe('image/svg+xml')
  })
  it('keeps honest claims for office and text formats', () => {
    const xlsx = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    expect(trustedMime(xlsx, bytes(0x50, 0x4b, 0x03, 0x04))).toBe(xlsx)
    expect(trustedMime('text/csv', new TextEncoder().encode('heat,coil\nH1,C1\n'))).toBe('text/csv')
    expect(trustedMime('application/msword', bytes(0xd0, 0xcf, 0x11, 0xe0))).toBe('application/msword')
  })
})

// ─── Audit attribution ───────────────────────────────────────────────────────
describe('"view as" audit attribution', () => {
  it('adds the real user next to the persona, inside the hashed data', () => {
    const acting = { realUserId: 'real', personaUserId: 'persona' }
    expect(withActingAs({ a: 1 }, acting)).toEqual({ a: 1, actingAs: acting })
    expect(withActingAs(null, acting)).toEqual({ actingAs: acting })
    expect(withActingAs({ a: 1 }, null)).toEqual({ a: 1 })
    expect(withActingAs(undefined, null)).toBeNull()
  })
})
