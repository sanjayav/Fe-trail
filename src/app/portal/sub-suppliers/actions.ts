'use server'

import { revalidatePath } from 'next/cache'
import { getLocale, getTranslations } from 'next-intl/server'
import { requirePortal } from '@/server/auth/session'
import { can } from '@/server/auth/rbac'
import { TRIAL_MAX_TIER, countSupplierParties, onboardSupplier } from '@/server/services/suppliers'
import { fail, ok, type ActionResult } from '@/lib/action'
import { onboardFieldErrors, readOnboardForm } from '@/app/console/suppliers/_lib/onboard-schema'

type InviteState = ActionResult<{ url: string; partyId: string }>

/** A supplier admin invites one of their own suppliers: always a child of their party, one tier down. */
export async function inviteSubSupplierAction(_prev: InviteState, fd: FormData): Promise<InviteState> {
  const ctx = await requirePortal()
  const t = await getTranslations('suppliers')
  const partyId = ctx.membership.partyId
  if (!partyId) return fail(t('errors.noParty'))
  if (!can(ctx, 'supplier.invite', { type: 'party', id: partyId })) return fail(t('errors.forbidden'))

  const trial = ctx.tenant.plan === 'trial'
  const limit = trial ? (ctx.tenant.limits?.suppliers ?? null) : null
  if (limit !== null && (await countSupplierParties(ctx.tenantId)) >= limit) return fail(t('errors.limitPortal'))

  const parsed = readOnboardForm(fd)
  if (!parsed.success)
    return fail(
      t('errors.invalid'),
      onboardFieldErrors(parsed.error.issues, (k) => t(k)),
    )
  // Never trust the client for position or ownership in the portal.
  const input = { ...parsed.data, parentPartyId: partyId, onboardingOwnerUserId: ctx.userId }
  if (input.kind === 'customer') input.kind = 'supplier'

  const locale = (await getLocale()) === 'en' ? 'en' : 'zh-CN'
  const res = await onboardSupplier({ tenantId: ctx.tenantId, userId: ctx.userId }, input, {
    locale,
    maxTier: trial ? TRIAL_MAX_TIER : null,
  })
  if (!res.ok)
    return fail(res.reason === 'tier_limit' ? t('errors.tierLimit', { max: TRIAL_MAX_TIER }) : t('errors.parent'))
  revalidatePath('/portal/sub-suppliers')
  revalidatePath('/console/suppliers')
  return ok({ url: res.inviteUrl, partyId: res.partyId }, t('onboard.done', { name: parsed.data.name }))
}
