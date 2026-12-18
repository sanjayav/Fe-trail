/**
 * Sample personas — the fictional users the sample-data loader creates so a
 * workspace owner can "view as" a supplier, a lab, an EU importer and so on.
 *
 * Pure module (no DB, no `next/*`): unit-tested in tests/sandbox.test.ts.
 */
import { randomBytes } from 'node:crypto'
import type { MembershipKind, RoleKey } from '@/server/db/schema'

export const PERSONA_KEYS = ['product', 'reviewer', 'supplier', 'subsupplier', 'lab', 'importer'] as const
export type PersonaKey = (typeof PERSONA_KEYS)[number]

/** Reserved TLD (RFC 2606): mail to these addresses can never be delivered. */
export const SAMPLE_EMAIL_DOMAIN = 'sample.fetrail.invalid'

/** The role each persona represents (its primary grant; some hold more). */
export const PERSONA_ROLE: Record<PersonaKey, { role: RoleKey; membership: MembershipKind }> = {
  product: { role: 'product_admin', membership: 'internal' },
  reviewer: { role: 'reviewer', membership: 'internal' },
  supplier: { role: 'supplier_admin', membership: 'supplier' },
  subsupplier: { role: 'supplier_admin', membership: 'supplier' },
  lab: { role: 'lab', membership: 'third_party' },
  importer: { role: 'customer_viewer', membership: 'customer' },
}

/** Lower-case, `a-z 0-9 -` only — the part of a tenant slug that goes into a persona email. */
function emailSafe(slug: string): string {
  const s = slug
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return s || 'workspace'
}

/** Globally unique, undeliverable persona email, e.g. `supplier+aeiforo-steel@sample.fetrail.invalid`. */
export function personaEmail(key: PersonaKey, tenantSlug: string): string {
  return `${key}+${emailSafe(tenantSlug)}@${SAMPLE_EMAIL_DOMAIN}`
}

export function isSampleEmail(email: string): boolean {
  return email.toLowerCase().endsWith(`@${SAMPLE_EMAIL_DOMAIN}`)
}

/**
 * A password hash that no password can ever match: bcrypt.compare() returns
 * false for anything that is not a 60-char bcrypt hash. Random so two personas
 * never share a value.
 */
export function unusablePasswordHash(): string {
  return `!sample-persona!${randomBytes(16).toString('hex')}`
}
