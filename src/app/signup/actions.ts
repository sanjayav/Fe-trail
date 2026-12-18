'use server'

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { LOCALE_COOKIE } from '@/i18n/config'
import { rateLimit } from '@/lib/rate-limit'
import { LIMITS } from '@/lib/security/limits'
import { requestIp } from '@/lib/security/request'
import { TENANT_COOKIE, setSessionCookie, sharedCookieScope } from '@/server/auth/session'
import { loadSampleData } from '@/server/demo/sample-data'
import { cleanSlug, takeIpToken } from '@/server/services/leads'
import {
  WorkspaceError,
  createSandbox,
  emailTaken,
  recordSandboxCreated,
  signupSchema,
} from '@/server/services/sandbox'

/** Humans don't finish a three-step sign-up in under ~4 s; bots do. */
const MIN_FILL_MS = 4000
const ERROR_KEYS = new Set([
  'nameRequired',
  'invalidEmail',
  'passwordTooShort',
  'tooLong',
  'ownerTypeRequired',
  'companyRequired',
  'countryRequired',
  'industryRequired',
])

function str(fd: FormData, key: string): string {
  const v = fd.get(key)
  return typeof v === 'string' ? v : ''
}

/** Like ActionResult, plus the step to jump back to and an "email already registered" flag. */
export type SignupResult =
  | { ok: true }
  | { ok: false; error: string; fieldErrors?: Record<string, string>; step?: 1 | 2 | 3; emailTaken?: boolean }

const fail = (error: string, extra: Omit<Extract<SignupResult, { ok: false }>, 'ok' | 'error'> = {}): SignupResult => ({
  ok: false,
  error,
  ...extra,
})

const STEP_OF: Record<string, 1 | 2 | 3> = {
  name: 1,
  email: 1,
  password: 1,
  locale: 1,
  ownerType: 2,
  company: 2,
  companyZh: 2,
  country: 2,
  industryRole: 2,
  teamSize: 2,
  sample: 3,
}

/**
 * Self-serve sign-up → a 30-day demo workspace. Public (no session): protected
 * by a honeypot, a minimum fill time and the per-IP limiter used by /trial.
 */
export async function signUpAction(_prev: SignupResult, fd: FormData): Promise<SignupResult> {
  const t = await getTranslations('sandbox.signup.errors')

  // Bot traps: a hidden field filled in, or a form completed impossibly fast.
  if (str(fd, 'website').trim() !== '') return fail(t('generic'))
  const t0 = Number(str(fd, 't0'))
  if (Number.isFinite(t0) && t0 > 0 && Date.now() - t0 < MIN_FILL_MS) return fail(t('tooFast'))

  const parsed = signupSchema.safeParse({
    name: str(fd, 'name'),
    email: str(fd, 'email'),
    password: str(fd, 'password'),
    locale: str(fd, 'locale') === 'en' ? 'en' : 'zh-CN',
    ownerType: str(fd, 'ownerType'),
    company: str(fd, 'company'),
    companyZh: str(fd, 'companyZh'),
    country: str(fd, 'country'),
    industryRole: str(fd, 'industryRole'),
    teamSize: str(fd, 'teamSize'),
    sample: str(fd, 'sample') === 'no' ? 'no' : 'yes',
    contactConsent: fd.get('contactConsent') === 'on',
  })
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {}
    let step: 1 | 2 | 3 = 3
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? '')
      if (!key || fieldErrors[key]) continue
      fieldErrors[key] = t(ERROR_KEYS.has(issue.message) ? issue.message : 'required')
      step = Math.min(step, STEP_OF[key] ?? 3) as 1 | 2 | 3
    }
    return fail(t('checkFields'), { fieldErrors, step })
  }
  const input = parsed.data

  // Rate-limit before the email lookup so the form can't be used to enumerate accounts.
  // Shared across instances (rate-limit.ts); the in-memory token bucket stays as a first line.
  const ip = await requestIp()
  if (!takeIpToken(`signup:${ip}`) || !(await rateLimit(LIMITS.signUpIp, ip)).ok) return fail(t('rateLimited'))

  if (await emailTaken(input.email)) {
    return fail(t('emailTaken'), { fieldErrors: { email: t('emailTaken') }, step: 1, emailTaken: true })
  }

  const partner = cleanSlug(str(fd, 'partner'), 40)
  const source = cleanSlug(str(fd, 'source'), 80)

  let created: Awaited<ReturnType<typeof createSandbox>>
  try {
    created = await createSandbox(input, { partner, source })
  } catch (err) {
    if (err instanceof WorkspaceError && err.code === 'email_taken') {
      return fail(t('emailTaken'), { fieldErrors: { email: t('emailTaken') }, step: 1, emailTaken: true })
    }
    console.error('[signup] create failed', err)
    return fail(t('generic'))
  }
  await recordSandboxCreated(created, input, partner)

  // Signed in from here on.
  await setSessionCookie(created.userId)
  const jar = await cookies()
  const cookieBase = {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
  }
  jar.set(TENANT_COOKIE, created.tenantId, {
    ...cookieBase,
    maxAge: 60 * 60 * 24 * 365,
    ...(await sharedCookieScope()),
  })
  jar.set(LOCALE_COOKIE, input.locale, { path: '/', sameSite: 'lax', maxAge: 60 * 60 * 24 * 365 })

  let destination = '/console/welcome'
  if (input.sample === 'yes') {
    try {
      await loadSampleData({ tenantId: created.tenantId, ownerUserId: created.userId, locale: input.locale })
      destination = '/console'
    } catch (err) {
      console.error('[signup] sample data failed', err)
      destination = '/console/workspace?sample=failed'
    }
  }
  redirect(destination)
}
