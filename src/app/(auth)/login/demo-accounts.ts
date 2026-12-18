/**
 * Seeded pilot users (src/server/db/seed.ts, CONVENTIONS "Demo tenant").
 * Shown on the login page as one-click fills for the live pilot demo.
 * Shown only when FE_TRAIL_SHOW_DEMO=1. Platform (Aeiforo / SmartESG) accounts are
 * never listed here and use a separate secret password (PLATFORM_PASSWORD).
 */
export const DEMO_PASSWORD = 'FeTrail-Demo-2026!'

export type DemoGroup = 'producer' | 'supplyChain' | 'customer'

export interface DemoAccount {
  key: string
  email: string
  group: DemoGroup
}

export const DEMO_ACCOUNTS: DemoAccount[] = [
  { key: 'owner', email: 'owner@huagang.demo', group: 'producer' },
  { key: 'product', email: 'product@huagang.demo', group: 'producer' },
  { key: 'steward', email: 'steward@huagang.demo', group: 'producer' },
  { key: 'reviewer', email: 'reviewer@huagang.demo', group: 'producer' },
  { key: 'supplier', email: 'supplier@pellet.demo', group: 'supplyChain' },
  { key: 'mine', email: 'mine@ore.demo', group: 'supplyChain' },
  { key: 'alloy', email: 'alloy@ferro.demo', group: 'supplyChain' },
  { key: 'lab', email: 'lab@sgs.demo', group: 'supplyChain' },
  { key: 'importer', email: 'importer@eu.demo', group: 'customer' },
]

export const DEMO_GROUPS: DemoGroup[] = ['producer', 'supplyChain', 'customer']
