'use server'

import { revalidatePath } from 'next/cache'
import { getFormatter, getTranslations } from 'next-intl/server'
import { z } from 'zod'
import { fail, ok, type ActionResult } from '@/lib/action'
import { requirePlatform } from '@/server/auth/session'
import { convertToFull, extendTrial } from '@/server/services/admin'

const uuid = z.uuid()

async function toFailure(err: unknown): Promise<ActionResult<never>> {
  const t = await getTranslations('admin.errors')
  const msg = err instanceof Error ? err.message : ''
  if (msg === 'forbidden') return fail(t('forbidden'))
  if (msg === 'not_found') return fail(t('notFound'))
  if (msg === 'not_trial') return fail(t('notTrial'))
  console.error('[admin/tenants]', err)
  return fail(t('generic'))
}

function revalidateTenant(id: string) {
  revalidatePath('/admin')
  revalidatePath('/admin/tenants')
  revalidatePath(`/admin/tenants/${id}`)
  revalidatePath('/admin/leads')
}

/** Owner and partner staff (partner limited to its own tenants by the service). */
export async function extendTrialAction(tenantId: string): Promise<ActionResult> {
  const user = await requirePlatform()
  const parsed = uuid.safeParse(tenantId)
  if (!parsed.success) return fail((await getTranslations('admin.errors'))('invalid'))
  try {
    const res = await extendTrial(user, parsed.data, 30)
    revalidateTenant(parsed.data)
    const [t, format] = await Promise.all([getTranslations('admin.tenant.actions'), getFormatter()])
    return ok(undefined, t('extended', { date: format.dateTime(res.trialEndsAt, { dateStyle: 'medium' }) }))
  } catch (err) {
    return toFailure(err)
  }
}

/** Owner-only — enforced in the service (`assertOwner`), not just hidden in the UI. */
export async function convertToFullAction(tenantId: string): Promise<ActionResult> {
  const user = await requirePlatform()
  const parsed = uuid.safeParse(tenantId)
  if (!parsed.success) return fail((await getTranslations('admin.errors'))('invalid'))
  try {
    await convertToFull(user, parsed.data)
    revalidateTenant(parsed.data)
    return ok(undefined, (await getTranslations('admin.tenant.actions'))('converted'))
  } catch (err) {
    return toFailure(err)
  }
}
