'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { getFormatter, getLocale, getTranslations } from 'next-intl/server'
import { z } from 'zod'
import { fail, ok, type ActionResult } from '@/lib/action'
import { pick } from '@/lib/i18n-text'
import { PERMISSIONS, ROLE_BY_KEY } from '@/domain/roles'
import type { RoleKey, ScopeType } from '@/server/db/schema'
import { requireTenant, type TenantCtx } from '@/server/auth/session'
import { rateLimit } from '@/lib/rate-limit'
import { LIMITS } from '@/lib/security/limits'
import { tooManyRequestsMessage } from '@/lib/security/responses'
import { can } from '@/server/auth/rbac'
import { appendAudit } from '@/server/services/audit'
import {
  DAY_MS,
  closeAccessReview,
  computeRiskSignals,
  createAccessRequest,
  decideReviewItems,
  explainAccess,
  getAccessRequest,
  getMemberPlatformRole,
  getOpenReview,
  setAssignmentExpiry,
  settleAccessRequest,
  startAccessReview,
  canDecideRequest,
  type ExplainGrant,
} from '@/server/services/access'
import {
  SIDE_FOR_KIND,
  canGrant,
  getMember,
  getScopeOptions,
  insertAssignment,
  listMembers,
  resolveScope,
  type Scope,
} from '@/server/services/team'
import { makeScopeLabeler } from '@/app/console/team/_components/team-data'
import type { ExplainView } from './_components/types'

const ROLE_KEYS = Object.keys(ROLE_BY_KEY) as [RoleKey, ...RoleKey[]]
const SCOPE_TYPES = [
  'org',
  'product',
  'masterdata',
  'step',
  'party',
  'passport',
] as const satisfies readonly ScopeType[]

const optionalId = z
  .string()
  .trim()
  .max(64)
  .optional()
  .transform((v) => (v ? v : null))

const dateInput = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v))

/** End of the chosen day in the business time zone; 'past' when not in the future. */
function endOfDay(iso: string | null): Date | null | 'past' {
  if (!iso) return null
  const d = new Date(`${iso}T23:59:59+08:00`)
  if (Number.isNaN(d.getTime()) || d.getTime() < Date.now()) return 'past'
  return d
}

function revalidateAccess(userId?: string) {
  revalidatePath('/console/access')
  revalidatePath('/console/team')
  revalidatePath('/portal/access')
  if (userId) revalidatePath(`/console/team/${userId}`)
}

const isGovernor = (ctx: TenantCtx) => can(ctx, 'team.manage', { type: 'org' })
const isOverseer = (ctx: TenantCtx) => isGovernor(ctx) || can(ctx, 'audit.read', { type: 'org' })

// ─── Explain ("Why can…?") ───────────────────────────────────────────────────

const explainSchema = z.object({
  userId: z.uuid(),
  permission: z.enum(PERMISSIONS),
  scopeType: z.enum(SCOPE_TYPES),
  scopeId: optionalId,
})

