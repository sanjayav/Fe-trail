'use server'

import { revalidatePath } from 'next/cache'
import { getTranslations } from 'next-intl/server'
import { z } from 'zod'
import { fail, ok, type ActionResult } from '@/lib/action'
import { requireTenant } from '@/server/auth/session'
import { createUpgradeLead } from '@/server/services/leads'

const schema = z.object({ message: z.string().trim().max(2000).optional() })

/**
 * "Unlock the full platform": any internal member may ask; the lead carries the
 * tenant, so the request needs no extra permission. Audited in the service.
 */
export async function requestFullPlatformAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  // Asking to upgrade must work once the sandbox or trial has expired.
  const ctx = await requireTenant({ allowExpired: true })
  const t = await getTranslations('trial.upgrade.cta')
  const raw = fd.get('message')
  const parsed = schema.safeParse({ message: typeof raw === 'string' ? raw : undefined })
  if (!parsed.success) return fail(t('error'))
  try {
    await createUpgradeLead(
      { tenantId: ctx.tenantId, userId: ctx.userId, name: ctx.name, email: ctx.email, locale: ctx.locale },
      parsed.data.message || null,
    )
  } catch (err) {
    console.error('[upgrade] request failed', err)
    return fail(t('error'))
  }
  revalidatePath('/console/upgrade')
  return ok(undefined, t('done'))
}
