/**
 * Rate limiter against a real Postgres (the atomic upsert). Skipped unless DATABASE_URL is set:
 *   pnpm exec vitest run tests/security-db.test.ts   (with DATABASE_URL exported)
 * Uses its own bucket and deletes its rows afterwards.
 */
import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

const hasDb = Boolean(process.env.DATABASE_URL)

describe.skipIf(!hasDb)('rate limiter (database)', () => {
  const rule = { bucket: `test:${randomUUID()}`, limit: 3, windowSec: 60 }

  afterAll(async () => {
    const { db } = await import('@/server/db/client')
    const { sql } = await import('drizzle-orm')
    await db.execute(sql`delete from rate_limits where key like ${rule.bucket + ':%'}`)
  })

  it('counts concurrent hits atomically and blocks past the limit', async () => {
    const { peekRateLimit, rateLimit, resetRateLimit } = await import('@/lib/rate-limit')
    const now = Date.now()
    const results = await Promise.all(Array.from({ length: 5 }, () => rateLimit(rule, 'client', now)))
    const counts = results.map((r) => r.count).sort((a, b) => a - b)
    expect(counts).toEqual([1, 2, 3, 4, 5])
    expect(results.filter((r) => r.ok)).toHaveLength(3)
    expect((await peekRateLimit(rule, 'client', now)).ok).toBe(false)

    // A new window starts from one again.
    expect((await rateLimit(rule, 'client', now + 60_000)).count).toBe(1)

    await resetRateLimit(rule, 'client')
    expect((await peekRateLimit(rule, 'client', now + 60_000)).count).toBe(0)
  })
})
