'use server'

import { revalidatePath } from 'next/cache'
import { getLocale, getTranslations } from 'next-intl/server'
import { z } from 'zod'
import { requireTenant } from '@/server/auth/session'
import { can } from '@/server/auth/rbac'
import {
  PARTY_STATUSES,
  TRIAL_MAX_TIER,
  countSupplierParties,
  onboardSupplier,
  reassignOnboardingOwner,
  setSupplierStatus,
} from '@/server/services/suppliers'
import { fail, ok, type ActionResult } from '@/lib/action'
import { onboardFieldErrors, readOnboardForm } from './_lib/onboard-schema'

export type OnboardState = ActionResult<{ url: string; partyId: string }>

export async function onboardSupplierAction(_prev: OnboardState, fd: FormData): Promise<OnboardState> {
  const ctx = await requireTenant()
  const t = await getTranslations('suppliers')
  if (!can(ctx, 'supplier.invite')) return fail(t('errors.forbidden'))

  const trial = ctx.tenant.plan === 'trial'
  const limit = trial ? (ctx.tenant.limits?.suppliers ?? null) : null
  if (limit !== null && (await countSupplierParties(ctx.tenantId)) >= limit) return fail(t('errors.limit', { limit }))

  const parsed = readOnboardForm(fd)
  if (!parsed.success)
    return fail(
      t('errors.invalid'),
      onboardFieldErrors(parsed.error.issues, (k) => t(k)),
    )

  const locale = (await getLocale()) === 'en' ? 'en' : 'zh-CN'
  const input = { ...parsed.data, onboardingOwnerUserId: parsed.data.onboardingOwnerUserId ?? ctx.userId }
  const res = await onboardSupplier({ tenantId: ctx.tenantId, userId: ctx.userId }, input, {
    locale,
    maxTier: trial ? TRIAL_MAX_TIER : null,
  })
  if (!res.ok) {
    const msg =
      res.reason === 'tier_limit'
        ? t('errors.tierLimit', { max: TRIAL_MAX_TIER })
        : res.reason === 'owner_not_member'
          ? t('errors.notMember')
          : t('errors.parent')
    return fail(msg)
  }
  revalidatePath('/console/suppliers')
  revalidatePath('/console/master-data')
  if (parsed.data.parentPartyId) revalidatePath(`/console/suppliers/${parsed.data.parentPartyId}`)
  return ok({ url: res.inviteUrl, partyId: res.partyId }, t('onboard.done', { name: parsed.data.name }))
}

export async function reassignOwnerAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const ctx = await requireTenant()
  const t = await getTranslations('suppliers')
  // Supplier-network administration is org / suppliers-steward level, not per-product.
  if (!can(ctx, 'supplier.delegate', { type: 'masterdata', id: 'suppliers' })) return fail(t('errors.forbidden'))
  const partyId = fd.get('partyId')
  const userId = fd.get('userId')
  const p = z.uuid().safeParse(partyId)
  const u = z.union([z.uuid(), z.literal('')]).safeParse(userId)
  if (!p.success || !u.success) return fail(t('errors.invalid'))
  const done = await reassignOnboardingOwner({ tenantId: ctx.tenantId, userId: ctx.userId }, p.data, u.data || null)
  if (!done) return fail(t('errors.notFound'))
  revalidatePath('/console/suppliers')
  revalidatePath(`/console/suppliers/${p.data}`)
  return ok(undefined, t('owner.reassigned'))
}

export async function setSupplierStatusAction(partyId: string, status: string): Promise<ActionResult> {
  const ctx = await requireTenant()
  const t = await getTranslations('suppliers')
  if (!can(ctx, 'supplier.invite', { type: 'masterdata', id: 'suppliers' })) return fail(t('errors.forbidden'))
  const s = z.enum(PARTY_STATUSES as [string, ...string[]]).safeParse(status)
  if (!s.success || !z.uuid().safeParse(partyId).success) return fail(t('errors.invalid'))
  const done = await setSupplierStatus(
    { tenantId: ctx.tenantId, userId: ctx.userId },
    partyId,
    s.data as (typeof PARTY_STATUSES)[number],
  )
  if (!done) return fail(t('errors.notFound'))
  revalidatePath('/console/suppliers')
  revalidatePath(`/console/suppliers/${partyId}`)
  return ok(undefined, t('status.changed'))
}
