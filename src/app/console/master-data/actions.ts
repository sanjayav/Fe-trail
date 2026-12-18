'use server'

import { revalidatePath } from 'next/cache'
import { getLocale, getTranslations } from 'next-intl/server'
import { z } from 'zod'
import { requireTenant, type TenantCtx } from '@/server/auth/session'
import { can } from '@/server/auth/rbac'
import { createInvitation } from '@/server/auth/invitations'
import { appendAudit } from '@/server/services/audit'
import { saveUpload, UploadError } from '@/server/services/files'
import { tooManyRequestsMessage } from '@/lib/security/responses'
import {
  CERT_SUBJECT_TYPES,
  CERTIFICATE_KINDS,
  MASTERDATA_AREAS,
  MATERIAL_CATEGORIES,
  SITE_FUNCTIONS,
  assignSteward,
  mintSiteBpns,
  revokeSteward,
  upsertCertificate,
  upsertMaterial,
  upsertSite,
} from '@/server/services/masterdata'
import { isValidBpn } from '@/server/trust/bpn'
import { fail, ok, type ActionResult } from '@/lib/action'
import type { MasterdataArea } from '@/server/db/schema'

const PATH = '/console/master-data'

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
const optUuid = z.union([z.uuid(), z.literal('')]).transform((v) => (v === '' ? null : v))

function canEdit(ctx: TenantCtx, area: MasterdataArea): boolean {
  return can(ctx, 'masterdata.edit', { type: 'masterdata', id: area })
}

function fieldErrorsFrom(issues: { path: PropertyKey[] }[], msg: (k: string) => string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const i of issues) {
    const k = String(i.path[0] ?? '')
    if (k && !out[k]) out[k] = msg(k)
  }
  return out
}

// ─── Sites ───────────────────────────────────────────────────────────────────

const siteSchema = z.object({
  id: optUuid,
  name: z.string().trim().min(2).max(160),
  nameZh: opt(160),
  function: z.enum(SITE_FUNCTIONS),
  city: opt(120),
  country: z
    .string()
    .trim()
    .regex(/^[A-Z]{2}$/),
  cbamInstallationId: opt(80),
  partyId: optUuid,
  bpns: z
    .string()
    .trim()
    .toUpperCase()
    .refine((v) => v === '' || (v.startsWith('BPNS') && isValidBpn(v)))
    .transform((v) => (v === '' ? null : v)),
})

export async function saveSiteAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const ctx = await requireTenant()
  const t = await getTranslations('masterdata')
  if (!canEdit(ctx, 'sites')) return fail(t('errors.forbidden'))
  const parsed = siteSchema.safeParse({
    id: str(fd, 'id'),
    name: str(fd, 'name'),
    nameZh: str(fd, 'nameZh'),
    function: str(fd, 'function'),
    city: str(fd, 'city'),
    country: str(fd, 'country'),
    cbamInstallationId: str(fd, 'cbamInstallationId'),
    partyId: str(fd, 'partyId'),
    bpns: str(fd, 'bpns'),
  })
  if (!parsed.success) {
    return fail(
      t('errors.invalid'),
      fieldErrorsFrom(parsed.error.issues, (k) => (k === 'bpns' ? t('errors.bpns') : t('errors.required'))),
    )
  }
  const { id, ...input } = parsed.data
  const saved = await upsertSite({ tenantId: ctx.tenantId, userId: ctx.userId }, id, input)
  if (!saved) return fail(t('errors.notFound'))
  revalidatePath(PATH)
  return ok(undefined, id ? t('sites.updated') : t('sites.created'))
}

