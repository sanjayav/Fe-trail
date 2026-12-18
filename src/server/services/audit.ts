/**
 * Tamper-evident audit trail: one SHA-256 hash chain per tenant.
 *
 *   hash = sha256(prevHash + JCS({ tenantId, actorUserId, action, entityType, entityId, data, createdAt }))
 *
 * Appends are serialised per tenant with `pg_advisory_xact_lock(hashtext(tenantId))`
 * inside a transaction, so concurrent writers can never fork the chain.
 *
 * Pure server code — no `next/*`, no `server-only` import here (the seed runs it under tsx).
 */
import { and, asc, desc, eq, gt, isNull, sql } from 'drizzle-orm'
import { db, type Db } from '@/server/db/client'
import { auditEvents, users } from '@/server/db/schema'
import type { AuditAction } from '@/domain/audit-actions'
import { canonicalize, sha256Hex } from '@/server/trust/sign'

export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
export type DbOrTx = Db | Tx

export const GENESIS_HASH = '0'.repeat(64)

export interface AuditInput {
  tenantId: string | null
  actorUserId?: string | null
  /** one of `AUDIT_ACTIONS`; add new actions there (with en + zh-CN labels) */
  action: AuditAction
  entityType: string
  entityId?: string | null
  data?: Record<string, unknown> | null
  /** Override the timestamp (seed back-dating only). Defaults to now. */
  createdAt?: Date
  /** Run inside the caller's transaction (alternative to the 2nd argument). */
  tx?: DbOrTx
}

/** JSON round-trip so the hashed form equals what jsonb gives back (Dates → ISO strings, undefined dropped). */
function normaliseData(data: Record<string, unknown> | null | undefined): Record<string, unknown> | null {
  if (data == null) return null
  return JSON.parse(JSON.stringify(data)) as Record<string, unknown>
}

export function computeAuditHash(
  prevHash: string,
  row: {
    tenantId: string | null
    actorUserId: string | null
    action: string
    entityType: string
    entityId: string | null
    data: Record<string, unknown> | null
    createdAt: Date
  },
): string {
  return sha256Hex(
    prevHash +
      canonicalize({
        tenantId: row.tenantId,
        actorUserId: row.actorUserId,
        action: row.action,
        entityType: row.entityType,
        entityId: row.entityId,
        data: row.data,
        createdAt: row.createdAt.toISOString(),
      }),
  )
}

const lockKey = (tenantId: string | null) => tenantId ?? 'platform'
const tenantFilter = (tenantId: string | null) =>
  tenantId ? eq(auditEvents.tenantId, tenantId) : isNull(auditEvents.tenantId)