export async function explainAccessAction(input: {
  userId: string
  permission: string
  scopeType: string
  scopeId?: string | null
}): Promise<ActionResult<ExplainView>> {
  const ctx = await requireTenant()
  const t = await getTranslations('access')

  const parsed = explainSchema.safeParse({ ...input, scopeId: input.scopeId ?? undefined })
  if (!parsed.success) return fail(t('errors.invalid'))
  const { userId, permission, scopeType } = parsed.data
  const scopeId = scopeType === 'org' ? null : parsed.data.scopeId

  // Explaining someone else's access reveals their grants: governance or oversight only.
  if (userId !== ctx.userId && !isOverseer(ctx)) return fail(t('errors.forbidden'))

  const [member, options, locale, format, tt] = await Promise.all([
    getMember(ctx.tenantId, userId),
    getScopeOptions(ctx.tenantId),
    getLocale(),
    getFormatter(),
    getTranslations('team'),
  ])
  if (!member) return fail(t('errors.memberNotFound'))
  const resolved = resolveScope(options, { type: scopeType, id: scopeId })
  if (!resolved.valid) return fail(t('errors.scopeNotFound'))

  const productOf = (type: ScopeType, id: string | null): string | null =>
    type === 'product'
      ? id
      : type === 'step'
        ? (options.steps.find((s) => s.id === id)?.productId ?? null)
        : type === 'passport'
          ? (options.passports.find((p) => p.id === id)?.productId ?? null)
          : null

  const grants: ExplainGrant[] = member.assignments.map((a) => ({
    id: a.id,
    role: a.role,
    scopeType: a.scopeType,
    scopeId: a.scopeId,
    productId: productOf(a.scopeType, a.scopeId),
    validUntil: a.validUntil,
    grantedBy: a.grantedByName,
    createdAt: a.createdAt,
  }))
  const platformRole = await getMemberPlatformRole(ctx.tenantId, userId)
  const side = SIDE_FOR_KIND[member.kind]
  const result = explainAccess({ platformRole, grants, side }, permission, {
    type: scopeType,
    id: scopeId,
    productId: resolved.productId,
  })

  const label = await makeScopeLabeler(options, locale)
  const roleLabel = (k: RoleKey) => pick(locale, ROLE_BY_KEY[k].label, ROLE_BY_KEY[k].labelZh)
  const obj = label(scopeType, scopeId)
  const external = member.kind !== 'internal'

  const view: ExplainView = {
    allowed: result.allowed,
    via: result.via,
    subject: { userId: member.userId, name: member.name, kind: member.kind, self: member.userId === ctx.userId },
    permission,
    permissionLabel: tt(`permissions.${permission}`),
    object: { type: scopeType, id: scopeId, label: obj.label, detail: obj.detail },
    traces: result.traces.map((tr) => {
      const s = label(tr.grant.scopeType, tr.grant.scopeId)
      return {
        id: tr.grant.id ?? null,
        role: tr.grant.role,
        roleLabel: roleLabel(tr.grant.role),
        scopeType: tr.grant.scopeType,
        scopeLabel: s.label,
        scopeDetail: s.detail,
        grantedBy: tr.grant.grantedBy ?? null,
        grantedAt: tr.grant.createdAt ? format.dateTime(tr.grant.createdAt, { dateStyle: 'medium' }) : null,
        validUntil: tr.grant.validUntil ? format.dateTime(tr.grant.validUntil, { dateStyle: 'medium' }) : null,
        expired: tr.expired,
        hasPermission: tr.hasPermission,
        covers: tr.covers,
        coverage: tr.coverage,
        decisive: tr.decisive,
      }
    }),
    suggestions: result.suggestions.map((s) => {
      const sl = label(s.scope.type, s.scope.id)
      const def = ROLE_BY_KEY[s.role]
      const allowedToGrant =
        member.userId !== ctx.userId &&
        member.status === 'active' &&
        (!(external || s.scope.type === 'party') || isGovernor(ctx)) &&
        canGrant(ctx, options, s.role, s.scope)
      return {
        role: s.role,
        roleLabel: roleLabel(s.role),
        roleDescription: pick(locale, def.description, def.descriptionZh),
        scopeType: s.scope.type,
        scopeId: s.scope.id,
        scopeLabel: s.scope.type === 'org' ? tt('scope.org') : sl.label,
        canGrant: allowedToGrant,
      }
    }),
  }
  return ok(view)
}

// ─── Requests ────────────────────────────────────────────────────────────────

const requestSchema = z.object({
  role: z.enum(ROLE_KEYS),
  scopeType: z.enum(SCOPE_TYPES),
  scopeId: optionalId,
  reason: z.string().trim().min(1).max(500),
})

/** An internal member asks for a producer role at a scope. */
export async function requestAccessAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireTenant()
  const t = await getTranslations('access')
  if (!(await rateLimit(LIMITS.accessRequest, ctx.userId)).ok) return fail(await tooManyRequestsMessage())

  const parsed = requestSchema.safeParse({
    role: formData.get('role') ?? '',
    scopeType: formData.get('scopeType') ?? 'org',
    scopeId: formData.get('scopeId') ?? undefined,
    reason: formData.get('reason') ?? '',
  })
  if (!parsed.success) {
    const reasonMissing = parsed.error.issues.some((i) => i.path[0] === 'reason')
    return fail(t('errors.invalid'), reasonMissing ? { reason: t('errors.reasonRequired') } : undefined)
  }
  const input = parsed.data
  const def = ROLE_BY_KEY[input.role]
  if (def.side !== 'producer') return fail(t('errors.roleSide'))
  if (!def.scopes.includes(input.scopeType)) return fail(t('errors.scopeNotAllowed'))
  const scope: Scope = { type: input.scopeType, id: input.scopeType === 'org' ? null : input.scopeId }

  const [options, me] = await Promise.all([getScopeOptions(ctx.tenantId), getMember(ctx.tenantId, ctx.userId)])
  if (!resolveScope(options, scope).valid) return fail(t('errors.scopeNotFound'))
  const now = Date.now()
  if (
    me?.assignments.some(
      (a) =>
        a.role === input.role &&
        a.scopeType === scope.type &&
        (a.scopeId ?? null) === scope.id &&
        (!a.validUntil || a.validUntil.getTime() > now),
    )
  ) {
    return fail(t('errors.alreadyHeld'))
  }

  const res = await createAccessRequest({
    tenantId: ctx.tenantId,
    requesterUserId: ctx.userId,
    role: input.role,
    scope,
    reason: input.reason,
  })
  if (res.duplicate) return fail(t('errors.duplicateRequest'))

  await appendAudit({
    tenantId: ctx.tenantId,
    actorUserId: ctx.userId,
    action: 'access.request.create',
    entityType: 'access_request',
    entityId: res.id,
    data: { role: input.role, scopeType: scope.type, scopeId: scope.id, reason: input.reason },
  })
  revalidateAccess()
  return ok(undefined, t('requests.submitted'))
}

