'use server'

import { revalidatePath } from 'next/cache'
import { getTranslations } from 'next-intl/server'
import { z } from 'zod'
import { fail, ok, type ActionResult } from '@/lib/action'
import { ROLE_BY_KEY } from '@/domain/roles'
import type { RoleKey } from '@/server/db/schema'
import { requirePortal } from '@/server/auth/session'
import { rateLimit } from '@/lib/rate-limit'
import { LIMITS } from '@/lib/security/limits'
import { tooManyRequestsMessage } from '@/lib/security/responses'
import { appendAudit } from '@/server/services/audit'
import { createAccessRequest, getAccessRequest, settleAccessRequest } from '@/server/services/access'
import { SIDE_FOR_KIND, getMember, getScopeOptions, resolveScope } from '@/server/services/team'

const ROLE_KEYS = Object.keys(ROLE_BY_KEY) as [RoleKey, ...RoleKey[]]

function revalidate() {
  revalidatePath('/portal/access')
  revalidatePath('/console/access')
  revalidatePath('/console/team')
}

const requestSchema = z.object({
  role: z.enum(ROLE_KEYS),
  reason: z.string().trim().min(1).max(500),
})

/**
 * An external user (supplier, lab, verifier, customer) asks for a role of their own
 * side, always scoped to their own company. They never pick other scopes, so they
 * learn nothing about the producer's products, steps or other parties.
 */
export async function requestPortalAccessAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requirePortal()
  const t = await getTranslations('access')
  if (!(await rateLimit(LIMITS.accessRequest, ctx.userId)).ok) return fail(await tooManyRequestsMessage())

  const parsed = requestSchema.safeParse({ role: formData.get('role') ?? '', reason: formData.get('reason') ?? '' })
  if (!parsed.success) {
    const reasonMissing = parsed.error.issues.some((i) => i.path[0] === 'reason')
    return fail(t('errors.invalid'), reasonMissing ? { reason: t('errors.reasonRequired') } : undefined)
  }
  const partyId = ctx.membership.partyId
  if (!partyId) return fail(t('errors.noParty'))
  const def = ROLE_BY_KEY[parsed.data.role]
  if (def.side !== SIDE_FOR_KIND[ctx.membership.kind]) return fail(t('errors.roleSide'))
  if (!def.scopes.includes('party')) return fail(t('errors.scopeNotAllowed'))

  const scope = { type: 'party' as const, id: partyId }
  const [options, me] = await Promise.all([getScopeOptions(ctx.tenantId), getMember(ctx.tenantId, ctx.userId)])
  if (!resolveScope(options, scope).valid) return fail(t('errors.noParty'))
  const now = Date.now()
  if (
    me?.assignments.some(
      (a) =>
        a.role === parsed.data.role &&
        a.scopeType === 'party' &&
        a.scopeId === partyId &&
        (!a.validUntil || a.validUntil.getTime() > now),
    )
  ) {
    return fail(t('errors.alreadyHeld'))
  }

  const res = await createAccessRequest({
    tenantId: ctx.tenantId,
    requesterUserId: ctx.userId,
    role: parsed.data.role,
    scope,
    reason: parsed.data.reason,
  })
  if (res.duplicate) return fail(t('errors.duplicateRequest'))

  await appendAudit({
    tenantId: ctx.tenantId,
    actorUserId: ctx.userId,
    action: 'access.request.create',
    entityType: 'access_request',
    entityId: res.id,
    data: { role: parsed.data.role, scopeType: 'party', scopeId: partyId, reason: parsed.data.reason, via: 'portal' },
  })
  revalidate()
  return ok(undefined, t('requests.submitted'))
}

const requestIdSchema = z.object({ requestId: z.uuid() })

export async function cancelPortalAccessRequestAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requirePortal()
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
    data: { role: req.role, scopeType: req.scopeType, scopeId: req.scopeId, via: 'portal' },
  })
  revalidate()
  return ok(undefined, t('requests.cancelled'))
}
