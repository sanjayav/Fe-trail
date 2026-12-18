'use server'

import { revalidatePath } from 'next/cache'
import { getTranslations } from 'next-intl/server'
import { fail, type ActionResult } from '@/lib/action'
import { requirePortal } from '@/server/auth/session'
import { portalDelegateOptions } from '@/server/services/tasks'
import { handleDelegate, handleSubmit } from '@/app/console/tasks/_lib/handlers'

function revalidateFlow() {
  revalidatePath('/portal', 'layout')
  revalidatePath('/console/tasks', 'layout')
  revalidatePath('/console/registry')
}

export async function submitPortalTaskAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requirePortal()
  const res = await handleSubmit(ctx, formData)
  if (res.ok) revalidateFlow()
  return res.ok ? { ok: true, message: res.message } : res
}

export async function delegatePortalTaskAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requirePortal()
  if (!ctx.membership.partyId) {
    const t = await getTranslations('tasks')
    return fail(t('errors.forbidden'))
  }
  const opts = await portalDelegateOptions(ctx.tenantId, ctx.membership.partyId)
  const res = await handleDelegate(ctx, formData, opts)
  if (res.ok) revalidateFlow()
  return res.ok ? { ok: true, message: res.message } : res
}
