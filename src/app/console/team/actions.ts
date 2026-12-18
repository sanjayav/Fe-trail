'use server'

import { revalidatePath } from 'next/cache'
import { getTranslations } from 'next-intl/server'
import { z } from 'zod'
import { fail, ok, type ActionResult } from '@/lib/action'
import { ROLE_BY_KEY } from '@/domain/roles'
import type { MembershipKind, RoleKey, ScopeType } from '@/server/db/schema'
import { requireTenant, type TenantCtx } from '@/server/auth/session'
import { can } from '@/server/auth/rbac'
import { createInvitation } from '@/server/auth/invitations'
import { appendAudit } from '@/server/services/audit'
import { countOtherPermanentOrgOwners, setAssignmentExpiry } from '@/server/services/access'
import {
  SIDE_FOR_KIND,
  canGrant,
  countOrgOwners,
  deleteAssignment,
  expireInvitation,
  findMemberByEmail,
  getAssignment,
  getMember,
  getPendingInvitation,
  getScopeOptions,
  insertAssignment,
  type Scope,
  type ScopeOptions,
} from '@/server/services/team'

const ROLE_KEYS = Object.keys(ROLE_BY_KEY) as [RoleKey, ...RoleKey[]]
const SCOPE_TYPES = [
  'org',
  'product',
  'masterdata',
  'step',
  'party',
  'passport',
] as const satisfies readonly ScopeType[]
const KINDS = ['internal', 'supplier', 'third_party', 'customer'] as const satisfies readonly MembershipKind[]

const scopeFields = {
  role: z.enum(ROLE_KEYS),
  scopeType: z.enum(SCOPE_TYPES),
  scopeId: z
    .string()
    .trim()
    .max(64)
    .optional()
    .transform((v) => (v ? v : null)),
}

function revalidateTeam(userId?: string) {
  revalidatePath('/console/team')
  if (userId) revalidatePath(`/console/team/${userId}`)
}

/** Scope + delegation check shared by invite / grant / reissue. Returns an error key or null. */
function checkGrant(
  ctx: TenantCtx,
  options: ScopeOptions,
  role: RoleKey,
  scope: Scope,
  kind: MembershipKind,
): 'roleSide' | 'scopeNotAllowed' | 'delegation' | null {
  const def = ROLE_BY_KEY[role]
  if (def.side !== SIDE_FOR_KIND[kind]) return 'roleSide'
  if (!def.scopes.includes(scope.type)) return 'scopeNotAllowed'
  if (!canGrant(ctx, options, role, scope)) return 'delegation'
  return null
}

// ─── Invite ──────────────────────────────────────────────────────────────────

const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  name: z
    .string()
    .trim()
    .max(120)
    .transform((v) => (v === '' ? null : v)),
  locale: z.enum(['en', 'zh-CN']),
  kind: z.enum(KINDS),
  partyId: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : null)),
  ...scopeFields,
})

