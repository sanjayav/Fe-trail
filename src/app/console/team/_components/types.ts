import type { MasterdataArea, MembershipKind, PartyKind, RoleKey, ScopeType } from '@/server/db/schema'
import type { RoleDef } from '@/domain/roles'

/** Localised, serialisable data handed from the server page to the client pickers. */
export interface PickerRole {
  key: RoleKey
  label: string
  description: string
  side: RoleDef['side']
  scopes: ScopeType[]
}

export interface PickerOptions {
  products: { id: string; label: string }[]
  steps: { id: string; productId: string; label: string }[]
  parties: { id: string; label: string; kind: PartyKind; tier: number }[]
  passports: { id: string; label: string; productId: string }[]
  areas: { id: MasterdataArea; label: string }[]
}

export interface Grantable {
  all: boolean
  keys: string[]
}

export const SIDE_FOR_KIND: Record<MembershipKind, RoleDef['side']> = {
  internal: 'producer',
  supplier: 'supplier',
  third_party: 'third_party',
  customer: 'customer',
}

export const grantKey = (role: RoleKey, scopeType: ScopeType, scopeId: string | null): string =>
  `${role}|${scopeType}|${scopeId ?? ''}`
