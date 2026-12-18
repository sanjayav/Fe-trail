'use server'

import { revalidatePath } from 'next/cache'
import { getTranslations } from 'next-intl/server'
import { z } from 'zod'
import { fail, ok, type ActionResult } from '@/lib/action'
import { requirePlatform } from '@/server/auth/session'
import type { LeadStatus } from '@/server/db/schema'
import {
  LEAD_STATUSES,
  addLeadNote,
  provisionTrialTenant,
  reissueOwnerInvite,
  setLeadOwner,
  updateLeadStatus,
} from '@/server/services/admin'

const uuid = z.uuid()

/** Map service errors to translated messages. */
async function toFailure(err: unknown): Promise<ActionResult<never>> {
  const t = await getTranslations('admin.errors')
  const msg = err instanceof Error ? err.message : ''
  if (msg === 'forbidden') return fail(t('forbidden'))
  if (msg === 'not_found') return fail(t('notFound'))
  if (msg === 'already_provisioned') return fail(t('alreadyProvisioned'))
  console.error('[admin/leads]', err)
  return fail(t('generic'))
}

function revalidateLead(id: string) {
  revalidatePath('/admin')
  revalidatePath('/admin/leads')
  revalidatePath(`/admin/leads/${id}`)
}

export async function updateLeadStatusAction(id: string, status: string): Promise<ActionResult> {
  const user = await requirePlatform()
  const parsed = z
    .object({ id: uuid, status: z.enum(LEAD_STATUSES as [LeadStatus, ...LeadStatus[]]) })
    .safeParse({ id, status })
  if (!parsed.success) return fail((await getTranslations('admin.errors'))('invalid'))
  try {
    await updateLeadStatus(user, parsed.data.id, parsed.data.status)
  } catch (err) {
    return toFailure(err)
  }
  revalidateLead(parsed.data.id)
  return ok(undefined, (await getTranslations('admin.leads'))('statusUpdated'))
}

export async function addLeadNoteAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requirePlatform()
  const parsed = z
    .object({ id: uuid, note: z.string().trim().min(1).max(4000) })
    .safeParse({ id: fd.get('id'), note: fd.get('note') })
  if (!parsed.success) return fail((await getTranslations('admin.errors'))('invalid'))
  try {
    await addLeadNote(user, parsed.data.id, parsed.data.note)
  } catch (err) {
    return toFailure(err)
  }
  revalidateLead(parsed.data.id)
  return ok(undefined, (await getTranslations('admin.lead.notes'))('added'))
}

export async function setLeadOwnerAction(id: string, ownerEmail: string): Promise<ActionResult> {
  const user = await requirePlatform()
  const parsed = z.object({ id: uuid, owner: z.union([z.literal(''), z.email()]) }).safeParse({ id, owner: ownerEmail })
  if (!parsed.success) return fail((await getTranslations('admin.errors'))('invalid'))
  try {
    await setLeadOwner(user, parsed.data.id, parsed.data.owner || null)
  } catch (err) {
    return toFailure(err)
  }
  revalidateLead(parsed.data.id)
  return ok(undefined, (await getTranslations('admin.lead.owner'))('updated'))
}

export async function provisionTrialAction(
  leadId: string,
): Promise<ActionResult<{ inviteUrl: string; tenantId: string }>> {
  const user = await requirePlatform()
  const parsed = uuid.safeParse(leadId)
  if (!parsed.success) return fail((await getTranslations('admin.errors'))('invalid'))
  try {
    const res = await provisionTrialTenant(user, parsed.data)
    revalidateLead(parsed.data)
    revalidatePath('/admin/tenants')
    return ok(
      { inviteUrl: res.inviteUrl, tenantId: res.tenantId },
      (await getTranslations('admin.lead.provision'))('done'),
    )
  } catch (err) {
    return toFailure(err)
  }
}

export async function reissueInviteAction(leadId: string): Promise<ActionResult<{ inviteUrl: string }>> {
  const user = await requirePlatform()
  const parsed = uuid.safeParse(leadId)
  if (!parsed.success) return fail((await getTranslations('admin.errors'))('invalid'))
  try {
    const res = await reissueOwnerInvite(user, parsed.data)
    revalidateLead(parsed.data)
    return ok({ inviteUrl: res.inviteUrl }, (await getTranslations('admin.lead.provision'))('reissued'))
  } catch (err) {
    return toFailure(err)
  }
}
