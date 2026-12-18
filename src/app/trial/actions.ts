'use server'

import { getLocale, getTranslations } from 'next-intl/server'
import { fail, ok, type ActionResult } from '@/lib/action'
import { rateLimit } from '@/lib/rate-limit'
import { LIMITS } from '@/lib/security/limits'
import { requestIp } from '@/lib/security/request'
import { createLead, leadInputSchema, type LeadKind } from '@/server/services/leads'

const ERROR_CODES = new Set(['required', 'invalidEmail', 'invalidPhone', 'tooLong', 'consentRequired'])
/** Humans don't finish this form in under ~2.5 s; bots do. */
const MIN_FILL_MS = 2500

function str(fd: FormData, key: string): string {
  const v = fd.get(key)
  return typeof v === 'string' ? v : ''
}

export type LeadActionResult = ActionResult<{ kind: LeadKind }>

/**
 * Public lead capture. No session: protection is honeypot + minimum fill time +
 * per-IP and per-email rate limits (CAPTCHAs are unreliable in mainland China).
 */
export async function submitLeadAction(_prev: LeadActionResult, fd: FormData): Promise<LeadActionResult> {
  const t = await getTranslations('trial.errors')
  const kind: LeadKind = str(fd, 'kind') === 'full_platform' ? 'full_platform' : 'trial'

  // Bot traps: pretend success so the bot learns nothing.
  if (str(fd, 'website').trim() !== '') return ok({ kind })
  const t0 = Number(str(fd, 't0'))
  if (Number.isFinite(t0) && t0 > 0 && Date.now() - t0 < MIN_FILL_MS) return ok({ kind })

  const parsed = leadInputSchema.safeParse({
    kind,
    name: str(fd, 'name'),
    email: str(fd, 'email'),
    company: str(fd, 'company'),
    role: str(fd, 'role'),
    country: str(fd, 'country'),
    phone: str(fd, 'phone'),
    companySize: str(fd, 'companySize'),
    products: fd.getAll('products').filter((v): v is string => typeof v === 'string'),
    supplierCount: str(fd, 'supplierCount'),
    message: str(fd, 'message'),
    consent: fd.get('consent') === 'on',
  })
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {}
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? '')
      if (!key || fieldErrors[key]) continue
      fieldErrors[key] = t(ERROR_CODES.has(issue.message) ? issue.message : 'required')
    }
    return fail(t('checkFields'), fieldErrors)
  }

  const ip = await requestIp()
  if (!(await rateLimit(LIMITS.leadIp, ip)).ok) return fail(t('rateLimited'))
  const locale = await getLocale()

  try {
    const res = await createLead(parsed.data, {
      ip: ip === 'unknown' ? null : ip,
      partner: str(fd, 'partner') || null,
      source: str(fd, 'source') || 'trial_page',
      locale,
    })
    if (!res.ok) return fail(t('rateLimited'))
  } catch (err) {
    console.error('[trial] lead capture failed', err)
    return fail(t('generic'))
  }
  return ok({ kind })
}
