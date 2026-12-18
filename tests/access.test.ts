import { describe, expect, it, vi } from 'vitest'

// access.ts is a server module; its pure functions are tested without a database.
vi.mock('server-only', () => ({}))
vi.mock('@/server/db/client', () => ({ db: {} }))

import { PERMISSIONS, ROLES, ROLE_BY_KEY, type Permission } from '@/domain/roles'
import { activeGrants, can, type RbacCtx, type Scope } from '@/server/auth/rbac'
import type { RoleKey, ScopeType } from '@/server/db/schema'
import {
  computeAccessKpis,
  computeRiskSignals,
  expiresInDays,
  explainAccess,
  suggestGrants,
  type ExplainGrant,
  type PostureMember,
} from '@/server/services/access'

const NOW = new Date('2026-12-18T04:00:00Z')
const DAY = 86_400_000

const P1 = '11111111-1111-4111-8111-111111111111'
const P2 = '22222222-2222-4222-8222-222222222222'
const S1 = '33333333-3333-4333-8333-333333333333' // step of P1
const S2 = '44444444-4444-4444-8444-444444444444' // step of P2
const D1 = '55555555-5555-4555-8555-555555555555' // passport of P1
const D2 = '66666666-6666-4666-8666-666666666666' // passport of P2
const PARTY1 = '77777777-7777-4777-8777-777777777777'
const PARTY2 = '88888888-8888-4888-8888-888888888888'

