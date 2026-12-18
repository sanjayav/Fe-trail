'use server'

import { revalidatePath } from 'next/cache'
import { getTranslations } from 'next-intl/server'
import { z } from 'zod'
import { fail, ok, type ActionResult } from '@/lib/action'
import { requireTenant, type TenantCtx } from '@/server/auth/session'
import { can } from '@/server/auth/rbac'
import { appendAudit } from '@/server/services/audit'
import { ATTRIBUTE_BY_KEY } from '@/domain/datasets'
import { OPTIONAL_STEPS } from '@/domain/process-templates'
import {
  CADENCES,
  addStep,
  getProduct,
  latestMap,
  mapSteps,
  moveStep,
  publishMap,
  removeStep,
  resetFromTemplate,
  updateStep,
  type Cadence,
} from '@/server/services/process'
import { assigneeOptions } from '@/server/services/tasks'
import { productionOptions } from '@/server/services/production'
import type { AuditAction } from '@/domain/audit-actions'

const uuid = z.string().uuid()

async function guard(productId: unknown): Promise<{ ctx: TenantCtx; productId: string } | { error: string }> {
  const ctx = await requireTenant()
  const t = await getTranslations('process')
  const id = uuid.safeParse(productId)
  if (!id.success) return { error: t('errors.invalid') }
  if (!can(ctx, 'process.edit', { type: 'product', id: id.data })) return { error: t('errors.forbidden') }
  if (!(await getProduct(ctx.tenantId, id.data))) return { error: t('errors.notFound') }
  return { ctx, productId: id.data }
}

function revalidate(productId: string) {
  revalidatePath(`/console/products/${productId}/process`)
  revalidatePath(`/console/products/${productId}`)
}

async function audit(
  ctx: TenantCtx,
  action: AuditAction,
  productId: string,
  mapId: string,
  data: Record<string, unknown>,
) {
  await appendAudit({
    tenantId: ctx.tenantId,
    actorUserId: ctx.userId,
    action,
    entityType: 'process_map',
    entityId: mapId,
    data: { productId, ...data },
  })
}

/** Resolve the step id in the latest map that sits at the same position as `stepId` (ids change on fork). */
async function stepIdAfterFork(tenantId: string, productId: string, oldPosition: number): Promise<string | undefined> {
  const map = await latestMap(tenantId, productId)
  if (!map) return undefined
  const steps = await mapSteps(tenantId, map.id)
  return steps[oldPosition]?.id
}

export async function resetTemplateAction(input: { productId: string }): Promise<ActionResult> {
  const g = await guard(input.productId)
  if ('error' in g) return fail(g.error)
  const t = await getTranslations('process')
  const map = await resetFromTemplate(g.ctx.tenantId, g.productId)
  await audit(g.ctx, 'process.map_reset', g.productId, map.id, { version: map.version, route: map.routeTemplate })
  revalidate(g.productId)
  return ok(undefined, t('toast.reset', { version: map.version }))
}

const addSchema = z.object({
  templateKey: z.string().optional(),
  name: z.string().trim().max(80).optional(),
  nameZh: z.string().trim().max(80).optional(),
  afterStepId: uuid.nullable().optional(),
})

export async function addStepAction(
  input: { productId: string } & z.input<typeof addSchema>,
): Promise<ActionResult<{ stepId: string }>> {
  const g = await guard(input.productId)
  if ('error' in g) return fail(g.error)
  const t = await getTranslations('process')
  const parsed = addSchema.safeParse(input)
  if (!parsed.success) return fail(t('errors.invalid'))
  const d = parsed.data
  if (d.templateKey && !OPTIONAL_STEPS.some((s) => s.key === d.templateKey)) return fail(t('errors.invalid'))
  if (!d.templateKey && !d.name && !d.nameZh) return fail(t('errors.nameRequired'), { name: t('errors.nameRequired') })
  const res = await addStep(g.ctx.tenantId, g.productId, d)
  await audit(g.ctx, 'process.step_added', g.productId, res.map.id, {
    templateKey: d.templateKey ?? null,
    name: res.step?.name,
    version: res.map.version,
  })
  revalidate(g.productId)
  return ok(res.step ? { stepId: res.step.id } : undefined, t('toast.added'))
}

export async function moveStepAction(input: {
  productId: string
  stepId: string
  position: number
  dir: -1 | 1
}): Promise<ActionResult<{ stepId: string }>> {
  const g = await guard(input.productId)
  if ('error' in g) return fail(g.error)
  const t = await getTranslations('process')
  if (!uuid.safeParse(input.stepId).success || (input.dir !== -1 && input.dir !== 1)) return fail(t('errors.invalid'))
  const res = await moveStep(g.ctx.tenantId, g.productId, input.stepId, input.dir)
  await audit(g.ctx, 'process.step_moved', g.productId, res.map.id, {
    stepId: input.stepId,
    dir: input.dir,
    version: res.map.version,
  })
  revalidate(g.productId)
  const stepId = await stepIdAfterFork(g.ctx.tenantId, g.productId, input.position + input.dir)
  return ok(stepId ? { stepId } : undefined)
}

