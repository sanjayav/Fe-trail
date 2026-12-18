'use server'

import { revalidatePath } from 'next/cache'
import { getTranslations } from 'next-intl/server'
import { z } from 'zod'
import { fail, ok, type ActionResult } from '@/lib/action'
import { requirePlatform } from '@/server/auth/session'
import { provisionWorkspace } from '@/server/services/admin'

const schema = z.object({
  leadId: z.uuid(),
  kind: z.enum(['pilot', 'sandbox']),
  loadSample: z.boolean(),
})

export interface ProvisionWorkspaceData {
  inviteUrl: string
  tenantId: string
  slug: string
  sampleLoaded: boolean
  sampleFailed: boolean
}

/** Platform staff: provision a pilot or sandbox workspace for a lead, optionally with sample data. */
export async function provisionWorkspaceAction(input: {
  leadId: string
  kind: string
  loadSample: boolean
}): Promise<ActionResult<ProvisionWorkspaceData>> {
  const user = await requirePlatform()
  const tErr = await getTranslations('admin.errors')
  const parsed = schema.safeParse(input)
  if (!parsed.success) return fail(tErr('invalid'))
  const { leadId, kind, loadSample } = parsed.data
  try {
    const res = await provisionWorkspace(user, leadId, { kind, loadSample })
    revalidatePath('/admin')
    revalidatePath('/admin/leads')
    revalidatePath(`/admin/leads/${leadId}`)
    revalidatePath('/admin/tenants')
    const t = await getTranslations('workspace.provision')
    return ok(
      {
        inviteUrl: res.inviteUrl,
        tenantId: res.tenantId,
        slug: res.slug,
        sampleLoaded: res.sample !== null,
        sampleFailed: res.sampleError,
      },
      res.sampleError ? t('doneSampleFailed') : res.sample ? t('doneWithSample') : t('done'),
    )
  } catch (err) {
    const msg = err instanceof Error ? err.message : ''
    if (msg === 'forbidden') return fail(tErr('forbidden'))
    if (msg === 'not_found') return fail(tErr('notFound'))
    if (msg === 'already_provisioned') return fail(tErr('alreadyProvisioned'))
    console.error('[admin/leads/provision]', err)
    return fail(tErr('generic'))
  }
}
