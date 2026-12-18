/**
 * Seeded pilot users of the fictional tenant Aeiforo Steel (slug `aeiforo-steel`) (src/server/db/seed.ts, CONVENTIONS "Demo tenant").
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
  { key: 'owner', email: 'owner@aeiforo-steel.demo', group: 'producer' },
  { key: 'product', email: 'product@aeiforo-steel.demo', group: 'producer' },
  { key: 'reviewer', email: 'reviewer@aeiforo-steel.demo', group: 'producer' },
  { key: 'supplier', email: 'supplier@aeiforo-steel.demo', group: 'supplyChain' },
  { key: 'mine', email: 'mine@aeiforo-steel.demo', group: 'supplyChain' },
  { key: 'lab', email: 'lab@aeiforo-steel.demo', group: 'supplyChain' },
  { key: 'importer', email: 'importer@aeiforo-steel.demo', group: 'customer' },
]

export const DEMO_GROUPS: DemoGroup[] = ['producer', 'supplyChain', 'customer']