const decideSchema = z.object({
  requestId: z.uuid(),
  decision: z.enum(['approve', 'reject']),
  note: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((v) => (v ? v : null)),
  validUntil: dateInput,
})

export async function decideAccessRequestAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireTenant()
  const t = await getTranslations('access')

  const parsed = decideSchema.safeParse({
    requestId: formData.get('requestId') ?? '',
    decision: formData.get('decision') ?? '',
    note: formData.get('note') ?? undefined,
    validUntil: formData.get('validUntil') ?? undefined,
  })
  if (!parsed.success) return fail(t('errors.invalid'))
  const input = parsed.data

  const req = await getAccessRequest(ctx.tenantId, input.requestId)
  if (!req || req.status !== 'pending') return fail(t('errors.requestNotPending'))
  if (req.requesterUserId === ctx.userId) return fail(t('errors.selfApproval'))

  const options = await getScopeOptions(ctx.tenantId)
  if (!canDecideRequest(ctx, options, req)) return fail(t('errors.cannotDecide'))

  if (input.decision === 'reject') {
    const settled = await settleAccessRequest({
      tenantId: ctx.tenantId,
      id: req.id,
      status: 'rejected',
      decidedBy: ctx.userId,
      note: input.note,
    })
    if (!settled) return fail(t('errors.requestNotPending'))
    await appendAudit({
      tenantId: ctx.tenantId,
      actorUserId: ctx.userId,
      action: 'access.request.reject',
      entityType: 'access_request',
      entityId: req.id,
      data: {
        role: req.role,
        scopeType: req.scopeType,
        scopeId: req.scopeId,
        requester: req.requesterUserId,
        note: input.note,
      },
    })
    revalidateAccess(req.requesterUserId)
    return ok(undefined, t('requests.rejected'))
  }

  // Approve → grant (re-validating the requester's membership and the role side).
  const member = await getMember(ctx.tenantId, req.requesterUserId)
  if (!member || member.status !== 'active') return fail(t('errors.memberNotFound'))
  const def = ROLE_BY_KEY[req.role]
  if (def.side !== SIDE_FOR_KIND[member.kind]) return fail(t('errors.roleSide'))
  const scope: Scope = { type: req.scopeType, id: req.scopeId }
  if (!def.scopes.includes(scope.type) || !resolveScope(options, scope).valid) return fail(t('errors.scopeNotFound'))
  const validUntil = endOfDay(input.validUntil)
  if (validUntil === 'past') return fail(t('errors.validUntilPast'))

  const settled = await settleAccessRequest({
    tenantId: ctx.tenantId,
    id: req.id,
    status: 'approved',
    decidedBy: ctx.userId,
    note: input.note,
  })
  if (!settled) return fail(t('errors.requestNotPending'))
  const grant = await insertAssignment({
    tenantId: ctx.tenantId,
    userId: member.userId,
    role: req.role,
    scope,
    grantedBy: ctx.userId,
    validUntil,
  })
  await appendAudit({
    tenantId: ctx.tenantId,
    actorUserId: ctx.userId,
    action: 'access.request.approve',
    entityType: 'access_request',
    entityId: req.id,
    data: {
      role: req.role,
      scopeType: scope.type,
      scopeId: scope.id,
      requester: req.requesterUserId,
      note: input.note,
      roleAssignmentId: grant.id,
      alreadyHeld: grant.duplicate,
    },
  })
  if (!grant.duplicate) {
    await appendAudit({
      tenantId: ctx.tenantId,
      actorUserId: ctx.userId,
      action: 'team.role.grant',
      entityType: 'role_assignment',
      entityId: grant.id,
      data: {
        role: req.role,
        scopeType: scope.type,
        scopeId: scope.id,
        grantee: member.userId,
        granteeEmail: member.email,
        validUntil: validUntil?.toISOString() ?? null,
        via: 'access_request',
        accessRequestId: req.id,
      },
    })
  }
  revalidateAccess(member.userId)
  return ok(undefined, t('requests.approved'))
}