export async function inviteMemberAction(
  _prev: ActionResult<{ url: string }>,
  formData: FormData,
): Promise<ActionResult<{ url: string }>> {
  const ctx = await requireTenant()
  const t = await getTranslations('team')

  const parsed = inviteSchema.safeParse({
    email: formData.get('email') ?? '',
    name: formData.get('name') ?? '',
    locale: formData.get('locale') ?? 'zh-CN',
    kind: formData.get('kind') ?? 'internal',
    partyId: formData.get('partyId') ?? undefined,
    role: formData.get('role') ?? '',
    scopeType: formData.get('scopeType') ?? 'org',
    scopeId: formData.get('scopeId') ?? undefined,
  })
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {}
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? 'form')
      fieldErrors[key] ??= t('errors.fieldInvalid')
    }
    return fail(t('errors.invalid'), fieldErrors)
  }
  const input = parsed.data
  const options = await getScopeOptions(ctx.tenantId)

  // External members must belong to a party of the matching kind.
  let partyId: string | null = null
  if (input.kind !== 'internal') {
    const party = options.parties.find((p) => p.id === input.partyId)
    if (!party || party.kind !== input.kind)
      return fail(t('errors.partyRequired'), { partyId: t('errors.partyRequired') })
    partyId = party.id
  }
  const scope: Scope = {
    type: input.scopeType,
    id: input.scopeType === 'org' ? null : input.scopeType === 'party' && partyId ? partyId : input.scopeId,
  }
  // Delegation (checkGrant) lets e.g. a product admin hand out product-scoped roles to colleagues.
  // Admitting people on behalf of an external party would let them act as that supplier, so it
  // needs org-level team management.
  if ((input.kind !== 'internal' || scope.type === 'party') && !can(ctx, 'team.manage', { type: 'org' })) {
    return fail(t('errors.forbidden'))
  }
  const err = checkGrant(ctx, options, input.role, scope, input.kind)
  if (err) return fail(t(`errors.${err}`))

  if (await findMemberByEmail(ctx.tenantId, input.email)) {
    return fail(t('errors.alreadyMember'), { email: t('errors.alreadyMember') })
  }

  const { id: invitationId, url } = await createInvitation({
    tenantId: ctx.tenantId,
    invitedBy: ctx.userId,
    email: input.email,
    name: input.name,
    role: input.role,
    scopeType: scope.type,
    scopeId: scope.id,
    partyId,
    kind: input.kind,
    locale: input.locale,
  })

  await appendAudit({
    tenantId: ctx.tenantId,
    actorUserId: ctx.userId,
    action: 'team.invite',
    entityType: 'invitation',
    entityId: invitationId,
    data: {
      role: input.role,
      scopeType: scope.type,
      scopeId: scope.id,
      grantee: input.email,
      kind: input.kind,
      partyId,
    },
  })
  revalidateTeam()
  return ok({ url }, t('invite.created'))
}

// ─── Grant / revoke ──────────────────────────────────────────────────────────

const grantSchema = z.object({
  userId: z.uuid(),
  validUntil: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v)),
  ...scopeFields,
})

export async function grantRoleAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireTenant()
  const t = await getTranslations('team')

  const parsed = grantSchema.safeParse({
    userId: formData.get('userId') ?? '',
    validUntil: formData.get('validUntil') ?? undefined,
    role: formData.get('role') ?? '',
    scopeType: formData.get('scopeType') ?? 'org',
    scopeId: formData.get('scopeId') ?? undefined,
  })
  if (!parsed.success) return fail(t('errors.invalid'))
  const input = parsed.data

  const member = await getMember(ctx.tenantId, input.userId)
  if (!member) return fail(t('errors.memberNotFound'))

  const options = await getScopeOptions(ctx.tenantId)
  const scope: Scope = {
    type: input.scopeType,
    id:
      input.scopeType === 'org'
        ? null
        : input.scopeType === 'party' && member.kind !== 'internal' && member.partyId
          ? member.partyId
          : input.scopeId,
  }
  if ((member.kind !== 'internal' || scope.type === 'party') && !can(ctx, 'team.manage', { type: 'org' })) {
    return fail(t('errors.forbidden'))
  }
  const err = checkGrant(ctx, options, input.role, scope, member.kind)
  if (err) return fail(t(`errors.${err}`))

  let validUntil: Date | null = null
  if (input.validUntil) {
    validUntil = new Date(`${input.validUntil}T23:59:59+08:00`)
    if (Number.isNaN(validUntil.getTime()) || validUntil.getTime() < Date.now()) return fail(t('errors.validUntilPast'))
  }

  const res = await insertAssignment({
    tenantId: ctx.tenantId,
    userId: member.userId,
    role: input.role,
    scope,
    grantedBy: ctx.userId,
    validUntil,
  })
  if (res.duplicate) return fail(t('errors.duplicate'))

  await appendAudit({
    tenantId: ctx.tenantId,
    actorUserId: ctx.userId,
    action: 'team.role.grant',
    entityType: 'role_assignment',
    entityId: res.id,
    data: {
      role: input.role,
      scopeType: scope.type,
      scopeId: scope.id,
      grantee: member.userId,
      granteeEmail: member.email,
      validUntil: validUntil?.toISOString() ?? null,
    },
  })
  revalidateTeam(member.userId)
  revalidatePath('/console/access')
  return ok(undefined, t('grant.granted'))
}

