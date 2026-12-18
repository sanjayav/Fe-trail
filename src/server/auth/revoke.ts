/**
 * Session revocation (NOT a 'use server' module: these helpers take trusted ids).
 *
 * Every session JWT carries the user's `session_version` as `sv`; session.ts rejects a token
 * whose `sv` no longer matches. Bumping the column therefore signs the user out everywhere on
 * their next request. Call it on a password change, when a user loses their last membership,
 * and for "sign out of all devices" (signOutEverywhereAction in actions.ts).
 */
import bcrypt from 'bcryptjs'
import { and, eq, sql } from 'drizzle-orm'
import { db } from '@/server/db/client'
import { memberships, users } from '@/server/db/schema'
import type { DbOrTx } from '@/server/services/audit'

export const BCRYPT_COST = 12
export const MIN_PASSWORD_LENGTH = 10

/** Invalidate every existing session of the user. Returns the new version. */
export async function revokeUserSessions(userId: string, tx?: DbOrTx): Promise<number | null> {
  const [row] = await (tx ?? db)
    .update(users)
    .set({ sessionVersion: sql`${users.sessionVersion} + 1` })
    .where(eq(users.id, userId))
    .returning({ sv: users.sessionVersion })
  return row?.sv ?? null
}

/** Set a new password (bcrypt, cost 12) and sign the user out everywhere. */
export async function setUserPassword(userId: string, password: string, tx?: DbOrTx): Promise<void> {
  if (password.length < MIN_PASSWORD_LENGTH) throw new Error('password_too_short')
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST)
  await (tx ?? db)
    .update(users)
    .set({ passwordHash, sessionVersion: sql`${users.sessionVersion} + 1` })
    .where(eq(users.id, userId))
}

/**
 * After a membership is removed or deactivated: when the user has no active membership left
 * (and is not platform staff), revoke their sessions. Returns true when it did.
 */
export async function revokeIfNoAccessLeft(userId: string, tx?: DbOrTx): Promise<boolean> {
  const q = tx ?? db
  const [active] = await q
    .select({ id: memberships.id })
    .from(memberships)
    .where(and(eq(memberships.userId, userId), eq(memberships.status, 'active')))
    .limit(1)
  if (active) return false
  const [u] = await q.select({ role: users.platformRole }).from(users).where(eq(users.id, userId)).limit(1)
  if (!u || u.role) return false
  await revokeUserSessions(userId, tx)
  return true
}