export async function mintBpnsAction(siteId: string): Promise<ActionResult<{ bpns: string }>> {
  const ctx = await requireTenant()
  const t = await getTranslations('masterdata')
  if (!canEdit(ctx, 'sites')) return fail(t('errors.forbidden'))
  if (!z.uuid().safeParse(siteId).success) return fail(t('errors.notFound'))
  const bpns = await mintSiteBpns({ tenantId: ctx.tenantId, userId: ctx.userId }, siteId)
  if (!bpns) return fail(t('errors.notFound'))
  revalidatePath(PATH)
  return ok({ bpns }, t('sites.minted', { bpns }))
}

// ─── Materials ───────────────────────────────────────────────────────────────

const materialSchema = z.object({
  id: optUuid,
  name: z.string().trim().min(2).max(160),
  nameZh: opt(160),
  category: z.enum(MATERIAL_CATEGORIES),
  supplierPartyId: optUuid,
})

export async function saveMaterialAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const ctx = await requireTenant()
  const t = await getTranslations('masterdata')
  if (!canEdit(ctx, 'materials')) return fail(t('errors.forbidden'))
  const parsed = materialSchema.safeParse({
    id: str(fd, 'id'),
    name: str(fd, 'name'),
    nameZh: str(fd, 'nameZh'),
    category: str(fd, 'category'),
    supplierPartyId: str(fd, 'supplierPartyId'),
  })
  if (!parsed.success)
    return fail(
      t('errors.invalid'),
      fieldErrorsFrom(parsed.error.issues, () => t('errors.required')),
    )
  const { id, ...input } = parsed.data
  const saved = await upsertMaterial({ tenantId: ctx.tenantId, userId: ctx.userId }, id, input)
  if (!saved) return fail(t('errors.notFound'))
  revalidatePath(PATH)
  return ok(undefined, id ? t('materials.updated') : t('materials.created'))
}

// ─── Certificates ────────────────────────────────────────────────────────────

const dateStr = z
  .string()
  .trim()
  .refine((v) => v === '' || !Number.isNaN(Date.parse(v)))
  .transform((v) => (v === '' ? null : new Date(v)))

const certSchema = z
  .object({
    id: optUuid,
    subjectType: z.enum(CERT_SUBJECT_TYPES),
    subjectId: optUuid,
    kind: z.enum(CERTIFICATE_KINDS),
    reference: z.string().trim().min(1).max(160),
    issuer: opt(160),
    validFrom: dateStr,
    validUntil: dateStr,
  })
  .refine((v) => v.subjectType === 'tenant' || v.subjectId !== null, { path: ['subjectId'] })
  .refine((v) => !v.validFrom || !v.validUntil || v.validFrom <= v.validUntil, { path: ['validUntil'] })

export async function saveCertificateAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const ctx = await requireTenant()
  const t = await getTranslations('masterdata')
  if (!canEdit(ctx, 'certificates')) return fail(t('errors.forbidden'))
  const parsed = certSchema.safeParse({
    id: str(fd, 'id'),
    subjectType: str(fd, 'subjectType'),
    subjectId: str(fd, 'subjectId'),
    kind: str(fd, 'kind'),
    reference: str(fd, 'reference'),
    issuer: str(fd, 'issuer'),
    validFrom: str(fd, 'validFrom'),
    validUntil: str(fd, 'validUntil'),
  })
  if (!parsed.success) {
    return fail(
      t('errors.invalid'),
      fieldErrorsFrom(parsed.error.issues, (k) => (k === 'validUntil' ? t('errors.dates') : t('errors.required'))),
    )
  }
  let fileId: string | null = null
  const file = fd.get('file')
  if (file instanceof File && file.size > 0) {
    try {
      fileId = (await saveUpload({ tenantId: ctx.tenantId, uploadedBy: ctx.userId, file })).id
    } catch (e) {
      if (e instanceof UploadError && e.code === 'rate_limited') return fail(await tooManyRequestsMessage())
      if (e instanceof UploadError)
        return fail(e.code === 'too_large' ? t('errors.fileTooLarge') : t('errors.fileEmpty'), {
          file: t('errors.fileTooLarge'),
        })
      throw e
    }
  }
  const { id, ...input } = parsed.data
  const saved = await upsertCertificate({ tenantId: ctx.tenantId, userId: ctx.userId }, id, { ...input, fileId })
  if (!saved) return fail(t('errors.notFound'))
  revalidatePath(PATH)
  return ok(undefined, id ? t('certificates.updated') : t('certificates.created'))
}

