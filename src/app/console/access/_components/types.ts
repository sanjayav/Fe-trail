import type { Permission } from '@/domain/roles'
import type { MembershipKind, RoleKey, ScopeType } from '@/server/db/schema'
import type { CoverageReason } from '@/server/services/access'

/** Serialisable, localised explanation handed to the Explain panel. */
export interface ExplainTraceView {
  id: string | null
  role: RoleKey
  roleLabel: string
  scopeType: ScopeType
  scopeLabel: string
  scopeDetail: string | null
  grantedBy: string | null
  grantedAt: string | null
  validUntil: string | null
  expired: boolean
  hasPermission: boolean
  covers: boolean
  coverage: CoverageReason
  decisive: boolean
}

export interface ExplainSuggestionView {
  role: RoleKey
  roleLabel: string
  roleDescription: string
  scopeType: ScopeType
  scopeId: string | null
  scopeLabel: string
  /** the viewer may grant this to the subject right away (delegation rule) */
  canGrant: boolean
}

export interface ExplainView {
  allowed: boolean
  via: 'platform' | 'grant' | null
  subject: { userId: string; name: string; kind: MembershipKind; self: boolean }
  permission: Permission
  permissionLabel: string
  object: { type: ScopeType; id: string | null; label: string; detail: string | null }
  traces: ExplainTraceView[]
  suggestions: ExplainSuggestionView[]
}

/** Picker data for the explain form. */
export interface ExplainPeople {
  userId: string
  name: string
  kind: MembershipKind
  partyLabel: string | null
}

export interface ScopePickerOption {
  id: string
  label: string
  group?: string
}

export interface ExplainObjects {
  products: ScopePickerOption[]
  steps: ScopePickerOption[]
  passports: ScopePickerOption[]
  parties: ScopePickerOption[]
  areas: ScopePickerOption[]
}

export interface PermissionOption {
  key: Permission
  label: string
  alt: string
  group: string
}
