'use server'

import { revalidatePath } from 'next/cache'
import { getTranslations } from 'next-intl/server'
import { z } from 'zod'
import { requireTenant } from '@/server/auth/session'
import { can } from '@/server/auth/rbac'
import { countProducts, createProduct } from '@/server/services/products'
import { fail, ok, type ActionResult } from '@/lib/action'
import { CN_CODE_RE, DATA_SET_OPTIONS, PRODUCT_FORMS, ROUTES } from './_lib/catalog'

const opt = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))

const schema = z.object({
  familyId: z.union([z.uuid(), z.literal('')]).transform((v) => (v === '' ? null : v)),
  newFamilyName: opt(120),
  newFamilyNameZh: opt(120),
  name: z.string().trim().min(2).max(160),
  nameZh: opt(160),
  gradeEn: z.string().trim().min(1).max(60),
  gradeGb: opt(60),
  standard: opt(120),
  cnCode: z.string().trim().regex(CN_CODE_RE),
  form: z.enum(PRODUCT_FORMS),
  route: z.enum(ROUTES),
  gtin: z
    .string()
    .trim()
    .refine((v) => v === '' || /^\d{8,14}$/.test(v))
    .transform((v) => (v === '' ? null : v)),
  description: opt(2000),
  descriptionZh: opt(2000),
  referencePcf: z
    .string()
    .trim()
    .refine((v) => v === '' || (Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) < 50))
    .transform((v) => (v === '' ? null : Number(v))),
  defaultDataSet: z.enum(DATA_SET_OPTIONS),
  createProcessMap: z.boolean(),
})

function str(fd: FormData, k: string): string {
  const v = fd.get(k)
  return typeof v === 'string' ? v : ''
}

export async function createProductAction(
  _prev: ActionResult<{ id: string }>,
  fd: FormData,
): Promise<ActionResult<{ id: string }>> {
  const ctx = await requireTenant()
  const t = await getTranslations('products')
  // Adding to the catalogue is an org-level decision; product admins manage their own product only.
  if (!can(ctx, 'product.manage', { type: 'org' })) return fail(t('errors.forbidden'))

  const limit = ctx.tenant.plan === 'trial' ? (ctx.tenant.limits?.products ?? null) : null
  if (limit !== null && (await countProducts(ctx.tenantId)) >= limit) {
    return fail(t('errors.limit', { limit }))
  }

  const parsed = schema.safeParse({
    familyId: str(fd, 'familyId'),
    newFamilyName: str(fd, 'newFamilyName'),
    newFamilyNameZh: str(fd, 'newFamilyNameZh'),
    name: str(fd, 'name'),
    nameZh: str(fd, 'nameZh'),
    gradeEn: str(fd, 'gradeEn'),
    gradeGb: str(fd, 'gradeGb'),
    standard: str(fd, 'standard'),
    cnCode: str(fd, 'cnCode'),
    form: str(fd, 'form'),
    route: str(fd, 'route'),
    gtin: str(fd, 'gtin'),
    description: str(fd, 'description'),
    descriptionZh: str(fd, 'descriptionZh'),
    referencePcf: str(fd, 'referencePcf'),
    defaultDataSet: str(fd, 'defaultDataSet'),
    createProcessMap: fd.get('createProcessMap') === 'on',
  })
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {}
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? '')
      if (!key || fieldErrors[key]) continue
      fieldErrors[key] =
        key === 'cnCode'
          ? t('errors.cnCode')
          : key === 'gtin'
            ? t('errors.gtin')
            : key === 'referencePcf'
              ? t('errors.pcf')
              : t('errors.required')
    }
    return fail(t('errors.invalid'), fieldErrors)
  }

  const { id } = await createProduct({ tenantId: ctx.tenantId, userId: ctx.userId }, parsed.data)
  revalidatePath('/console/products')
  revalidatePath('/console')
  return ok({ id }, t('wizard.created'))
}
