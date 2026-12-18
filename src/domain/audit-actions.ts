/**
 * Every action string written to the audit chain (`appendAudit({ action })`).
 *
 * This is the single list the audit trail (`/console/audit`) and the home
 * activity feed label from: both read `audit.actions.<auditActionKey(action)>`.
 * `appendAudit` only accepts these strings, and `tests/audit-actions.test.ts`
 * checks that every one has an en and zh-CN label, so a new action can't ship
 * as a raw key.
 */
export const AUDIT_ACTIONS = [
  // organisation & platform
  'tenant.created',
  'tenant.provisioned',
  'tenant.trial_extended',
  'tenant.converted_full',
  'plan.upgrade_requested',
  'org.profile.update',
  'org.bpnl.mint',
  'brand.update',
  'sandbox.deleted',
  'workspace.reset',
  'sample_data.loaded',
  'sample_data.cleared',
  // team & access
  'team.invite',
  'team.invite.reissue',
  'team.invite.revoke',
  'team.role.grant',
  'team.role.revoke',
  'team.role.extend',
  'role.granted',
  'role.revoked',
  'invitation.created',
  'invitation.reissued',
  'invitation.accepted',
  'access.request.create',
  'access.request.cancel',
  'access.request.approve',
  'access.request.reject',
  'access.review.start',
  'access.review.decide',
  'access.review.close',
  'perspective.switched',
  'perspective.exited',
  // suppliers & master data
  'supplier.invited',
  'supplier.status_changed',
  'supplier.onboarding_owner_changed',
  'party.profile_updated',
  'site.created',
  'site.updated',
  'site.bpns_minted',
  'material.created',
  'material.updated',
  'certificate.created',
  'certificate.updated',
  // products & process
  'product.created',
  'product.updated',
  'product.data_set_changed',
  'process_map.created',
  'process.map_reset',
  'process.map_published',
  'process.step_added',
  'process.step_moved',
  'process.step_removed',
  'process.step_updated',
  // data collection & production
  'task.created',
  'task.delegated',
  'task.submitted',
  'task.accepted',
  'task.rejected',
  'production.heat_recorded',
  'production.chemistry_recorded',
  // passports & compliance
  'passport.create',
  'passport.submit',
  'passport.return',
  'passport.approve',
  'passport.publish',
  'passport.revise',
  'passport.suspend',
  'passport.reinstate',
  'passport.revoke',
  'cbam.export',
  'copilot.run',
] as const

export type AuditAction = (typeof AUDIT_ACTIONS)[number]

/** Message key under `audit.actions` (next-intl keys can't contain dots). */
export function auditActionKey(action: string): string {
  return action.replace(/\./g, '_')
}

/**
 * Readable fallback for an action without a label (e.g. one recorded by an
 * older release): `team.role.grant` → `team role grant`. Never a raw key.
 */
export function humaniseAuditAction(action: string): string {
  const words = action.split(/[._\s]+/).filter(Boolean)
  return words.length ? words.join(' ').toLowerCase() : action
}

/** The `audit` namespace translator (structural, so any next-intl `t` fits). */
export interface AuditTranslator {
  (key: string): string
  has(key: string): boolean
}

/**
 * Label for an audit action, from `audit.actions`. Labels are verb phrases that
 * follow the actor ("granted a role" · "授予了角色"); pass `capitalise` where the
 * label stands alone, such as a table cell.
 */
export function auditActionLabel(t: AuditTranslator, action: string, opts: { capitalise?: boolean } = {}): string {
  const key = `actions.${auditActionKey(action)}`
  const label = t.has(key) ? t(key) : humaniseAuditAction(action)
  return opts.capitalise ? label.charAt(0).toUpperCase() + label.slice(1) : label
}
