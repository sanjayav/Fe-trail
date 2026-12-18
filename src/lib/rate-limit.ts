/**
 * Rate limiting that holds across serverless instances: one Postgres row per key
 * (`rate_limits`), fixed windows, updated with a single atomic
 * `INSERT … ON CONFLICT … DO UPDATE … RETURNING`.
 *
 *   const r = await rateLimit(LIMITS.search, ctx.userId)
 *   if (!r.ok) return tooManyRequests(r)
 *
 * - Keys are `<bucket>:<sha256(id)>`: no raw emails or IPs are stored.
 * - On a database error the limiter FAILS OPEN (allows the request) and logs a warning:
 *   an outage of this table must never lock everyone out of signing in.
 * - Expired rows are deleted opportunistically (about 1 call in 50).
 *
 * Pure server code (no `next/*`) so services and route handlers can share it.
 */
import { createHash } from 'node:crypto'
import { sql } from 'drizzle-orm'
import { db } from '@/server/db/client'

export interface RateLimitRule {
  /** namespace, e.g. `signin:ip` */
  bucket: string
  /** hits allowed per window */
  limit: number
  windowSec: number
}

export interface RateLimitResult {
  ok: boolean
  /** hits counted in the current window (including this one, for `rateLimit`) */
  count: number
  remaining: number
  resetAt: Date
  retryAfterSec: number
}

/** Start of the fixed window containing `nowMs`. */
export function windowStartFor(nowMs: number, windowSec: number): number {
  const w = windowSec * 1000
  return Math.floor(nowMs / w) * w
}

/** Pure outcome of `count` hits in the window that started at `windowStartMs`. */
export function evaluateWindow(
  rule: Pick<RateLimitRule, 'limit' | 'windowSec'>,
  count: number,
  windowStartMs: number,
  nowMs: number,
): RateLimitResult {
  const resetMs = windowStartMs + rule.windowSec * 1000
  return {
    ok: count <= rule.limit,
    count,
    remaining: Math.max(0, rule.limit - count),
    resetAt: new Date(resetMs),
    retryAfterSec: Math.max(1, Math.ceil((resetMs - nowMs) / 1000)),
  }
}

export function rateLimitKey(bucket: string, id: string): string {
  return `${bucket}:${createHash('sha256').update(id.toLowerCase()).digest('hex').slice(0, 40)}`
}

function allowOpen(rule: RateLimitRule, nowMs: number, err: unknown): RateLimitResult {
  console.warn(`[rate-limit] ${rule.bucket}: failing open (${err instanceof Error ? err.message : 'error'})`)
  return evaluateWindow(rule, 0, windowStartFor(nowMs, rule.windowSec), nowMs)
}

type CountRow = { count: number | string; window_start: Date | string }

function maybeCleanup(): void {
  if (Math.random() >= 0.02) return
  db.execute(sql`delete from rate_limits where expires_at < now()`).catch(() => {})
}

/** Count one hit for `id` and say whether it is within the limit. */
export async function rateLimit(rule: RateLimitRule, id: string, nowMs: number = Date.now()): Promise<RateLimitResult> {
  const start = windowStartFor(nowMs, rule.windowSec)
  const windowStart = new Date(start)
  const expiresAt = new Date(start + rule.windowSec * 1000)
  const key = rateLimitKey(rule.bucket, id)
  try {
    const rows = (await db.execute(sql`
      insert into rate_limits (key, window_start, count, expires_at)
      values (${key}, ${windowStart.toISOString()}::timestamptz, 1, ${expiresAt.toISOString()}::timestamptz)
      on conflict (key) do update set
        count = case when rate_limits.window_start >= excluded.window_start then rate_limits.count + 1 else 1 end,
        window_start = greatest(rate_limits.window_start, excluded.window_start),
        expires_at = greatest(rate_limits.expires_at, excluded.expires_at)
      returning count, window_start
    `)) as unknown as CountRow[]
    maybeCleanup()
    const row = rows[0]
    if (!row) return allowOpen(rule, nowMs, new Error('no row'))
    return evaluateWindow(rule, Number(row.count), new Date(row.window_start).getTime(), nowMs)
  } catch (err) {
    return allowOpen(rule, nowMs, err)
  }
}

/** Hits already counted for `id` in the current window, without counting a new one. */
export async function peekRateLimit(
  rule: RateLimitRule,
  id: string,
  nowMs: number = Date.now(),
): Promise<RateLimitResult> {
  const start = windowStartFor(nowMs, rule.windowSec)
  const key = rateLimitKey(rule.bucket, id)
  try {
    const rows = (await db.execute(
      sql`select count, window_start from rate_limits where key = ${key} and window_start >= ${new Date(start).toISOString()}::timestamptz`,
    )) as unknown as CountRow[]
    const count = rows[0] ? Number(rows[0].count) : 0
    // `blocked` once the limit is used up: the next hit would exceed it.
    const r = evaluateWindow(rule, count, start, nowMs)
    return { ...r, ok: count < rule.limit }
  } catch (err) {
    return allowOpen(rule, nowMs, err)
  }
}

/** Forget `id`'s hits (e.g. after a successful sign-in). */
export async function resetRateLimit(rule: RateLimitRule, id: string): Promise<void> {
  try {
    await db.execute(sql`delete from rate_limits where key = ${rateLimitKey(rule.bucket, id)}`)
  } catch (err) {
    console.warn(`[rate-limit] ${rule.bucket}: reset failed (${err instanceof Error ? err.message : 'error'})`)
  }
}