const requestIdSchema = z.object({ requestId: z.uuid() })

/** The requester withdraws their own pending request. */
export async function cancelAccessRequestAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireTenant()
  const t = await getTranslations('access')
  const parsed = requestIdSchema.safeParse({ requestId: formData.get('requestId') ?? '' })
  if (!parsed.success) return fail(t('errors.invalid'))

  const req = await getAccessRequest(ctx.tenantId, parsed.data.requestId)
  if (!req || req.requesterUserId !== ctx.userId || req.status !== 'pending') return fail(t('errors.requestNotPending'))
  const settled = await settleAccessRequest({
    tenantId: ctx.tenantId,
    id: req.id,
    status: 'cancelled',
    decidedBy: ctx.userId,
    note: null,
  })
  if (!settled) return fail(t('errors.requestNotPending'))
  await appendAudit({
    tenantId: ctx.tenantId,
    actorUserId: ctx.userId,
    action: 'access.request.cancel',
    entityType: 'access_request',
    entityId: req.id,
    data: { role: req.role, scopeType: req.scopeType, scopeId: req.scopeId },
  })
  revalidateAccess()
  return ok(undefined, t('requests.cancelled'))
}

// ─── Reviews ─────────────────────────────────────────────────────────────────

const startSchema = z.object({
  name: z.string().trim().min(1).max(120),
  dueAt: dateInput,
})

export async function startAccessReviewAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireTenant()
  const t = await getTranslations('access')
  if (!isGovernor(ctx)) return fail(t('errors.forbidden'))

  const parsed = startSchema.safeParse({ name: formData.get('name') ?? '', dueAt: formData.get('dueAt') ?? undefined })
  if (!parsed.success) return fail(t('errors.invalid'), { name: t('errors.nameRequired') })
  const dueAt = endOfDay(parsed.data.dueAt)
  if (dueAt === 'past') return fail(t('errors.validUntilPast'))

  const review = await startAccessReview({
    tenantId: ctx.tenantId,
    createdBy: ctx.userId,
    name: parsed.data.name,
    dueAt,
  })
  await appendAudit({
    tenantId: ctx.tenantId,
    actorUserId: ctx.userId,
    action: 'access.review.start',
    entityType: 'access_review',
    entityId: review.id,
    data: { name: parsed.data.name, items: review.items, dueAt: dueAt?.toISOString() ?? null },
  })
  revalidateAccess()
  redirect(`/console/access?tab=reviews&review=${review.id}`)
}

const reviewDecisionSchema = z.object({
  reviewId: z.uuid(),
  itemIds: z.array(z.uuid()).min(1).max(1000),
  decision: z.enum(['keep', 'revoke', 'pending']),
})

export async function decideReviewItemsAction(input: {
  reviewId: string
  itemIds: string[]
  decision: 'keep' | 'revoke' | 'pending'
}): Promise<ActionResult<{ updated: string[] }>> {
  const ctx = await requireTenant()
  const t = await getTranslations('access')
  if (!isGovernor(ctx)) return fail(t('errors.forbidden'))

  const parsed = reviewDecisionSchema.safeParse(input)
  if (!parsed.success) return fail(t('errors.invalid'))
  const review = await getOpenReview(ctx.tenantId, parsed.data.reviewId)
  if (!review) return fail(t('errors.reviewClosed'))

  const updated = await decideReviewItems({
    tenantId: ctx.tenantId,
    reviewId: review.id,
    itemIds: parsed.data.itemIds,
    decision: parsed.data.decision,
    decidedBy: ctx.userId,
  })
  await appendAudit({
    tenantId: ctx.tenantId,
    actorUserId: ctx.userId,
    action: 'access.review.decide',
    entityType: 'access_review',
    entityId: review.id,
    data: { decision: parsed.data.decision, itemIds: updated },
  })
  revalidatePath('/console/access')
  return ok({ updated })
}

const reviewIdSchema = z.object({ reviewId: z.uuid() })

