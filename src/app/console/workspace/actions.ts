'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { z } from 'zod'
import { fail, ok, type ActionResult } from '@/lib/action'
import { ForbiddenError } from '@/server/auth/rbac'
import { clearSessionCookie, requireTenant } from '@/server/auth/session'
import { SampleDataError } from '@/server/demo/sample-data'
import {
  WorkspaceError,
  clearSampleForWorkspace,
  deleteSandbox,
  loadSampleForWorkspace,
  resetSandbox,
} from '@/server/services/sandbox'

async function toFailure(err: unknown): Promise<ActionResult<never>> {
  const t = await getTranslations('workspace.errors')
  if (err instanceof ForbiddenError) return fail(t('forbidden'))
  if (err instanceof WorkspaceError || err instanceof SampleDataError) {
    const key = err.code === 'tenant_not_found' ? 'generic' : err.code
    return fail(t.has(key) ? t(key) : t('generic'))
  }
  console.error('[workspace]', err)
  return fail(t('generic'))
}

function revalidateAll() {
  revalidatePath('/console', 'layout')
  revalidatePath('/portal', 'layout')
}

export async function loadSampleAction(): Promise<ActionResult> {
  const ctx = await requireTenant()
  try {
    await loadSampleForWorkspace(ctx)
  } catch (err) {
    return toFailure(err)
  }
  revalidateAll()
  return ok(undefined, (await getTranslations('workspace.sample'))('loaded'))
}

/** First-run page: load, then land on the (now populated) home dashboard. */
export async function loadSampleAndGoAction(): Promise<ActionResult> {
  const ctx = await requireTenant()
  try {
    await loadSampleForWorkspace(ctx)
  } catch (err) {
    return toFailure(err)
  }
  revalidateAll()
  redirect('/console')
}

export async function clearSampleAction(): Promise<ActionResult> {
  const ctx = await requireTenant()
  try {
    await clearSampleForWorkspace(ctx)
  } catch (err) {
    return toFailure(err)
  }
  revalidateAll()
  return ok(undefined, (await getTranslations('workspace.sample'))('cleared'))
}

const confirmSchema = z.object({ confirm: z.string().trim().min(1).max(100) })

export async function resetWorkspaceAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const ctx = await requireTenant()
  const parsed = confirmSchema.safeParse({ confirm: fd.get('confirm') })
  if (!parsed.success) return fail((await getTranslations('workspace.errors'))('confirm_mismatch'))
  try {
    await resetSandbox(ctx, parsed.data.confirm)
  } catch (err) {
    return toFailure(err)
  }
  revalidateAll()
  return ok(undefined, (await getTranslations('workspace.danger'))('resetDone'))
}

export async function deleteWorkspaceAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  // Deleting stays possible once the sandbox has expired (the service checks the rest).
  const ctx = await requireTenant({ allowExpired: true })
  const parsed = confirmSchema.safeParse({ confirm: fd.get('confirm') })
  if (!parsed.success) return fail((await getTranslations('workspace.errors'))('confirm_mismatch'))
  let userDeleted = false
  try {
    ;({ userDeleted } = await deleteSandbox(ctx, parsed.data.confirm))
  } catch (err) {
    return toFailure(err)
  }
  if (userDeleted) {
    await clearSessionCookie()
    redirect('/signup?deleted=1')
  }
  redirect('/console')
}
