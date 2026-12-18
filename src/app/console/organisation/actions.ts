'use server'

import { revalidatePath } from 'next/cache'
import { getTranslations } from 'next-intl/server'
import { z } from 'zod'
import { fail, ok, type ActionResult } from '@/lib/action'
import { requireTenant } from '@/server/auth/session'
import { assertCan } from '@/server/auth/rbac'
import { appendAudit } from '@/server/services/audit'
import { setTenantBpnl, updateOrgProfile } from '@/server/services/org'
import { isValidUscc } from '@/server/trust/uscc'
import { isValidBpn, mintBpn } from '@/server/trust/bpn'

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))

const profileSchema = z.object({
  name: z.string().trim().min(2).max(160),
  nameZh: optionalText(160),
  uscc: optionalText(18).transform((v) => (v ? v.toUpperCase() : null)),
  city: optionalText(80),
  address: optionalText(240),
  country: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{2}$/)
    .transform((v) => v.toUpperCase()),
  eori: optionalText(17).transform((v) => (v ? v.toUpperCase().replace(/\s+/g, '') : null)),
  website: optionalText(200),
})

function permitted(fn: () => void): boolean {
  try {
    fn()
    return true
  } catch {
    return false
  }
}

export async function saveOrgProfileAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireTenant()
  const t = await getTranslations('org')
  if (!permitted(() => assertCan(ctx, 'org.manage', { type: 'org' }))) return fail(t('errors.forbidden'))

  const parsed = profileSchema.safeParse({
    name: formData.get('name') ?? '',
    nameZh: formData.get('nameZh') ?? '',
    uscc: formData.get('uscc') ?? '',
    city: formData.get('city') ?? '',
    address: formData.get('address') ?? '',
    country: formData.get('country') ?? 'CN',
    eori: formData.get('eori') ?? '',
    website: formData.get('website') ?? '',
  })
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {}
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? 'form')
      fieldErrors[key] ??= t(`errors.field.${key}` as 'errors.field.name')
    }
    return fail(t('errors.invalid'), fieldErrors)
  }
  const input = parsed.data

  // Server-side identifier validation — the client ✓ is a convenience only.
  if (input.uscc && !isValidUscc(input.uscc)) {
    return fail(t('errors.invalid'), { uscc: t('errors.field.uscc') })
  }
  if (input.eori && !/^[A-Z]{2}[A-Z0-9]{1,15}$/.test(input.eori)) {
    return fail(t('errors.invalid'), { eori: t('errors.field.eori') })
  }
  let website = input.website
  if (website) {
    if (!/^https?:\/\//i.test(website)) website = `https://${website}`
    if (!z.url().safeParse(website).success) {
      return fail(t('errors.invalid'), { website: t('errors.field.website') })
    }
  }

  const changed = await updateOrgProfile(ctx.tenantId, { ...input, website })
  if (Object.keys(changed).length === 0) return ok(undefined, t('profile.noChanges'))

  await appendAudit({
    tenantId: ctx.tenantId,
    actorUserId: ctx.userId,
    action: 'org.profile.update',
    entityType: 'tenant',
    entityId: ctx.tenantId,
    data: { changed },
  })
  revalidatePath('/console/organisation')
  revalidatePath('/console', 'layout')
  return ok(undefined, t('profile.saved'))
}

export async function mintBpnlAction(_prev: ActionResult, _formData: FormData): Promise<ActionResult> {
  const ctx = await requireTenant()
  const t = await getTranslations('org')
  if (!permitted(() => assertCan(ctx, 'org.manage', { type: 'org' }))) return fail(t('errors.forbidden'))
  if (ctx.tenant.bpnl) return fail(t('bpn.alreadyIssued'))

  const bpnl = mintBpn('L', ctx.tenant.slug)
  if (!isValidBpn(bpnl)) return fail(t('bpn.mintFailed'))

  const set = await setTenantBpnl(ctx.tenantId, bpnl)
  if (!set) return fail(t('bpn.alreadyIssued'))

  await appendAudit({
    tenantId: ctx.tenantId,
    actorUserId: ctx.userId,
    action: 'org.bpnl.mint',
    entityType: 'tenant',
    entityId: ctx.tenantId,
    data: { bpnl, standard: 'CX-0010' },
  })
  revalidatePath('/console/organisation')
  return ok(undefined, t('bpn.minted', { bpnl }))
}
