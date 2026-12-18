'use server'

import { revalidatePath } from 'next/cache'
import { getTranslations } from 'next-intl/server'
import { z } from 'zod'
import { requirePortal } from '@/server/auth/session'
import { can } from '@/server/auth/rbac'
import { saveUpload, UploadError } from '@/server/services/files'
import { tooManyRequestsMessage } from '@/lib/security/responses'
import { CERTIFICATE_KINDS, upsertCertificate } from '@/server/services/masterdata'
import { getParty, updatePartyProfile } from '@/server/services/suppliers'
import { isValidUscc } from '@/server/trust/uscc'
import { fail, ok, type ActionResult } from '@/lib/action'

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

const profileSchema = z.object({
  name: z.string().trim().min(2).max(160),
  nameZh: opt(160),
  uscc: z
    .string()
    .trim()
    .toUpperCase()
    .transform((v) => (v === '' ? null : v)),
  contactName: opt(120),
  contactEmail: z.union([z.email(), z.literal('')]).transform((v) => (v === '' ? null : v)),
  address: opt(400),
})

export async function saveCompanyAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const ctx = await requirePortal()
  const t = await getTranslations('suppliers')
  const partyId = ctx.membership.partyId
  if (!partyId) return fail(t('errors.noParty'))
  if (!can(ctx, 'team.manage', { type: 'party', id: partyId })) return fail(t('errors.forbidden'))
  const party = await getParty(ctx.tenantId, partyId)
  if (!party) return fail(t('errors.notFound'))

  const parsed = profileSchema.safeParse({
    name: str(fd, 'name'),
    nameZh: str(fd, 'nameZh'),
    uscc: str(fd, 'uscc'),
    contactName: str(fd, 'contactName'),
    contactEmail: str(fd, 'contactEmail').trim(),
    address: str(fd, 'address'),
  })
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {}
    for (const i of parsed.error.issues) {
      const k = String(i.path[0] ?? '')
      if (k && !fieldErrors[k]) fieldErrors[k] = k === 'contactEmail' ? t('errors.email') : t('errors.required')
    }
    return fail(t('errors.invalid'), fieldErrors)
  }
  if (party.country === 'CN' && parsed.data.uscc && !isValidUscc(parsed.data.uscc)) {
    return fail(t('errors.invalid'), { uscc: t('errors.uscc') })
  }
  await updatePartyProfile({ tenantId: ctx.tenantId, userId: ctx.userId, partyId }, parsed.data)
  revalidatePath('/portal/company')
  revalidatePath(`/console/suppliers/${partyId}`)
  return ok(undefined, t('company.saved'))
}

const certSchema = z.object({
  kind: z.enum(CERTIFICATE_KINDS),
  reference: z.string().trim().min(1).max(160),
  issuer: opt(160),
  validFrom: z
    .string()
    .trim()
    .refine((v) => v === '' || !Number.isNaN(Date.parse(v)))
    .transform((v) => (v === '' ? null : new Date(v))),
  validUntil: z
    .string()
    .trim()
    .refine((v) => v === '' || !Number.isNaN(Date.parse(v)))
    .transform((v) => (v === '' ? null : new Date(v))),
})

export async function uploadCompanyCertificateAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const ctx = await requirePortal()
  const t = await getTranslations('masterdata')
  const partyId = ctx.membership.partyId
  if (!partyId) return fail(t('errors.forbidden'))
  if (!can(ctx, 'data.submit', { type: 'party', id: partyId })) return fail(t('errors.forbidden'))
  const parsed = certSchema.safeParse({
    kind: str(fd, 'kind'),
    reference: str(fd, 'reference'),
    issuer: str(fd, 'issuer'),
    validFrom: str(fd, 'validFrom'),
    validUntil: str(fd, 'validUntil'),
  })
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {}
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] = t('errors.required')
    return fail(t('errors.invalid'), fieldErrors)
  }
  if (parsed.data.validFrom && parsed.data.validUntil && parsed.data.validFrom > parsed.data.validUntil) {
    return fail(t('errors.invalid'), { validUntil: t('errors.dates') })
  }
  let fileId: string | null = null
  const file = fd.get('file')
  if (file instanceof File && file.size > 0) {
    try {
      fileId = (await saveUpload({ tenantId: ctx.tenantId, uploadedBy: ctx.userId, file })).id
    } catch (e) {
      if (e instanceof UploadError && e.code === 'rate_limited') return fail(await tooManyRequestsMessage())
      if (e instanceof UploadError)
        return fail(e.code === 'too_large' ? t('errors.fileTooLarge') : t('errors.fileEmpty'))
      throw e
    }
  }
  const saved = await upsertCertificate({ tenantId: ctx.tenantId, userId: ctx.userId }, null, {
    subjectType: 'party',
    subjectId: partyId,
    ...parsed.data,
    fileId,
  })
  if (!saved) return fail(t('errors.notFound'))
  revalidatePath('/portal/company')
  revalidatePath(`/console/suppliers/${partyId}`)
  return ok(undefined, t('certificates.created'))
}
