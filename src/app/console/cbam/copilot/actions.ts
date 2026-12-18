'use server'

import { revalidatePath } from 'next/cache'
import { getTranslations } from 'next-intl/server'
import { z } from 'zod'
import { requireTenant } from '@/server/auth/session'
import { rateLimit } from '@/lib/rate-limit'
import { LIMITS } from '@/lib/security/limits'
import { tooManyRequestsMessage } from '@/lib/security/responses'
import { can } from '@/server/auth/rbac'
import { runCopilotCheck } from '@/server/services/copilot'
import { fail, ok, type ActionResult } from '@/lib/action'
import type { CopilotReport } from '@/domain/copilot-script'

const input = z.object({ productId: z.uuid() })

/** Run one scripted CBAM pre-audit for a product. The client "plays" the returned report. */
export async function runCopilotCheckAction(
  productId: string,
): Promise<ActionResult<{ runId: string; report: CopilotReport }>> {
  const ctx = await requireTenant()
  const t = await getTranslations('copilot')
  if (!can(ctx, 'compliance.view')) return fail(t('errors.forbidden'))
  const parsed = input.safeParse({ productId })
  if (!parsed.success) return fail(t('errors.notFound'))
  if (!can(ctx, 'compliance.view', { type: 'product', id: parsed.data.productId })) return fail(t('errors.forbidden'))
  if (!(await rateLimit(LIMITS.copilot, ctx.userId)).ok) return fail(await tooManyRequestsMessage())

  const res = await runCopilotCheck({ tenantId: ctx.tenantId, userId: ctx.userId, productId: parsed.data.productId })
  if (!res.ok) {
    return fail(
      res.error === 'limit_reached'
        ? t('errors.limit')
        : res.error === 'product_locked'
          ? t('errors.productLocked')
          : t('errors.notFound'),
    )
  }
  revalidatePath('/console/cbam/copilot')
  revalidatePath('/console/cbam')
  return ok({ runId: res.runId, report: res.report })
}
