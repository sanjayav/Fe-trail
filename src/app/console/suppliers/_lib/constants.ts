/** Client-safe supplier-network constants (shared by the service, actions and forms). */
import type { PartyKind, PartyStatus } from '@/server/db/schema'

export const SUPPLIER_KINDS = ['supplier', 'third_party', 'customer'] as const satisfies readonly Exclude<
  PartyKind,
  'producer'
>[]

/** Functional roles a party plays in the chain (stored in parties.roles). */
export const PARTY_ROLES = [
  'ore_supplier',
  'pellet_supplier',
  'coke_supplier',
  'scrap_supplier',
  'alloy_supplier',
  'precursor_supplier',
  'zinc_supplier',
  'lab',
  'verifier',
  'importer',
  'logistics',
] as const

/** Roles offered per party kind in the onboarding form. */
export const ROLES_FOR_KIND: Record<(typeof SUPPLIER_KINDS)[number], readonly (typeof PARTY_ROLES)[number][]> = {
  supplier: [
    'ore_supplier',
    'pellet_supplier',
    'coke_supplier',
    'scrap_supplier',
    'alloy_supplier',
    'precursor_supplier',
    'zinc_supplier',
    'logistics',
  ],
  third_party: ['lab', 'verifier'],
  customer: ['importer'],
}

export const PIPELINE: PartyStatus[] = ['invited', 'onboarding', 'active']

/** Trial plan: supplier tree depth is capped at three tiers. */
export const TRIAL_MAX_TIER = 3
