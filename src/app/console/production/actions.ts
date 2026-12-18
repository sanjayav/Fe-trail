'use server'

import { revalidatePath } from 'next/cache'
import { getTranslations } from 'next-intl/server'
import { z } from 'zod'
import { fail, ok, type ActionResult } from '@/lib/action'
import { requireTenant } from '@/server/auth/session'
import { can } from '@/server/auth/rbac'
import { appendAudit } from '@/server/services/audit'
import { recordDataPoint } from '@/server/services/datapoints'
import { codeExists, getTraceUnit, productionOptions, recordHeat } from '@/server/services/production'
import { CHEMISTRY_KEYS } from './chemistry'

const heatSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3)
    .max(40)
    .regex(/^[A-Za-z0-9][A-Za-z0-9._/-]*$/),
  productId: z.string().uuid(),
  siteId: z
    .string()
    .optional()
    .transform((v) => (v ? v : null))
    .pipe(z.string().uuid().nullable()),
  producedAt: z
    .string()
    .min(1)
    .transform((v) => new Date(v))
    .refine((d) => !Number.isNaN(d.getTime())),
  quantityT: z.coerce.number().positive().max(1000),
  slabs: z.coerce.number().int().min(0).max(20),
  coilsPerSlab: z.coerce.number().int().min(0).max(10),
})

export async function recordHeatAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireTenant()
  const t = await getTranslations('production')
  const parsed = heatSchema.safeParse({
    code: formData.get('code'),
    productId: formData.get('productId'),
    siteId: formData.get('siteId') || undefined,
    producedAt: formData.get('producedAt'),
    quantityT: formData.get('quantityT'),
    slabs: formData.get('slabs') ?? 0,
    coilsPerSlab: formData.get('coilsPerSlab') ?? 0,
  })
  if (!parsed.success) {
    const fe: Record<string, string> = {}
    for (const i of parsed.error.issues)
      fe[String(i.path[0] ?? 'form')] = t(`errors.field.${String(i.path[0] ?? 'form')}`)
    return fail(t('errors.fixFields'), fe)
  }
  const d = parsed.data
  if (!can(ctx, 'production.record', { type: 'product', id: d.productId })) return fail(t('errors.forbidden'))
  const opts = await productionOptions(ctx.tenantId)
  if (!opts.products.some((p) => p.id === d.productId)) return fail(t('errors.notFound'))
  if (d.siteId && !opts.sites.some((s) => s.id === d.siteId)) return fail(t('errors.notFound'))
  const code = d.code.toUpperCase()
  if (await codeExists(ctx.tenantId, 'heat', code)) return fail(t('errors.duplicate'), { code: t('errors.duplicate') })

  const res = await recordHeat({
    tenantId: ctx.tenantId,
    productId: d.productId,
    siteId: d.siteId,
    code,
    producedAt: d.producedAt,
    quantityT: d.quantityT,
    slabs: d.slabs,
    coilsPerSlab: d.coilsPerSlab,
    createdBy: ctx.userId,
  })
  await appendAudit({
    tenantId: ctx.tenantId,
    actorUserId: ctx.userId,
    action: 'production.heat_recorded',
    entityType: 'trace_unit',
    entityId: res.heat.id,
    data: {
      code,
      productId: d.productId,
      quantityT: d.quantityT,
      slabs: d.slabs,
      coilsPerSlab: d.coilsPerSlab,
      units: res.created,
    },
  })
  revalidatePath('/console/production')
  return ok(undefined, t('toast.heatRecorded', { code, count: res.created }))
}

export async function recordChemistryAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireTenant()
  const t = await getTranslations('production')
  const id = z.string().uuid().safeParse(formData.get('traceUnitId'))
  if (!id.success) return fail(t('errors.invalid'))
  const unit = await getTraceUnit(ctx.tenantId, id.data)
  if (!unit) return fail(t('errors.notFound'))
  if (!unit.productId || !can(ctx, 'production.record', { type: 'product', id: unit.productId }))
    return fail(t('errors.forbidden'))

  const values: { key: string; v: number }[] = []
  const fe: Record<string, string> = {}
  for (const key of CHEMISTRY_KEYS) {
    const raw = formData.get(key)
    if (typeof raw !== 'string' || raw.trim() === '') continue
    const n = Number(raw.replace(',', '.'))
    if (!Number.isFinite(n) || n < 0 || n > 5) fe[key] = t('errors.field.chemistry')
    else values.push({ key, v: n })
  }
  if (Object.keys(fe).length) return fail(t('errors.fixFields'), fe)
  if (!values.length) return fail(t('errors.nothing'))

  const ids: string[] = []
  for (const { key, v } of values) {
    const row = await recordDataPoint({
      tenantId: ctx.tenantId,
      subjectType: 'trace_unit',
      subjectId: unit.id,
      attributeKey: key,
      value: v,
      unit: '%',
      sourceKind: 'manual',
      submittedByUserId: ctx.userId,
      locale: ctx.locale,
    })
    ids.push(row.id)
  }
  await appendAudit({
    tenantId: ctx.tenantId,
    actorUserId: ctx.userId,
    action: 'production.chemistry_recorded',
    entityType: 'trace_unit',
    entityId: unit.id,
    data: { code: unit.code, values: Object.fromEntries(values.map((x) => [x.key, x.v])), dataPointIds: ids },
  })
  revalidatePath('/console/production')
  revalidatePath('/console/registry')
  return ok(undefined, t('toast.chemistryRecorded', { code: unit.code, count: values.length }))
}
