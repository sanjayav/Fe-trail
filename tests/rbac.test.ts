import { describe, expect, it } from 'vitest'
import { assertCan, can, listAllowed, scopedProductIds, type RbacCtx } from '@/server/auth/rbac'

const HRC = '11111111-1111-4111-8111-111111111111'
const HDG = '22222222-2222-4222-8222-222222222222'
const STEP_BOF = '33333333-3333-4333-8333-333333333333'
const PELLET = '44444444-4444-4444-8444-444444444444'
const MINE = '55555555-5555-4555-8555-555555555555'

const ctx = (roles: RbacCtx['roles'], platformRole: RbacCtx['platformRole'] = null): RbacCtx => ({
  roles,
  platformRole,
})

describe('rbac.can', () => {
  it('org owner can do everything everywhere', () => {
    const owner = ctx([{ role: 'org_owner', scopeType: 'org', scopeId: null }])
    expect(can(owner, 'org.manage')).toBe(true)
    expect(can(owner, 'passport.publish', { type: 'product', id: HDG })).toBe(true)
    expect(can(owner, 'masterdata.edit', { type: 'masterdata', id: 'sites' })).toBe(true)
    expect(can(owner, 'team.manage', { type: 'org' })).toBe(true)
  })

  it('product admin is confined to their product', () => {
    const pa = ctx([{ role: 'product_admin', scopeType: 'product', scopeId: HRC, productId: HRC }])
    expect(can(pa, 'process.edit', { type: 'product', id: HRC })).toBe(true)
    expect(can(pa, 'process.edit', { type: 'product', id: HDG })).toBe(false)
    expect(can(pa, 'passport.create', { type: 'passport', id: 'p1', productId: HRC })).toBe(true)
    expect(can(pa, 'passport.create', { type: 'passport', id: 'p2', productId: HDG })).toBe(false)
    expect(can(pa, 'passport.publish', { type: 'product', id: HRC })).toBe(false)
    expect(can(pa, 'team.manage')).toBe(false)
    expect(can(pa, 'product.manage', { type: 'org' })).toBe(false)
    expect(can(pa, 'product.manage')).toBe(true) // holds it somewhere
  })

  it('data steward is limited to their master-data area', () => {
    const st = ctx([{ role: 'data_steward', scopeType: 'masterdata', scopeId: 'suppliers' }])
    expect(can(st, 'masterdata.edit', { type: 'masterdata', id: 'suppliers' })).toBe(true)
    expect(can(st, 'masterdata.edit', { type: 'masterdata', id: 'sites' })).toBe(false)
    expect(can(st, 'supplier.delegate')).toBe(true)
    expect(can(st, 'passport.create')).toBe(false)
  })

  it('step owner grants cover their step and count for the product', () => {
    const so = ctx([{ role: 'step_owner', scopeType: 'step', scopeId: STEP_BOF, productId: HRC }])
    expect(can(so, 'data.submit', { type: 'step', id: STEP_BOF })).toBe(true)
    expect(can(so, 'data.submit', { type: 'step', id: 'other' })).toBe(false)
    expect(can(so, 'data.submit', { type: 'product', id: HRC })).toBe(true)
    expect(can(so, 'data.submit', { type: 'product', id: HDG })).toBe(false)
    expect(can(so, 'data.review', { type: 'product', id: HRC })).toBe(false)
  })

  it('supplier admin is limited to their party', () => {
    const sa = ctx([{ role: 'supplier_admin', scopeType: 'party', scopeId: PELLET }])
    expect(can(sa, 'data.submit', { type: 'party', id: PELLET })).toBe(true)
    expect(can(sa, 'supplier.invite', { type: 'party', id: PELLET })).toBe(true)
    expect(can(sa, 'data.submit', { type: 'party', id: MINE })).toBe(false)
    expect(can(sa, 'data.review')).toBe(false)
    expect(can(sa, 'audit.read')).toBe(false)
  })

  it('platform owner reads everything but cannot write without a role', () => {
    const admin = ctx([], 'owner')
    expect(can(admin, 'audit.read', { type: 'product', id: HRC })).toBe(true)
    expect(can(admin, 'compliance.view')).toBe(true)
    expect(can(admin, 'passport.publish')).toBe(false)
    expect(can(ctx([], 'partner'), 'audit.read')).toBe(false)
  })

  it('assertCan throws forbidden', () => {
    const none = ctx([])
    expect(() => assertCan(none, 'audit.read')).toThrowError('forbidden')
    expect(() => assertCan(ctx([{ role: 'auditor', scopeType: 'org', scopeId: null }]), 'audit.read')).not.toThrow()
  })

  it('listAllowed and scopedProductIds', () => {
    const multi = ctx([
      { role: 'reviewer', scopeType: 'org', scopeId: null },
      { role: 'product_admin', scopeType: 'product', scopeId: HRC, productId: HRC },
      { role: 'contributor', scopeType: 'step', scopeId: STEP_BOF, productId: HDG },
    ])
    expect(listAllowed(multi, ['data.review', 'passport.publish', 'process.edit'])).toEqual([
      'data.review',
      'process.edit',
    ])
    expect(scopedProductIds(multi, 'data.review')).toBe('all')
    expect(scopedProductIds(multi, 'process.edit')).toEqual([HRC])
    expect(scopedProductIds(multi, 'production.record')).toEqual([HRC, HDG])
    expect(scopedProductIds(multi, 'org.manage')).toEqual([])
    expect(scopedProductIds(ctx([], 'owner'), 'audit.read')).toBe('all')
  })
})
