'use server'

import { revalidatePath } from 'next/cache'
import { getLocale, getTranslations } from 'next-intl/server'
import { z } from 'zod'
import { requirePortal } from '@/server/auth/session'
import { can } from '@/server/auth/rbac'
import { inviteToParty } from '@/server/services/suppliers'
import { fail, ok, type ActionResult } from '@/lib/action'

const schema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.email(),
  role: z.enum(['supplier_contributor', 'supplier_admin']),
})

export async function inviteColleagueAction(
  _prev: ActionResult<{ url: string }>,
  fd: FormData,
): Promise<ActionResult<{ url: string }>> {
  const ctx = await requirePortal()
  const t = await getTranslations('suppliers')
  const partyId = ctx.membership.partyId
  if (!partyId) return fail(t('errors.noParty'))
  if (!can(ctx, 'team.manage', { type: 'party', id: partyId })) return fail(t('errors.forbidden'))
  const s = (k: string) => {
    const v = fd.get(k)
    return typeof v === 'string' ? v : ''
  }
  const parsed = schema.safeParse({
    name: s('name'),
    email: s('email').trim(),
    role: s('role') || 'supplier_contributor',
  })
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {}
    for (const i of parsed.error.issues) {
      const k = String(i.path[0] ?? '')
      if (k && !fieldErrors[k]) fieldErrors[k] = k === 'email' ? t('errors.email') : t('errors.required')
    }
    return fail(t('errors.invalid'), fieldErrors)
  }
  const locale = (await getLocale()) === 'en' ? 'en' : 'zh-CN'
  const res = await inviteToParty({ tenantId: ctx.tenantId, userId: ctx.userId }, partyId, parsed.data, locale)
  if (!res) return fail(t('errors.notFound'))
  revalidatePath('/portal/team')
  return ok({ url: res.url }, t('team.invited', { name: parsed.data.name }))
}