const revokeSchema = z.object({ assignmentId: z.uuid() })

export async function revokeRoleAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireTenant()
  const t = await getTranslations('team')

  const parsed = revokeSchema.safeParse({ assignmentId: formData.get('assignmentId') ?? '' })
  if (!parsed.success) return fail(t('errors.invalid'))

  const row = await getAssignment(ctx.tenantId, parsed.data.assignmentId)
  if (!row) return fail(t('errors.assignmentNotFound'))

  const options = await getScopeOptions(ctx.tenantId)
  const scope: Scope = { type: row.scopeType, id: row.scopeId }
  // Revoking follows the same delegation rule as granting.
  if (!canGrant(ctx, options, row.role, scope)) return fail(t('errors.delegation'))

  if (row.role === 'org_owner' && (await countOrgOwners(ctx.tenantId)) <= 1) {
    return fail(t('errors.lastOwner'))
  }

  const deleted = await deleteAssignment(ctx.tenantId, row.id)
  if (!deleted) return fail(t('errors.assignmentNotFound'))

  await appendAudit({
    tenantId: ctx.tenantId,
    actorUserId: ctx.userId,
    action: 'team.role.revoke',
    entityType: 'role_assignment',
    entityId: row.id,
    data: { role: row.role, scopeType: row.scopeType, scopeId: row.scopeId, grantee: row.userId },
  })
  revalidateTeam(row.userId)
  revalidatePath('/console/access')
  return ok(undefined, t('grant.revoked'))
}

// ─── Extend / time-limit ─────────────────────────────────────────────────────

const extendSchema = z.object({
  assignmentId: z.uuid(),
  validUntil: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v)),
})

/**
 * Sets a new expiry on a grant (active or already expired) — "Extend" on expired and
 * expiring grants. Same delegation rule as granting; external members and party
 * scopes need org-level team management. Empty date = no expiry.
 */
export async function extendGrantAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireTenant()
  const t = await getTranslations('team')

  const parsed = extendSchema.safeParse({
    assignmentId: formData.get('assignmentId') ?? '',
    validUntil: formData.get('validUntil') ?? undefined,
  })
  if (!parsed.success) return fail(t('errors.invalid'))

  const row = await getAssignment(ctx.tenantId, parsed.data.assignmentId)
  if (!row) return fail(t('errors.assignmentNotFound'))
  // Separation of duties: holding a time-limited grant always satisfies the delegation
  // rule for that same grant, so without this anyone could make their own access permanent.
  if (row.userId === ctx.userId) return fail(t('errors.forbidden'))
  const member = await getMember(ctx.tenantId, row.userId)
  if (!member) return fail(t('errors.memberNotFound'))

  const options = await getScopeOptions(ctx.tenantId)
  const scope: Scope = { type: row.scopeType, id: row.scopeId }
  if ((member.kind !== 'internal' || scope.type === 'party') && !can(ctx, 'team.manage', { type: 'org' })) {
    return fail(t('errors.forbidden'))
  }
  if (!canGrant(ctx, options, row.role, scope)) return fail(t('errors.delegation'))

  let validUntil: Date | null = null
  if (parsed.data.validUntil) {
    validUntil = new Date(`${parsed.data.validUntil}T23:59:59+08:00`)
    if (Number.isNaN(validUntil.getTime()) || validUntil.getTime() < Date.now()) return fail(t('errors.validUntilPast'))
  }
  // An expiry on an owner grant is a delayed revoke: keep at least one permanent owner.
  if (
    row.role === 'org_owner' &&
    row.scopeType === 'org' &&
    validUntil !== null &&
    (await countOtherPermanentOrgOwners(ctx.tenantId, row.id)) === 0
  ) {
    return fail(t('errors.lastOwner'))
  }

  const updated = await setAssignmentExpiry(ctx.tenantId, [row.id], validUntil)
  if (!updated.length) return fail(t('errors.assignmentNotFound'))

  await appendAudit({
    tenantId: ctx.tenantId,
    actorUserId: ctx.userId,
    action: 'team.role.extend',
    entityType: 'role_assignment',
    entityId: row.id,
    data: {
      role: row.role,
      scopeType: row.scopeType,
      scopeId: row.scopeId,
      grantee: row.userId,
      previousValidUntil: row.validUntil?.toISOString() ?? null,
      validUntil: validUntil?.toISOString() ?? null,
    },
  })
  revalidateTeam(row.userId)
  revalidatePath('/console/access')
  return ok(undefined, t('grant.extended'))
}