export async function removeStepAction(input: { productId: string; stepId: string }): Promise<ActionResult> {
  const g = await guard(input.productId)
  if ('error' in g) return fail(g.error)
  const t = await getTranslations('process')
  if (!uuid.safeParse(input.stepId).success) return fail(t('errors.invalid'))
  const res = await removeStep(g.ctx.tenantId, g.productId, input.stepId)
  await audit(g.ctx, 'process.step_removed', g.productId, res.map.id, {
    stepId: input.stepId,
    version: res.map.version,
  })
  revalidate(g.productId)
  return ok(undefined, t('toast.removed'))
}

export async function publishMapAction(input: { productId: string }): Promise<ActionResult> {
  const g = await guard(input.productId)
  if ('error' in g) return fail(g.error)
  const t = await getTranslations('process')
  const map = await publishMap(g.ctx.tenantId, g.productId)
  await audit(g.ctx, 'process.map_published', g.productId, map.id, { version: map.version })
  revalidate(g.productId)
  revalidatePath('/console/tasks')
  return ok(undefined, t('toast.published', { version: map.version }))
}

const stepSchema = z.object({
  stepId: uuid,
  position: z.coerce.number().int().min(0),
  name: z.string().trim().min(1).max(80),
  nameZh: z
    .string()
    .trim()
    .max(80)
    .transform((v) => (v === '' ? null : v)),
  siteId: z
    .string()
    .optional()
    .transform((v) => (v ? v : null))
    .pipe(uuid.nullable()),
  cadence: z.enum(CADENCES as [Cadence, ...Cadence[]]),
  ownerMode: z.enum(['none', 'user', 'supplier', 'third_party']),
  ownerId: z
    .string()
    .optional()
    .transform((v) => (v ? v : null)),
})

export async function updateStepAction(
  _prev: ActionResult<{ stepId: string }>,
  formData: FormData,
): Promise<ActionResult<{ stepId: string }>> {
  const g = await guard(formData.get('productId'))
  if ('error' in g) return fail(g.error)
  const t = await getTranslations('process')
  const parsed = stepSchema.safeParse({
    stepId: formData.get('stepId'),
    position: formData.get('position') ?? 0,
    name: formData.get('name') ?? '',
    nameZh: formData.get('nameZh') ?? '',
    siteId: formData.get('siteId') || undefined,
    cadence: formData.get('cadence'),
    ownerMode: formData.get('ownerMode') ?? 'none',
    ownerId: formData.get('ownerId') || undefined,
  })
  if (!parsed.success) {
    const fe: Record<string, string> = {}
    for (const i of parsed.error.issues) fe[String(i.path[0] ?? 'form')] = t('errors.invalid')
    return fail(t('errors.fixFields'), fe)
  }
  const d = parsed.data
  const attributeKeys = [
    ...new Set(
      formData.getAll('attributeKeys').filter((k): k is string => typeof k === 'string' && !!ATTRIBUTE_BY_KEY[k]),
    ),
  ]

  // validate site + owner belong to the tenant
  const [opts, prod] = await Promise.all([assigneeOptions(g.ctx.tenantId), productionOptions(g.ctx.tenantId)])
  if (d.siteId && !prod.sites.some((s) => s.id === d.siteId))
    return fail(t('errors.invalid'), { siteId: t('errors.invalid') })
  let owner: { ownerType: 'user' | 'party' | null; ownerUserId: string | null; ownerPartyId: string | null } = {
    ownerType: null,
    ownerUserId: null,
    ownerPartyId: null,
  }
  if (d.ownerMode !== 'none') {
    if (!d.ownerId) return fail(t('errors.pickOwner'), { ownerId: t('errors.pickOwner') })
    if (d.ownerMode === 'user') {
      if (!opts.users.some((u) => u.id === d.ownerId))
        return fail(t('errors.pickOwner'), { ownerId: t('errors.pickOwner') })
      owner = { ownerType: 'user', ownerUserId: d.ownerId, ownerPartyId: null }
    } else {
      const p = opts.parties.find((x) => x.id === d.ownerId)
      const kindOk = p && (d.ownerMode === 'supplier' ? p.kind === 'supplier' : p.kind === 'third_party')
      if (!kindOk) return fail(t('errors.pickOwner'), { ownerId: t('errors.pickOwner') })
      owner = { ownerType: 'party', ownerUserId: null, ownerPartyId: d.ownerId }
    }
  }

  const res = await updateStep(g.ctx.tenantId, g.productId, d.stepId, {
    name: d.name,
    nameZh: d.nameZh,
    siteId: d.siteId,
    cadence: d.cadence,
    attributeKeys,
    ...owner,
  })
  await audit(g.ctx, 'process.step_updated', g.productId, res.map.id, {
    stepId: res.stepId,
    version: res.map.version,
    owner,
    attributeKeys,
    cadence: d.cadence,
    siteId: d.siteId,
  })
  revalidate(g.productId)
  return ok({ stepId: res.stepId }, t('toast.saved'))
}
