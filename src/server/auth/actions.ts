'use server'

import bcrypt from 'bcryptjs'
import { and, eq, isNull } from 'drizzle-orm'
import { getTranslations } from 'next-intl/server'
import { revalidatePath } from 'next/cache'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { LOCALE_COOKIE, isLocale } from '@/i18n/config'
import { fail, ok, type ActionResult } from '@/lib/action'
import { peekRateLimit, rateLimit, resetRateLimit } from '@/lib/rate-limit'
import { LIMITS } from '@/lib/security/limits'
import { requestIp } from '@/lib/security/request'
import { tooManyRequestsMessage } from '@/lib/security/responses'
import { safeNext } from '@/lib/security/safe-next'
import { db } from '@/server/db/client'
import { invitations, memberships, parties, roleAssignments, users } from '@/server/db/schema'
import { appendAudit } from '@/server/services/audit'
import { recordPlatformEvent } from '@/server/services/platform-events'
import { hashInviteToken } from './invitations'
import { TENANT_COOKIE } from './jwt'
import { BCRYPT_COST, MIN_PASSWORD_LENGTH, revokeUserSessions } from './revoke'
import {
  clearSessionCookie,
  getRealSession,
  getSession,
  homePathFor,
  setSessionCookie,
  sharedCookieScope,
} from './session'

// ─── helpers ─────────────────────────────────────────────────────────────────

/** Translated auth error with a built-in bilingual fallback (auth.json is owned by UI). */
async function authMessage(key: string, en: string, zh: string): Promise<string> {
  try {
    const t = await getTranslations('auth')
    if (t.has(key)) return t(key)
    const locale = (await cookies()).get(LOCALE_COOKIE)?.value
    return locale === 'en' ? en : zh
  } catch {
    return en
  }
}

// A real bcrypt hash at the same cost as stored ones, so unknown emails (and accounts without a
// password) take as long as a wrong password: response time doesn't reveal whether an account exists.
let dummyHash: Promise<string> | null = null
function getDummyHash(): Promise<string> {
  dummyHash ??= bcrypt.hash('fe-trail-timing-equaliser', BCRYPT_COST)
  return dummyHash
}

const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email())

// ─── sign in / out ───────────────────────────────────────────────────────────

const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(200),
  next: z.string().max(500).nullish(),
})

export async function signInAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const parsed = signInSchema.safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
    next: formData.get('next'),
  })
  const invalid = () =>
    authMessage('errors.invalidCredentials', 'Email or password is incorrect.', '邮箱或密码不正确。')
  if (!parsed.success) return fail(await invalid())
  const { email, password, next } = parsed.data
  const persistent = formData.get('remember') === '1'

  // Failed attempts are counted per IP + email and per IP (shared across instances, see rate-limit.ts).
  const ip = await requestIp()
  const pairKey = `${ip}|${email}`
  const [pair, perIp] = await Promise.all([
    peekRateLimit(LIMITS.signInPair, pairKey),
    peekRateLimit(LIMITS.signInIp, ip),
  ])
  if (!pair.ok || !perIp.ok) {
    return fail(
      await authMessage(
        'errors.rateLimited',
        'Too many attempts. Please wait 15 minutes and try again.',
        '尝试次数过多，请 15 分钟后再试。',
      ),
    )
  }

  const [user] = await db
    .select({
      id: users.id,
      passwordHash: users.passwordHash,
      platformRole: users.platformRole,
      name: users.name,
      email: users.email,
      locale: users.locale,
    })
    .from(users)
    .where(eq(users.email, email))
    .limit(1)
  const good = await bcrypt.compare(password, user?.passwordHash ?? (await getDummyHash()))
  if (!user || !user.passwordHash || !good) {
    await Promise.all([rateLimit(LIMITS.signInPair, pairKey), rateLimit(LIMITS.signInIp, ip)])
    return fail(await invalid())
  }
  await resetRateLimit(LIMITS.signInPair, pairKey)

  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id))
  await setSessionCookie(user.id, { persistent })

  const [m] = await db
    .select({ tenantId: memberships.tenantId })
    .from(memberships)
    .where(eq(memberships.userId, user.id))
    .limit(1)
  await recordPlatformEvent({
    tenantId: m?.tenantId ?? null,
    actorUserId: user.id,
    type: 'login',
    summary: `${user.name} signed in`,
    data: { email: user.email },
  })

  const home =
    (await homePathFor({
      userId: user.id,
      email: user.email,
      name: user.name,
      locale: user.locale === 'en' ? 'en' : 'zh-CN',
      platformRole: user.platformRole === 'owner' || user.platformRole === 'partner' ? user.platformRole : null,
    })) ?? '/login?error=no_access'
  redirect(safeNext(next) ?? home)
}

/**
 * Sign out on this device. Prefer the form POST to /api/auth/signout (the user menu uses it):
 * a route handler can also clear a legacy host-only cookie next to the shared-domain one.
 */
export async function signOutAction(): Promise<void> {
  await clearSessionCookie()
  redirect('/login')
}

/**
 * Sign out of every device: bumps the user's session version (all existing tokens stop working),
 * then clears this browser's cookies. Acts on the real signed-in user, never a "view as" persona.
 */
export async function signOutEverywhereAction(): Promise<void> {
  const real = await getRealSession()
  if (real) {
    await revokeUserSessions(real.userId)
    await recordPlatformEvent({
      tenantId: null,
      actorUserId: real.userId,
      type: 'logout_everywhere',
      summary: `${real.name} signed out of all devices`,
      data: { email: real.email },
    })
  }
  await clearSessionCookie()
  redirect('/login')
}

// ─── accept invitation ───────────────────────────────────────────────────────

