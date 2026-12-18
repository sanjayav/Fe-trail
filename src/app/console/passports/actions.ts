'use server'

import { revalidatePath } from 'next/cache'
import { unstable_rethrow } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { z } from 'zod'
import { fail, ok, type ActionResult } from '@/lib/action'
import { requireTenant } from '@/server/auth/session'
import { can } from '@/server/auth/rbac'
import { toPreviewResult, type PreviewResult } from './_lib/preview'
import { previewPassport } from '@/server/services/passport-issue'
import {
  PassportError,
  approvePassport,
  createPassport,
  publishPassport,
  reinstatePassport,
  returnToDraft,
  revisePassport,
  revokePassport,
  submitForReview,
  suspendPassport,
} from '@/server/services/passports'

const DataSetSchema = z.enum(['1.0', '1.5', '2.0'])

async function errorResult(e: unknown): Promise<ActionResult<never>> {
  // Let Next's redirect()/notFound() (e.g. requireTenant on an expired session) propagate.
  unstable_rethrow(e)
  const t = await getTranslations('passports.errors')
  if (e instanceof PassportError) return fail(t(e.code))
  if (e instanceof Error && e.message === 'forbidden') return fail(t('forbidden'))
  if (e instanceof Error && (e.message === 'passport_state_changed' || e.message === 'passport_revoked')) {
    return fail(t('invalid_state'))
  }
  console.error('[passports]', e)
  return fail(t('generic'))
}

function revalidate(id?: string) {
  revalidatePath('/console/passports')
  revalidatePath('/console')
  revalidatePath('/console/cbam')
  if (id) revalidatePath(`/console/passports/${id}`)
}

// ─── Wizard ──────────────────────────────────────────────────────────────────

const PreviewSchema = z.object({
  productId: z.string().uuid(),
  dataSetVersion: DataSetSchema,
  traceUnitId: z.string().uuid(),
})

export async function previewCompletenessAction(
  input: z.input<typeof PreviewSchema>,
): Promise<ActionResult<PreviewResult>> {
  try {
    const ctx = await requireTenant()
    const parsed = PreviewSchema.safeParse(input)
    if (!parsed.success) return fail((await getTranslations('passports.errors'))('generic'))
    const { productId, dataSetVersion, traceUnitId } = parsed.data
    if (!can(ctx, 'passport.create', { type: 'product', id: productId })) {
      return fail((await getTranslations('passports.errors'))('forbidden'))
    }
    const { attributes, completeness } = await previewPassport({
      tenantId: ctx.tenantId,
      productId,
      dataSetVersion,
      traceUnitId,
      upi: 'preview',
    })
    return ok(toPreviewResult(dataSetVersion, attributes, completeness))
  } catch (e) {
    return errorResult(e)
  }
}

const CreateSchema = PreviewSchema

export async function createPassportAction(
  input: z.input<typeof CreateSchema>,
): Promise<ActionResult<{ id: string; upi: string }>> {
  try {
    const ctx = await requireTenant()
    const parsed = CreateSchema.safeParse(input)
    if (!parsed.success) return fail((await getTranslations('passports.errors'))('generic'))
    const { productId, dataSetVersion, traceUnitId } = parsed.data
    if (!can(ctx, 'passport.create', { type: 'product', id: productId })) {
      return fail((await getTranslations('passports.errors'))('forbidden'))
    }
    const row = await createPassport({
      tenantId: ctx.tenantId,
      productId,
      dataSetVersion,
      traceUnitId,
      actorUserId: ctx.userId,
    })
    revalidate(row.id)
    return ok({ id: row.id, upi: row.upi }, (await getTranslations('passports.feedback'))('created'))
  } catch (e) {
    return errorResult(e)
  }
}

// ─── Lifecycle ───────────────────────────────────────────────────────────────

const TransitionSchema = z.object({
  passportId: z.string().uuid(),
  action: z.enum(['submit', 'return', 'approve', 'publish', 'revise', 'suspend', 'reinstate', 'revoke']),
  reason: z.string().trim().max(500).optional(),
})

export type TransitionAction = z.infer<typeof TransitionSchema>['action']

export async function transitionPassportAction(
  input: z.input<typeof TransitionSchema>,
): Promise<ActionResult<{ version?: number }>> {
  try {
    const ctx = await requireTenant()
    const parsed = TransitionSchema.safeParse(input)
    const tErr = await getTranslations('passports.errors')
    if (!parsed.success) return fail(tErr('generic'))
    const { passportId, action, reason = '' } = parsed.data
    const tf = await getTranslations('passports.feedback')
    let version: number | undefined
    switch (action) {
      case 'submit':
        await submitForReview(ctx, passportId)
        break
      case 'return':
        await returnToDraft(ctx, passportId, reason || null)
        break
      case 'approve':
        await approvePassport(ctx, passportId, reason || null)
        break
      case 'publish':
        version = (await publishPassport(ctx, passportId)).version
        break
      case 'revise':
        if (!reason) return fail(tErr('reason_required'), { reason: tErr('reason_required') })
        version = (await revisePassport(ctx, passportId, reason)).version
        break
      case 'suspend':
        if (!reason) return fail(tErr('reason_required'), { reason: tErr('reason_required') })
        await suspendPassport(ctx, passportId, reason)
        break
      case 'reinstate':
        await reinstatePassport(ctx, passportId)
        break
      case 'revoke':
        if (!reason) return fail(tErr('reason_required'), { reason: tErr('reason_required') })
        await revokePassport(ctx, passportId, reason)
        break
    }
    revalidate(passportId)
    revalidatePath('/p', 'layout')
    const message =
      action === 'publish' || action === 'revise' ? tf('published', { version: version ?? 1 }) : tf(action)
    return ok({ version }, message)
  } catch (e) {
    return errorResult(e)
  }
}