// ─── Pending invitations ─────────────────────────────────────────────────────

const invitationIdSchema = z.object({ invitationId: z.uuid() })

/** Tokens are stored hashed, so "copy link again" issues a fresh token and expires the old one. */
export async function reissueInvitationAction(
  _prev: ActionResult<{ url: string }>,
  formData: FormData,
): Promise<ActionResult<{ url: string }>> {
  const ctx = await requireTenant()
  const t = await getTranslations('team')

  const parsed = invitationIdSchema.safeParse({ invitationId: formData.get('invitationId') ?? '' })
  if (!parsed.success) return fail(t('errors.invalid'))

  const inv = await getPendingInvitation(ctx.tenantId, parsed.data.invitationId)
  if (!inv) return fail(t('errors.invitationNotFound'))

  const options = await getScopeOptions(ctx.tenantId)
  const err = checkGrant(ctx, options, inv.role, { type: inv.scopeType, id: inv.scopeId }, inv.kind)
  if (err) return fail(t(`errors.${err}`))

  const { url } = await createInvitation({
    tenantId: ctx.tenantId,
    invitedBy: ctx.userId,
    email: inv.email,
    name: inv.name,
    role: inv.role,
    scopeType: inv.scopeType,
    scopeId: inv.scopeId,
    partyId: inv.partyId,
    kind: inv.kind,
    locale: inv.locale,
  })
  await expireInvitation(ctx.tenantId, inv.id)

  await appendAudit({
    tenantId: ctx.tenantId,
    actorUserId: ctx.userId,
    action: 'team.invite.reissue',
    entityType: 'invitation',
    entityId: inv.id,
    data: { role: inv.role, scopeType: inv.scopeType, scopeId: inv.scopeId, grantee: inv.email },
  })
  revalidateTeam()
  return ok({ url }, t('invite.reissued'))
}

export async function revokeInvitationAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireTenant()
  const t = await getTranslations('team')

  const parsed = invitationIdSchema.safeParse({ invitationId: formData.get('invitationId') ?? '' })
  if (!parsed.success) return fail(t('errors.invalid'))

  const inv = await getPendingInvitation(ctx.tenantId, parsed.data.invitationId)
  if (!inv) return fail(t('errors.invitationNotFound'))

  const options = await getScopeOptions(ctx.tenantId)
  if (inv.invitedBy !== ctx.userId && !canGrant(ctx, options, inv.role, { type: inv.scopeType, id: inv.scopeId })) {
    return fail(t('errors.delegation'))
  }

  await expireInvitation(ctx.tenantId, inv.id)
  await appendAudit({
    tenantId: ctx.tenantId,
    actorUserId: ctx.userId,
    action: 'team.invite.revoke',
    entityType: 'invitation',
    entityId: inv.id,
    data: { role: inv.role, scopeType: inv.scopeType, scopeId: inv.scopeId, grantee: inv.email },
  })
  revalidateTeam()
  return ok(undefined, t('invite.revoked'))
}