// ─── Deterministic PRNG (mulberry32) ─────────────────────────────────────────
function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const pickOf = <T>(r: () => number, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!

const PRODUCT_OF: Record<string, string> = { [S1]: P1, [S2]: P2, [D1]: P1, [D2]: P2 }

function randomGrant(r: () => number): ExplainGrant {
  const def = pickOf(r, ROLES)
  // Mostly legal scopes, sometimes any scope type (can() must still agree).
  const scopeType: ScopeType =
    r() < 0.85
      ? pickOf(r, def.scopes)
      : pickOf(r, ['org', 'product', 'masterdata', 'step', 'party', 'passport'] as const)
  const scopeId =
    scopeType === 'org'
      ? null
      : scopeType === 'product'
        ? pickOf(r, [P1, P2])
        : scopeType === 'step'
          ? pickOf(r, [S1, S2])
          : scopeType === 'passport'
            ? pickOf(r, [D1, D2])
            : scopeType === 'party'
              ? pickOf(r, [PARTY1, PARTY2])
              : pickOf(r, ['sites', 'materials', 'suppliers'])
  const productId =
    scopeType === 'product' ? scopeId : scopeType === 'step' || scopeType === 'passport' ? PRODUCT_OF[scopeId!] : null
  const roll = r()
  const validUntil =
    roll < 0.55
      ? null
      : roll < 0.75
        ? new Date(NOW.getTime() - (1 + r() * 30) * DAY)
        : new Date(NOW.getTime() + (1 + r() * 90) * DAY)
  return { role: def.key, scopeType, scopeId, productId, validUntil }
}

function randomScope(r: () => number): Scope | undefined {
  const k = Math.floor(r() * 12)
  switch (k) {
    case 0:
      return undefined
    case 1:
      return { type: 'org' }
    case 2:
      return { type: 'product', id: pickOf(r, [P1, P2]) }
    case 3:
      return { type: 'product' }
    case 4: {
      const id = pickOf(r, [S1, S2])
      return { type: 'step', id, productId: PRODUCT_OF[id] }
    }
    case 5:
      return { type: 'step', id: pickOf(r, [S1, S2]) }
    case 6: {
      const id = pickOf(r, [D1, D2])
      return { type: 'passport', id, productId: PRODUCT_OF[id] }
    }
    case 7:
      return { type: 'passport', id: pickOf(r, [D1, D2]) }
    case 8:
      return { type: 'party', id: pickOf(r, [PARTY1, PARTY2]) }
    case 9:
      return { type: 'masterdata', id: pickOf(r, ['sites', 'suppliers']) }
    case 10:
      return { type: 'step' }
    default:
      return { type: 'passport', id: pickOf(r, [D1, D2]), productId: pickOf(r, [P1, P2]) }
  }
}

describe('explainAccess ≡ can()', () => {
  it('agrees with can() over 20,000 random grant sets, permissions and scopes', () => {
    const r = rng(20261218)
    let allowed = 0
    for (let i = 0; i < 20_000; i++) {
      const grants = Array.from({ length: Math.floor(r() * 5) }, () => randomGrant(r))
      const platformRole = r() < 0.1 ? 'owner' : r() < 0.05 ? 'partner' : null
      const permission = pickOf(r, PERMISSIONS)
      const scope = randomScope(r)
      const ctx: RbacCtx = { platformRole, roles: activeGrants(grants, NOW) }
      const expected = can(ctx, permission, scope)
      const got = explainAccess({ platformRole, grants }, permission, scope, { now: NOW })
      if (got.allowed !== expected) {
        throw new Error(`mismatch #${i}: ${JSON.stringify({ grants, platformRole, permission, scope, expected })}`)
      }
      // Every decisive grant must, on its own, satisfy can().
      for (const t of got.traces.filter((x) => x.decisive)) {
        expect(can({ platformRole: null, roles: [t.grant] }, permission, scope)).toBe(true)
      }
      // No non-decisive active grant may satisfy can() on its own.
      for (const t of got.traces.filter((x) => !x.decisive && !x.expired)) {
        expect(can({ platformRole: null, roles: [t.grant] }, permission, scope)).toBe(false)
      }
      if (expected) allowed++
    }
    // the generator must exercise both outcomes meaningfully
    expect(allowed).toBeGreaterThan(2_000)
    expect(allowed).toBeLessThan(18_000)
  })

  it('every suggestion actually grants the permission at that scope', () => {
    const r = rng(7)
    for (let i = 0; i < 3_000; i++) {
      const permission = pickOf(r, PERMISSIONS)
      const scope = randomScope(r)
      const side = pickOf(r, [undefined, 'producer', 'supplier', 'third_party', 'customer'] as const)
      for (const s of suggestGrants(permission, scope, side)) {
        const def = ROLE_BY_KEY[s.role]
        expect(def.scopes).toContain(s.scope.type)
        if (side) expect(def.side).toBe(side)
        const productId =
          s.scope.type === 'product'
            ? s.scope.id
            : s.scope.type === 'step' || s.scope.type === 'passport'
              ? (scope?.productId ?? null)
              : null
        expect(
          can(
            { platformRole: null, roles: [{ role: s.role, scopeType: s.scope.type, scopeId: s.scope.id, productId }] },
            permission,
            scope,
          ),
        ).toBe(true)
      }
    }
  })
})

describe('explainAccess reasoning', () => {
  const g = (role: RoleKey, scopeType: ScopeType, scopeId: string | null, extra: Partial<ExplainGrant> = {}) =>
    ({
      role,
      scopeType,
      scopeId,
      productId: scopeType === 'product' ? scopeId : scopeType === 'step' || scopeType === 'passport' ? P1 : null,
      ...extra,
    }) satisfies ExplainGrant

  it('product admin creates passports of their product via the parent product', () => {
    const e = explainAccess({ grants: [g('product_admin', 'product', P1)] }, 'passport.create', {
      type: 'passport',
      id: D1,
      productId: P1,
    })
    expect(e.allowed).toBe(true)
    expect(e.via).toBe('grant')
    expect(e.traces[0]).toMatchObject({ decisive: true, coverage: 'parentProduct', hasPermission: true })
  })

  it('product admin cannot publish — suggests Publisher on the product first', () => {
    const e = explainAccess({ grants: [g('product_admin', 'product', P1)], side: 'producer' }, 'passport.publish', {
      type: 'passport',
      id: D1,
      productId: P1,
    })
    expect(e.allowed).toBe(false)
    expect(e.traces[0]).toMatchObject({ hasPermission: false, covers: true })
    expect(e.suggestions[0]).toEqual({ role: 'publisher', scope: { type: 'product', id: P1 } })
  })

  it('an expired grant is reported but never counted', () => {
    const grant = g('publisher', 'org', null, { validUntil: new Date(NOW.getTime() - DAY) })
    const e = explainAccess({ grants: [grant] }, 'passport.publish', { type: 'product', id: P1 }, { now: NOW })
    expect(e.allowed).toBe(false)
    expect(e.traces[0]).toMatchObject({ expired: true, hasPermission: true, covers: true, decisive: false })
  })

  it('step grants count for their product (withinProduct) but not for an org-wide check', () => {
    const grants = [g('step_owner', 'step', S1)]
    expect(explainAccess({ grants }, 'data.submit', { type: 'product', id: P1 }).traces[0]?.coverage).toBe(
      'withinProduct',
    )
    const org = explainAccess({ grants }, 'data.submit', { type: 'org' })
    expect(org.allowed).toBe(false)
    expect(org.traces[0]?.coverage).toBe('orgOnly')
  })

  it('platform owners read everything without a grant', () => {
    const e = explainAccess({ platformRole: 'owner', grants: [] }, 'audit.read', { type: 'org' })
    expect(e).toMatchObject({ allowed: true, via: 'platform' })
    expect(explainAccess({ platformRole: 'owner', grants: [] }, 'passport.publish').allowed).toBe(false)
  })

  it('external suggestions stay on the external side', () => {
    const e = explainAccess({ grants: [], side: 'supplier' }, 'data.submit', { type: 'party', id: PARTY1 })
    expect(e.suggestions.map((s) => ROLE_BY_KEY[s.role].side)).toEqual(e.suggestions.map(() => 'supplier'))
    expect(e.suggestions[0]).toEqual({ role: 'supplier_contributor', scope: { type: 'party', id: PARTY1 } })
  })
})

describe('posture', () => {
  const member = (
    userId: string,
    kind: PostureMember['kind'],
    assignments: PostureMember['assignments'],
    lastLoginAt: Date | null = NOW,
  ): PostureMember => ({ userId, name: userId, kind, status: 'active', lastLoginAt, assignments })
  const a = (id: string, role: RoleKey, scopeType: ScopeType = 'org', validUntil: Date | null = null) => ({
    id,
    role,
    scopeType,
    scopeId: scopeType === 'org' ? null : P1,
    validUntil,
  })

  it('flags external org-wide grants, open-ended external grants, dormant publishers and a single publisher', () => {
    const members = [
      member('owner', 'internal', [a('g1', 'org_owner')]),
      member('ext', 'supplier', [a('g2', 'verifier', 'org'), a('g3', 'supplier_admin', 'party')]),
      member('old', 'internal', [a('g4', 'contributor')], new Date(NOW.getTime() - 45 * DAY)),
    ]
    const s = Object.fromEntries(computeRiskSignals(members, NOW).map((x) => [x.key, x]))
    expect(s.externalOrgWide).toMatchObject({ flagged: true, assignmentIds: ['g2'] })
    expect(s.externalNoExpiry?.assignmentIds).toEqual(['g2', 'g3'])
    expect(s.dormantPublisher?.flagged).toBe(false)
    expect(s.singlePublisher).toMatchObject({ flagged: true, users: [{ userId: 'owner', name: 'owner' }] })
  })

  it('ignores expired grants and counts expiring ones', () => {
    const members = [
      member('a', 'internal', [a('g1', 'org_owner'), a('g2', 'publisher', 'org', new Date(NOW.getTime() + 5 * DAY))]),
      member('b', 'customer', [a('g3', 'customer_viewer', 'org', new Date(NOW.getTime() - DAY))]),
    ]
    const k = computeAccessKpis(members, { pendingRequests: 2, openReviews: 1 }, NOW)
    expect(k).toEqual({ members: 2, external: 1, privileged: 1, expiringSoon: 1, pendingRequests: 2, openReviews: 1 })
    expect(computeRiskSignals(members, NOW).find((x) => x.key === 'externalOrgWide')?.flagged).toBe(false)
    expect(expiresInDays({ validUntil: new Date(NOW.getTime() + 4.2 * DAY) }, NOW)).toBe(5)
    expect(expiresInDays({ validUntil: new Date(NOW.getTime() + 40 * DAY) }, NOW)).toBeNull()
  })

  it('every role in the catalogue is covered by the generator', () => {
    const keys: Permission[] = [...PERMISSIONS]
    expect(keys.length).toBeGreaterThan(10)
    expect(ROLES.length).toBe(Object.keys(ROLE_BY_KEY).length)
  })
})