async function appendWithin(tx: DbOrTx, input: AuditInput): Promise<{ id: number; hash: string }> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${lockKey(input.tenantId)}))`)
  const [last] = await tx
    .select({ hash: auditEvents.hash })
    .from(auditEvents)
    .where(tenantFilter(input.tenantId))
    .orderBy(desc(auditEvents.id))
    .limit(1)
  const prevHash = last?.hash ?? GENESIS_HASH
  // Postgres keeps microseconds, JS only milliseconds — a JS Date round-trips exactly.
  const createdAt = input.createdAt ?? new Date()
  const row = {
    tenantId: input.tenantId,
    actorUserId: input.actorUserId ?? null,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId ?? null,
    data: normaliseData(input.data),
    createdAt,
  }
  const hash = computeAuditHash(prevHash, row)
  const [inserted] = await tx
    .insert(auditEvents)
    .values({ ...row, prevHash, hash })
    .returning({ id: auditEvents.id })
  return { id: inserted!.id, hash }
}

// ─── "View as" attribution ───────────────────────────────────────────────────
/** Who is really acting while a sample persona is being viewed as. */
export interface ActingAs {
  realUserId: string
  personaUserId: string
}
type AuditContextProvider = () => Promise<ActingAs | null>
let auditContextProvider: AuditContextProvider | null = null

/**
 * Registered by session.ts (this module stays free of next/*). Returns the active perspective for
 * the current request, or null outside one.
 */
export function setAuditContextProvider(fn: AuditContextProvider | null): void {
  auditContextProvider = fn
}

/**
 * `data` with `actingAs` added when the row is written during a "view as" perspective. Part of
 * the hashed data, so the chain format is unchanged and the attribution is tamper-evident.
 */
export function withActingAs(
  data: Record<string, unknown> | null | undefined,
  actingAs: ActingAs | null,
): Record<string, unknown> | null {
  if (!actingAs) return data ?? null
  return { ...(data ?? {}), actingAs: { realUserId: actingAs.realUserId, personaUserId: actingAs.personaUserId } }
}

async function currentActingAs(): Promise<ActingAs | null> {
  if (!auditContextProvider) return null
  try {
    return await auditContextProvider()
  } catch {
    return null
  }
}

/**
 * Append one audit event. Pass `tx` when already inside a transaction so the
 * audit row commits (or rolls back) with the change it describes.
 */
export async function appendAudit(input: AuditInput, tx?: DbOrTx): Promise<{ id: number; hash: string }> {
  const actingAs = await currentActingAs()
  const row = actingAs ? { ...input, data: withActingAs(input.data, actingAs) } : input
  const within = tx ?? input.tx
  if (within) return appendWithin(within, row)
  return db.transaction((t) => appendWithin(t, row))
}

export type AuditChainStatus =
  | { ok: true; count: number; lastHash: string; lastAt: Date | null }
  | { ok: false; count: number; brokenAtId: number; reason: 'prev_hash_mismatch' | 'hash_mismatch'; brokenAt: Date }

/** Recompute the whole chain for a tenant (or the platform chain when tenantId is null). */
export async function verifyAuditChain(tenantId: string | null): Promise<AuditChainStatus> {
  let prev = GENESIS_HASH
  let lastId = 0
  let count = 0
  let lastAt: Date | null = null
  const BATCH = 1000
  for (;;) {
    const rows = await db
      .select()
      .from(auditEvents)
      .where(and(tenantFilter(tenantId), gt(auditEvents.id, lastId)))
      .orderBy(asc(auditEvents.id))
      .limit(BATCH)
    for (const r of rows) {
      if (r.prevHash !== prev) {
        return { ok: false, count, brokenAtId: r.id, reason: 'prev_hash_mismatch', brokenAt: r.createdAt }
      }
      const expected = computeAuditHash(prev, {
        tenantId: r.tenantId,
        actorUserId: r.actorUserId,
        action: r.action,
        entityType: r.entityType,
        entityId: r.entityId,
        data: r.data ?? null,
        createdAt: r.createdAt,
      })
      if (expected !== r.hash) {
        return { ok: false, count, brokenAtId: r.id, reason: 'hash_mismatch', brokenAt: r.createdAt }
      }
      prev = r.hash
      lastId = r.id
      lastAt = r.createdAt
      count++
    }
    if (rows.length < BATCH) break
  }
  return { ok: true, count, lastHash: prev, lastAt }
}

// ─── Reads for /console/audit ────────────────────────────────────────────────

export interface AuditListFilter {
  action?: string
  entityType?: string
  limit?: number
}

export async function listAuditEvents(tenantId: string, filter: AuditListFilter = {}) {
  const conds = [eq(auditEvents.tenantId, tenantId)]
  if (filter.action) conds.push(eq(auditEvents.action, filter.action))
  if (filter.entityType) conds.push(eq(auditEvents.entityType, filter.entityType))
  return db
    .select({
      id: auditEvents.id,
      action: auditEvents.action,
      entityType: auditEvents.entityType,
      entityId: auditEvents.entityId,
      data: auditEvents.data,
      hash: auditEvents.hash,
      prevHash: auditEvents.prevHash,
      createdAt: auditEvents.createdAt,
      actorUserId: auditEvents.actorUserId,
      actorName: users.name,
      actorEmail: users.email,
    })
    .from(auditEvents)
    .leftJoin(users, eq(users.id, auditEvents.actorUserId))
    .where(and(...conds))
    .orderBy(desc(auditEvents.id))
    .limit(Math.min(Math.max(filter.limit ?? 200, 1), 1000))
}

/** Distinct actions / entity types (with counts) for the filter bar. */
export async function auditFacets(tenantId: string) {
  const [actions, entities, totals] = await Promise.all([
    db
      .select({ value: auditEvents.action, count: sql<number>`count(*)::int` })
      .from(auditEvents)
      .where(eq(auditEvents.tenantId, tenantId))
      .groupBy(auditEvents.action)
      .orderBy(auditEvents.action),
    db
      .select({ value: auditEvents.entityType, count: sql<number>`count(*)::int` })
      .from(auditEvents)
      .where(eq(auditEvents.tenantId, tenantId))
      .groupBy(auditEvents.entityType)
      .orderBy(auditEvents.entityType),
    db
      .select({
        total: sql<number>`count(*)::int`,
        actors: sql<number>`count(distinct ${auditEvents.actorUserId})::int`,
        last24h: sql<number>`count(*) filter (where ${auditEvents.createdAt} > now() - interval '24 hours')::int`,
      })
      .from(auditEvents)
      .where(eq(auditEvents.tenantId, tenantId)),
  ])
  return { actions, entities, totals: totals[0] ?? { total: 0, actors: 0, last24h: 0 } }
}
