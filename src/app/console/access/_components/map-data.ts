import 'server-only'
import { ROLES } from '@/domain/roles'
import { pick } from '@/lib/i18n-text'
import type { MembershipKind, RoleKey, ScopeType } from '@/server/db/schema'
import { expiresInDays, isExpired } from '@/server/services/access'
import type { Member, ScopeOptions } from '@/server/services/team'
import type { ScopeLabeler } from '@/app/console/team/_components/team-data'

export type MapGroup = MembershipKind

export interface MapPerson {
  id: string
  name: string
  group: MapGroup
  sub: string
  expiringDays: number | null
}
export interface MapRole {
  key: RoleKey
  label: string
  description: string
  side: 'producer' | 'supplier' | 'third_party' | 'customer'
}
export interface MapScope {
  key: string
  type: ScopeType
  label: string
  detail: string | null
  depth: number
  parent: string | null
  section: 'org' | 'masterdata' | 'parties'
}
export interface MapGrant {
  id: string
  userId: string
  role: RoleKey
  scope: string
  days: number | null
  until: string | null
  by: string | null
}
export interface AccessMapData {
  people: MapPerson[]
  roles: MapRole[]
  scopes: MapScope[]
  grants: MapGrant[]
}

export const scopeKey = (type: ScopeType, id: string | null): string => (type === 'org' ? 'org' : `${type}:${id ?? ''}`)

const GROUP_ORDER: MapGroup[] = ['internal', 'supplier', 'third_party', 'customer']

/** Builds the serialisable graph for the access map: people → roles → scope tree (active grants only). */
export function buildAccessMap(input: {
  members: Member[]
  options: ScopeOptions
  label: ScopeLabeler
  locale: string
  formatDate: (d: Date) => string
  now: Date
}): AccessMapData {
  const { members, options, label, locale, formatDate, now } = input
  const partyName = new Map(options.parties.map((p) => [p.id, pick(locale, p.name, p.nameZh)]))
  const active = members.filter((m) => m.status === 'active')

  const grants: MapGrant[] = []
  for (const m of active) {
    for (const a of m.assignments) {
      if (isExpired(a, now)) continue
      grants.push({
        id: a.id,
        userId: m.userId,
        role: a.role,
        scope: scopeKey(a.scopeType, a.scopeId),
        days: expiresInDays(a, now),
        until: a.validUntil ? formatDate(a.validUntil) : null,
        by: a.grantedByName,
      })
    }
  }

  const people: MapPerson[] = GROUP_ORDER.flatMap((g) =>
    active
      .filter((m) => m.kind === g)
      .map((m) => {
        const days = grants
          .filter((x) => x.userId === m.userId && x.days !== null)
          .reduce<number | null>((min, x) => (min === null || (x.days ?? 0) < min ? x.days : min), null)
        return {
          id: m.userId,
          name: m.name,
          group: g,
          sub: (m.partyId ? partyName.get(m.partyId) : null) ?? m.title ?? m.email,
          expiringDays: days,
        }
      }),
  )

  const usedRoles = new Set(grants.map((g) => g.role))
  const roles: MapRole[] = ROLES.filter((r) => usedRoles.has(r.key)).map((r) => ({
    key: r.key,
    label: pick(locale, r.label, r.labelZh),
    description: pick(locale, r.description, r.descriptionZh),
    side: r.side,
  }))

  const used = new Set(grants.map((g) => g.scope))
  const scopes: MapScope[] = [
    { key: 'org', type: 'org', label: label('org', null).label, detail: null, depth: 0, parent: null, section: 'org' },
  ]
  for (const p of options.products) {
    const pk = scopeKey('product', p.id)
    scopes.push({
      key: pk,
      type: 'product',
      label: pick(locale, p.name, p.nameZh),
      detail: null,
      depth: 1,
      parent: 'org',
      section: 'org',
    })
    for (const s of options.steps.filter((x) => x.productId === p.id)) {
      const k = scopeKey('step', s.id)
      if (!used.has(k)) continue
      scopes.push({
        key: k,
        type: 'step',
        label: pick(locale, s.name, s.nameZh),
        detail: null,
        depth: 2,
        parent: pk,
        section: 'org',
      })
    }
    for (const d of options.passports.filter((x) => x.productId === p.id)) {
      const k = scopeKey('passport', d.id)
      if (!used.has(k)) continue
      scopes.push({ key: k, type: 'passport', label: d.upi, detail: null, depth: 2, parent: pk, section: 'org' })
    }
  }
  for (const a of options.areas) {
    const k = scopeKey('masterdata', a)
    if (!used.has(k)) continue
    scopes.push({
      key: k,
      type: 'masterdata',
      label: label('masterdata', a).label,
      detail: null,
      depth: 1,
      parent: 'org',
      section: 'masterdata',
    })
  }
  for (const p of options.parties) {
    const k = scopeKey('party', p.id)
    if (!used.has(k)) continue
    scopes.push({
      key: k,
      type: 'party',
      label: pick(locale, p.name, p.nameZh),
      detail: null,
      depth: 1,
      parent: 'org',
      section: 'parties',
    })
  }
  // Grants on scopes that no longer exist still render (under "Removed item").
  const known = new Set(scopes.map((s) => s.key))
  for (const g of grants) {
    if (known.has(g.scope)) continue
    const [type, id] = g.scope.split(':') as [ScopeType, string | undefined]
    const l = label(type, id ?? null)
    scopes.push({ key: g.scope, type, label: l.label, detail: l.detail, depth: 1, parent: 'org', section: 'org' })
    known.add(g.scope)
  }

  return { people, roles, scopes, grants }
}
