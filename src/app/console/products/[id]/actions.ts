'use server'

import { revalidatePath } from 'next/cache'
import { getLocale, getTranslations } from 'next-intl/server'
import { z } from 'zod'
import { requireTenant } from '@/server/auth/session'
import { can } from '@/server/auth/rbac'
import { createInvitation } from '@/server/auth/invitations'
import { appendAudit } from '@/server/services/audit'
import {
  assignProductAdmin,
  getProduct,
  removeProductAdmin,
  setDefaultDataSet,
  updateProduct,
} from '@/server/services/products'
import { fail, ok, type ActionResult } from '@/lib/action'
import { CN_CODE_RE, DATA_SET_OPTIONS } from '../_lib/catalog'

function str(fd: FormData, k: string): string {
  const v = fd.get(k)
  return typeof v === 'string' ? v : ''
}
const opt = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))

/** Context + product-scoped permission check shared by every action here. */
async function guard(productId: string) {
  const ctx = await requireTenant()
  const t = await getTranslations('products')
  if (!z.uuid().safeParse(productId).success) return { ctx, t, error: t('errors.notFound') }
  if (!can(ctx, 'product.manage', { type: 'product', id: productId })) return { ctx, t, error: t('errors.forbidden') }
  const product = await getProduct(ctx.tenantId, productId)
  if (!product) return { ctx, t, error: t('errors.notFound') }
  return { ctx, t, error: null, product }
}

const updateSchema = z.object({
  name: z.string().trim().min(2).max(160),
  nameZh: opt(160),
  gradeEn: z.string().trim().min(1).max(60),
  gradeGb: opt(60),
  standard: opt(120),
  cnCode: z.string().trim().regex(CN_CODE_RE),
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
})

export async function updateProductAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const productId = str(fd, 'productId')
  const g = await guard(productId)
  if (g.error) return fail(g.error)
  const { ctx, t } = g
  const parsed = updateSchema.safeParse({
    name: str(fd, 'name'),
    nameZh: str(fd, 'nameZh'),
    gradeEn: str(fd, 'gradeEn'),
    gradeGb: str(fd, 'gradeGb'),
    standard: str(fd, 'standard'),
    cnCode: str(fd, 'cnCode'),
    gtin: str(fd, 'gtin'),
    description: str(fd, 'description'),
    descriptionZh: str(fd, 'descriptionZh'),
    referencePcf: str(fd, 'referencePcf'),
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
  await updateProduct({ tenantId: ctx.tenantId, userId: ctx.userId }, productId, parsed.data)
  revalidatePath(`/console/products/${productId}`)
  revalidatePath('/console/products')
  return ok(undefined, t('edit.saved'))
}

export async function setDataSetAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const productId = str(fd, 'productId')
  const g = await guard(productId)
  if (g.error) return fail(g.error)
  const { ctx, t } = g
  const parsed = z.enum(DATA_SET_OPTIONS).safeParse(str(fd, 'version'))
  if (!parsed.success) return fail(t('errors.invalid'))
  await setDefaultDataSet({ tenantId: ctx.tenantId, userId: ctx.userId }, productId, parsed.data)
  revalidatePath(`/console/products/${productId}`)
  revalidatePath('/console/products')
  return ok(undefined, t('dataSet.switched', { v: parsed.data }))
}

export async function assignAdminAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const productId = str(fd, 'productId')
  const g = await guard(productId)
  if (g.error) return fail(g.error)
  const { ctx, t } = g
  const userId = str(fd, 'userId')
  if (!z.uuid().safeParse(userId).success) return fail(t('errors.pickMember'), { userId: t('errors.pickMember') })
  const res = await assignProductAdmin({ tenantId: ctx.tenantId, userId: ctx.userId }, productId, userId)
  if (res === 'not_member') return fail(t('errors.notMember'))
  revalidatePath(`/console/products/${productId}`)
  revalidatePath('/console/products')
  return ok(undefined, res === 'exists' ? t('admins.alreadyAdmin') : t('admins.assigned'))
}

const inviteSchema = z.object({ email: z.email(), name: z.string().trim().min(1).max(120) })

export async function inviteAdminAction(
  _prev: ActionResult<{ url: string }>,
  fd: FormData,
): Promise<ActionResult<{ url: string }>> {
  const productId = str(fd, 'productId')
  const g = await guard(productId)
  if (g.error) return fail(g.error)
  const { ctx, t } = g
  const parsed = inviteSchema.safeParse({ email: str(fd, 'email').trim(), name: str(fd, 'name') })
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {}
    for (const i of parsed.error.issues)
      fieldErrors[String(i.path[0])] = i.path[0] === 'email' ? t('errors.email') : t('errors.required')
    return fail(t('errors.invalid'), fieldErrors)
  }
  const locale = (await getLocale()) === 'en' ? 'en' : 'zh-CN'
  const inv = await createInvitation({
    tenantId: ctx.tenantId,
    invitedBy: ctx.userId,
    email: parsed.data.email,
    name: parsed.data.name,
    role: 'product_admin',
    scopeType: 'product',
    scopeId: productId,
    partyId: null,
    kind: 'internal',
    locale,
  })
  await appendAudit({
    tenantId: ctx.tenantId,
    actorUserId: ctx.userId,
    action: 'invitation.created',
    entityType: 'invitation',
    entityId: inv.id,
    data: { email: parsed.data.email, role: 'product_admin', scopeType: 'product', scopeId: productId },
  })
  revalidatePath(`/console/products/${productId}`)
  return ok({ url: inv.url }, t('admins.invited'))
}

export async function removeAdminAction(productId: string, assignmentId: string): Promise<ActionResult> {
  const g = await guard(productId)
  if (g.error) return fail(g.error)
  const { ctx, t } = g
  if (!z.uuid().safeParse(assignmentId).success) return fail(t('errors.invalid'))
  const done = await removeProductAdmin({ tenantId: ctx.tenantId, userId: ctx.userId }, productId, assignmentId)
  if (!done) return fail(t('errors.notFound'))
  revalidatePath(`/console/products/${productId}`)
  revalidatePath('/console/products')
  return ok(undefined, t('admins.removed'))
}