export async function closeAccessReviewAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireTenant()
  const t = await getTranslations('access')
  if (!isGovernor(ctx)) return fail(t('errors.forbidden'))

  const parsed = reviewIdSchema.safeParse({ reviewId: formData.get('reviewId') ?? '' })
  if (!parsed.success) return fail(t('errors.invalid'))

  const res = await closeAccessReview({
    tenantId: ctx.tenantId,
    reviewId: parsed.data.reviewId,
    // Same rule as revoking directly: only owners (org.manage) may remove an owner.
    protectOwners: !can(ctx, 'org.manage', { type: 'org' }),
  })
  if (!res) return fail(t('errors.reviewClosed'))

  await appendAudit({
    tenantId: ctx.tenantId,
    actorUserId: ctx.userId,
    action: 'access.review.close',
    entityType: 'access_review',
    entityId: parsed.data.reviewId,
    data: { revoked: res.revoked.length, skippedLastOwner: res.skippedLastOwner },
  })
  for (const r of res.revoked) {
    await appendAudit({
      tenantId: ctx.tenantId,
      actorUserId: ctx.userId,
      action: 'team.role.revoke',
      entityType: 'role_assignment',
      entityId: r.assignmentId,
      data: {
        role: r.role,
        scopeType: r.scopeType,
        scopeId: r.scopeId,
        grantee: r.userId,
        via: 'access_review',
        accessReviewId: parsed.data.reviewId,
        method: 'expire',
      },
    })
  }
  revalidateAccess()
  return ok(
    undefined,
    res.skippedLastOwner
      ? t('reviews.closedKeptOwner', { n: res.revoked.length })
      : t('reviews.closed', { n: res.revoked.length }),
  )
}

// ─── Risk fixes ──────────────────────────────────────────────────────────────

const fixSchema = z.object({ signal: z.enum(['externalOrgWide', 'externalNoExpiry', 'dormantPublisher']) })

/** One-click remediation for a risk signal. The affected grants are recomputed server-side. */
export async function fixRiskAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireTenant()
  const t = await getTranslations('access')
  if (!isGovernor(ctx)) return fail(t('errors.forbidden'))

  const parsed = fixSchema.safeParse({ signal: formData.get('signal') ?? '' })
  if (!parsed.success) return fail(t('errors.invalid'))
  const signal = parsed.data.signal

  if (signal === 'dormantPublisher') {
    const format = await getFormatter()
    const name = t('reviews.defaultName', { date: format.dateTime(new Date(), { year: 'numeric', month: 'long' }) })
    const review = await startAccessReview({
      tenantId: ctx.tenantId,
      createdBy: ctx.userId,
      name,
      dueAt: new Date(Date.now() + 14 * DAY_MS),
    })
    await appendAudit({
      tenantId: ctx.tenantId,
      actorUserId: ctx.userId,
      action: 'access.review.start',
      entityType: 'access_review',
      entityId: review.id,
      data: { name, items: review.items, reason: 'risk.dormantPublisher' },
    })
    revalidateAccess()
    redirect(`/console/access?tab=reviews&review=${review.id}`)
  }

  const members = await listMembers(ctx.tenantId)
  const found = computeRiskSignals(members, new Date()).find((s) => s.key === signal)
  const ids = found?.assignmentIds ?? []
  if (!ids.length) return ok(undefined, t('risks.nothingToFix'))

  const byId = new Map(members.flatMap((m) => m.assignments.map((a) => [a.id, { ...a, userId: m.userId }] as const)))
  const validUntil = signal === 'externalOrgWide' ? new Date() : new Date(Date.now() + 90 * DAY_MS)
  const updated = await setAssignmentExpiry(ctx.tenantId, ids, validUntil)

  for (const id of updated) {
    const a = byId.get(id)
    await appendAudit({
      tenantId: ctx.tenantId,
      actorUserId: ctx.userId,
      action: signal === 'externalOrgWide' ? 'team.role.revoke' : 'team.role.extend',
      entityType: 'role_assignment',
      entityId: id,
      data: {
        role: a?.role ?? null,
        scopeType: a?.scopeType ?? null,
        scopeId: a?.scopeId ?? null,
        grantee: a?.userId ?? null,
        validUntil: validUntil.toISOString(),
        via: `risk.${signal}`,
        method: 'expire',
      },
    })
  }
  revalidateAccess()
  return ok(
    undefined,
    signal === 'externalOrgWide'
      ? t('risks.fixedRevoked', { n: updated.length })
      : t('risks.fixedLimited', { n: updated.length }),
  )
}