// ─── Stewards ────────────────────────────────────────────────────────────────

function canDelegate(ctx: TenantCtx, area: MasterdataArea): boolean {
  return (
    canEdit(ctx, area) && (can(ctx, 'team.manage') || can(ctx, 'supplier.delegate', { type: 'masterdata', id: area }))
  )
}

const delegateSchema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('existing'), area: z.enum(MASTERDATA_AREAS), userId: z.uuid() }),
  z.object({
    mode: z.literal('invite'),
    area: z.enum(MASTERDATA_AREAS),
    name: z.string().trim().min(1).max(120),
    email: z.email(),
    partyId: optUuid,
  }),
])

export async function delegateStewardAction(
  _prev: ActionResult<{ url?: string }>,
  fd: FormData,
): Promise<ActionResult<{ url?: string }>> {
  const ctx = await requireTenant()
  const t = await getTranslations('masterdata')
  const parsed = delegateSchema.safeParse({
    mode: str(fd, 'mode'),
    area: str(fd, 'area'),
    userId: str(fd, 'userId'),
    name: str(fd, 'name'),
    email: str(fd, 'email').trim(),
    partyId: str(fd, 'partyId'),
  })
  if (!parsed.success) {
    return fail(
      t('errors.invalid'),
      fieldErrorsFrom(parsed.error.issues, (k) =>
        k === 'email' ? t('errors.email') : k === 'userId' ? t('errors.pickMember') : t('errors.required'),
      ),
    )
  }
  const input = parsed.data
  if (!canDelegate(ctx, input.area)) return fail(t('errors.forbidden'))
  const actor = { tenantId: ctx.tenantId, userId: ctx.userId }

  if (input.mode === 'existing') {
    const res = await assignSteward(actor, input.area, input.userId)
    if (res === 'not_member') return fail(t('errors.notMember'))
    revalidatePath(PATH)
    return ok({}, res === 'exists' ? t('stewards.already') : t('stewards.assigned'))
  }

  const locale = (await getLocale()) === 'en' ? 'en' : 'zh-CN'
  const inv = await createInvitation({
    tenantId: ctx.tenantId,
    invitedBy: ctx.userId,
    email: input.email,
    name: input.name,
    role: 'data_steward',
    scopeType: 'masterdata',
    scopeId: input.area,
    partyId: input.partyId,
    kind: input.partyId ? 'supplier' : 'internal',
    locale,
  })
  await appendAudit({
    tenantId: ctx.tenantId,
    actorUserId: ctx.userId,
    action: 'invitation.created',
    entityType: 'invitation',
    entityId: inv.id,
    data: {
      email: input.email,
      role: 'data_steward',
      scopeType: 'masterdata',
      scopeId: input.area,
      partyId: input.partyId,
    },
  })
  revalidatePath(PATH)
  return ok({ url: inv.url }, t('stewards.invited'))
}

export async function revokeStewardAction(assignmentId: string, area: string): Promise<ActionResult> {
  const ctx = await requireTenant()
  const t = await getTranslations('masterdata')
  const a = z.enum(MASTERDATA_AREAS).safeParse(area)
  if (!a.success || !z.uuid().safeParse(assignmentId).success) return fail(t('errors.invalid'))
  if (!canDelegate(ctx, a.data)) return fail(t('errors.forbidden'))
  const done = await revokeSteward({ tenantId: ctx.tenantId, userId: ctx.userId }, assignmentId, a.data)
  if (!done) return fail(t('errors.notFound'))
  revalidatePath(PATH)
  return ok(undefined, t('stewards.revoked'))
}