const acceptSchema = z.object({
  token: z.string().min(20).max(200),
  name: z.string().trim().min(1).max(120),
  password: z.string().min(MIN_PASSWORD_LENGTH).max(200),
})

export async function acceptInviteAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const parsed = acceptSchema.safeParse({
    token: formData.get('token'),
    name: formData.get('name'),
    password: formData.get('password'),
  })
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {}
    for (const issue of parsed.error.issues) {
      const k = String(issue.path[0] ?? '')
      if (k === 'password')
        fieldErrors.password = await authMessage(
          'errors.passwordTooShort',
          'Use at least 10 characters.',
          '密码至少 10 位。',
        )
      else if (k === 'name')
        fieldErrors.name = await authMessage('errors.nameRequired', 'Please enter your name.', '请填写姓名。')
    }
    return fail(
      await authMessage('errors.checkFields', 'Please check the highlighted fields.', '请检查标注的字段。'),
      fieldErrors,
    )
  }
  const { token, name, password } = parsed.data

  // Per IP: invitation tokens are 256-bit, but the existing-account branch checks a password.
  if (!(await rateLimit(LIMITS.inviteAcceptIp, await requestIp())).ok) return fail(await tooManyRequestsMessage())

  const [inv] = await db
    .select()
    .from(invitations)
    .where(eq(invitations.tokenHash, hashInviteToken(token)))
    .limit(1)
  if (!inv || inv.acceptedAt) {
    return fail(
      await authMessage(
        'errors.inviteInvalid',
        'This invitation link is invalid or has already been used.',
        '该邀请链接无效或已被使用。',
      ),
    )
  }
  if (inv.expiresAt.getTime() < Date.now()) {
    return fail(
      await authMessage(
        'errors.inviteExpired',
        'This invitation has expired. Ask the sender for a new one.',
        '该邀请已过期，请联系邀请人重新发送。',
      ),
    )
  }

  const [existing] = await db.select().from(users).where(eq(users.email, inv.email)).limit(1)
  if (existing?.passwordHash && !(await bcrypt.compare(password, existing.passwordHash))) {
    return fail(
      await authMessage(
        'errors.accountExists',
        'An account with this email already exists. Enter your existing password to accept.',
        '该邮箱已有账户，请输入原密码以接受邀请。',
      ),
    )
  }
  const passwordHash = existing?.passwordHash ? null : await bcrypt.hash(password, BCRYPT_COST)

  // External invitations never grant org-wide scope: pin them to their party.
  let scopeType = inv.scopeType
  let scopeId = inv.scopeId
  if (inv.kind !== 'internal' && scopeType === 'org' && inv.partyId) {
    scopeType = 'party'
    scopeId = inv.partyId
  }

  const result = await db.transaction(async (tx) => {
    const claimed = await tx
      .update(invitations)
      .set({ acceptedAt: new Date() })
      .where(and(eq(invitations.id, inv.id), isNull(invitations.acceptedAt)))
      .returning({ id: invitations.id })
    if (!claimed.length) return null

    let userId: string
    if (existing) {
      userId = existing.id
      if (passwordHash)
        await tx
          .update(users)
          .set({ passwordHash, name: existing.name || name })
          .where(eq(users.id, userId))
    } else {
      const [u] = await tx
        .insert(users)
        .values({ email: inv.email, name, passwordHash: passwordHash!, locale: inv.locale })
        .returning({ id: users.id })
      userId = u!.id
    }

    await tx
      .insert(memberships)
      .values({ tenantId: inv.tenantId, userId, partyId: inv.partyId, kind: inv.kind, status: 'active' })
      .onConflictDoNothing()
    await tx.insert(roleAssignments).values({
      tenantId: inv.tenantId,
      userId,
      role: inv.role,
      scopeType,
      scopeId,
      grantedBy: inv.invitedBy,
    })
    if (inv.partyId) {
      await tx
        .update(parties)
        .set({ status: 'onboarding' })
        .where(and(eq(parties.id, inv.partyId), eq(parties.tenantId, inv.tenantId), eq(parties.status, 'invited')))
    }
    await appendAudit(
      {
        tenantId: inv.tenantId,
        actorUserId: userId,
        action: 'invitation.accepted',
        entityType: 'invitation',
        entityId: inv.id,
        data: { email: inv.email, role: inv.role, scopeType, scopeId, kind: inv.kind, partyId: inv.partyId },
      },
      tx,
    )
    return { userId }
  })
  if (!result) {
    return fail(
      await authMessage(
        'errors.inviteInvalid',
        'This invitation link is invalid or has already been used.',
        '该邀请链接无效或已被使用。',
      ),
    )
  }

  await recordPlatformEvent({
    tenantId: inv.tenantId,
    actorUserId: result.userId,
    type: 'invitation_accepted',
    summary: `${name} accepted an invitation (${inv.role})`,
    data: { email: inv.email, kind: inv.kind },
  })
  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, result.userId))
  await setSessionCookie(result.userId)
  ;(await cookies()).set(TENANT_COOKIE, inv.tenantId, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
    ...(await sharedCookieScope()),
  })
  redirect(inv.kind === 'internal' ? '/console' : '/portal')
}

// ─── locale ──────────────────────────────────────────────────────────────────

export async function setLocaleAction(locale: string): Promise<ActionResult> {
  if (!isLocale(locale)) return fail('invalid locale')
  ;(await cookies()).set(LOCALE_COOKIE, locale, { path: '/', sameSite: 'lax', maxAge: 60 * 60 * 24 * 365 })
  const s = await getSession()
  if (s) await db.update(users).set({ locale }).where(eq(users.id, s.userId))
  revalidatePath('/', 'layout')
  return ok()
}
