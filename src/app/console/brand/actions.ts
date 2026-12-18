'use server'

import { revalidatePath } from 'next/cache'
import { getTranslations } from 'next-intl/server'
import { z } from 'zod'
import { fail, ok, type ActionResult } from '@/lib/action'
import { requireTenant } from '@/server/auth/session'
import { assertCan } from '@/server/auth/rbac'
import { appendAudit } from '@/server/services/audit'
import { saveUpload } from '@/server/services/files'
import { getBrandTheme, upsertBrandTheme } from '@/server/services/brand'
import { AA_TEXT, WHITE, contrastRatio, normaliseHex, suggestDarker } from './_lib/contrast'
import { LOGO_MAX_BYTES, isAllowedLogoType } from './_lib/logo'

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))

const brandSchema = z.object({
  accent: z.string().transform((v, c) => {
    const hex = normaliseHex(v)
    if (!hex) {
      c.addIssue({ code: 'custom', message: 'accent' })
      return z.NEVER
    }
    return hex
  }),
  preset: z.enum(['editorial', 'industrial', 'technical']),
  tagline: optionalText(120),
  taglineZh: optionalText(60),
  contactEmail: z
    .string()
    .trim()
    .toLowerCase()
    .transform((v) => (v === '' ? null : v))
    .refine((v) => v === null || z.email().safeParse(v).success),
  showPlatformCredit: z.boolean(),
  removeLogo: z.boolean(),
  removeLogoDark: z.boolean(),
})

export interface BrandSaveResult {
  logoFileId: string | null
  logoDarkFileId: string | null
}

type LogoCheck = { file: File } | { error: 'type' | 'size' | 'unsafe' } | null

async function readLogo(value: FormDataEntryValue | null): Promise<LogoCheck> {
  if (!(value instanceof File) || value.size === 0) return null
  if (!isAllowedLogoType(value.type)) return { error: 'type' }
  if (value.size > LOGO_MAX_BYTES) return { error: 'size' }
  if (value.type === 'image/svg+xml') {
    // Brand assets are served publicly; refuse SVGs that could carry script.
    const text = await value.text()
    if (/<script|<foreignObject|\bon[a-z]+\s*=|javascript:|<iframe|<embed|<object/i.test(text))
      return { error: 'unsafe' }
  }
  return { file: value }
}

export async function saveBrandAction(
  _prev: ActionResult<BrandSaveResult>,
  formData: FormData,
): Promise<ActionResult<BrandSaveResult>> {
  const ctx = await requireTenant()
  const t = await getTranslations('brand')
  try {
    assertCan(ctx, 'brand.manage', { type: 'org' })
  } catch {
    return fail(t('errors.forbidden'))
  }

  const parsed = brandSchema.safeParse({
    accent: formData.get('accent') ?? '',
    preset: formData.get('preset') ?? 'editorial',
    tagline: formData.get('tagline') ?? '',
    taglineZh: formData.get('taglineZh') ?? '',
    contactEmail: formData.get('contactEmail') ?? '',
    showPlatformCredit: formData.get('showPlatformCredit') === 'on',
    removeLogo: formData.get('removeLogo') === '1',
    removeLogoDark: formData.get('removeLogoDark') === '1',
  })
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {}
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? 'form')
      fieldErrors[key] ??= t(`errors.field.${key}` as 'errors.field.accent')
    }
    return fail(t('errors.invalid'), fieldErrors)
  }
  const input = parsed.data

  // Plan §5.3: saving is blocked while the accent fails WCAG AA against white.
  const ratio = contrastRatio(input.accent, WHITE)
  if (ratio < AA_TEXT) {
    return fail(t('errors.contrast', { ratio: ratio.toFixed(2), suggestion: suggestDarker(input.accent) }), {
      accent: t('contrast.fail'),
    })
  }

  const [light, dark] = await Promise.all([readLogo(formData.get('logo')), readLogo(formData.get('logoDark'))])
  for (const [field, check] of [
    ['logo', light],
    ['logoDark', dark],
  ] as const) {
    if (check && 'error' in check)
      return fail(t(`errors.logo.${check.error}`), { [field]: t(`errors.logo.${check.error}`) })
  }

  const before = await getBrandTheme(ctx.tenantId)

  let logoFileId: string | null | undefined = input.removeLogo ? null : undefined
  let logoDarkFileId: string | null | undefined = input.removeLogoDark ? null : undefined
  if (light && 'file' in light) {
    logoFileId = (await saveUpload({ tenantId: ctx.tenantId, uploadedBy: ctx.userId, file: light.file })).id
  }
  if (dark && 'file' in dark) {
    logoDarkFileId = (await saveUpload({ tenantId: ctx.tenantId, uploadedBy: ctx.userId, file: dark.file })).id
  }

  const saved = await upsertBrandTheme(
    ctx.tenantId,
    {
      accent: input.accent,
      preset: input.preset,
      showPlatformCredit: input.showPlatformCredit,
      contactEmail: input.contactEmail,
      tagline: input.tagline,
      taglineZh: input.taglineZh,
      logoFileId,
      logoDarkFileId,
    },
    ctx.userId,
  )

  const changed: Record<string, unknown> = {}
  const compare = [
    'accent',
    'preset',
    'showPlatformCredit',
    'contactEmail',
    'tagline',
    'taglineZh',
    'logoFileId',
    'logoDarkFileId',
  ] as const
  for (const key of compare) {
    if ((before?.[key] ?? null) !== (saved[key] ?? null)) changed[key] = saved[key]
  }

  await appendAudit({
    tenantId: ctx.tenantId,
    actorUserId: ctx.userId,
    action: 'brand.update',
    entityType: 'brand_theme',
    entityId: ctx.tenantId,
    data: { changed, contrastRatio: Number(ratio.toFixed(2)) },
  })
  revalidatePath('/console/brand')
  revalidatePath('/p', 'layout')
  return ok({ logoFileId: saved.logoFileId, logoDarkFileId: saved.logoDarkFileId }, t('saved'))
}
