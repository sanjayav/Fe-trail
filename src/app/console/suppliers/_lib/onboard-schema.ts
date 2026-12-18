/** Shared zod parsing for "Onboard supplier" (console) and "Invite sub-supplier" (portal). */
import { z } from 'zod'
import { isValidUscc } from '@/server/trust/uscc'
import { PARTY_ROLES, SUPPLIER_KINDS } from './constants'

const opt = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
const optUuid = z.union([z.uuid(), z.literal('')]).transform((v) => (v === '' ? null : v))

export const onboardSchema = z
  .object({
    name: z.string().trim().min(2).max(160),
    nameZh: opt(160),
    country: z
      .string()
      .trim()
      .regex(/^[A-Z]{2}$/),
    uscc: z
      .string()
      .trim()
      .toUpperCase()
      .transform((v) => (v === '' ? null : v)),
    contactName: z.string().trim().min(1).max(120),
    contactEmail: z.email(),
    kind: z.enum(SUPPLIER_KINDS),
    roles: z.array(z.enum(PARTY_ROLES)).max(PARTY_ROLES.length),
    parentPartyId: optUuid,
    onboardingOwnerUserId: optUuid,
  })
  .refine((v) => v.country !== 'CN' || v.uscc === null || isValidUscc(v.uscc), { path: ['uscc'] })

export type OnboardForm = z.infer<typeof onboardSchema>

export function readOnboardForm(fd: FormData) {
  const s = (k: string) => {
    const v = fd.get(k)
    return typeof v === 'string' ? v : ''
  }
  return onboardSchema.safeParse({
    name: s('name'),
    nameZh: s('nameZh'),
    country: s('country'),
    uscc: s('uscc'),
    contactName: s('contactName'),
    contactEmail: s('contactEmail').trim(),
    kind: s('kind'),
    roles: fd.getAll('roles').filter((r): r is string => typeof r === 'string'),
    parentPartyId: s('parentPartyId'),
    onboardingOwnerUserId: s('onboardingOwnerUserId'),
  })
}

/** Field-error keys → message keys in the `suppliers` namespace. */
export function onboardFieldErrors(
  issues: { path: PropertyKey[] }[],
  t: (k: string) => string,
): Record<string, string> {
  const out: Record<string, string> = {}
  for (const i of issues) {
    const k = String(i.path[0] ?? '')
    if (!k || out[k]) continue
    out[k] = k === 'uscc' ? t('errors.uscc') : k === 'contactEmail' ? t('errors.email') : t('errors.required')
  }
  return out
}
