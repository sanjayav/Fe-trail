/** Console home dashboard — KPIs + 30-day series, readiness, supply chain, checklist, activity. Read-only. */
import { and, asc, count, desc, eq, gte, inArray, lt, sql } from 'drizzle-orm'
import { db } from '@/server/db/client'
import {
  auditEvents,
  brandThemes,
  dataPoints,
  parties,
  passportScans,
  passports,
  processMaps,
  products,
  tasks,
  tenants,
  users,
  type PassportState,
} from '@/server/db/schema'

export interface DashboardData {
  products: number
  passportsByState: Record<PassportState, number>
  passportsTotal: number
  suppliers: { active: number; onboarding: number; invited: number }
  tasks: { open: number; submitted: number }
  scans30d: number
  /** scans in the 30 days before that, for the delta */
  scansPrev30d: number
  /** 30 daily buckets, oldest first */
  series: {
    scans: number[]
    /** cumulative passports in existence at the end of each day */
    passports: number[]
    /** cumulative supplier parties */
    suppliers: number[]
    /** tasks created per day */
    tasks: number[]
  }
  /** verification mix of the current (non-superseded) data points */
  verification: { verified: number; selfDeclared: number; unverified: number; total: number }
  /** a slice of the real supply chain for the mini map (tier 2 → tier 1 → mill → passport) */
  chain: {
    tier2: { id: string; name: string; nameZh: string | null; country: string }[]
    tier1: { id: string; name: string; nameZh: string | null; country: string }[]
    passport: { id: string; upi: string } | null
    mill: { country: string; city: string | null }
  }
  checklist: {
    key: 'company' | 'brand' | 'product' | 'process' | 'suppliers' | 'passport'
    done: boolean
    href: string
  }[]
  activity: {
    id: number
    action: string
    entityType: string
    entityId: string | null
    actorName: string | null
    createdAt: Date
  }[]
  trial: {
    plan: 'trial' | 'full'
    trialEndsAt: Date | null
    daysLeft: number | null
    limits: { products: number; passports: number; suppliers: number } | null
    usage: { products: number; passports: number; suppliers: number }
  }
}

const STATES: PassportState[] = ['draft', 'in_review', 'approved', 'published', 'suspended', 'revoked']
const DAY = 86_400_000
const DAYS = 30

/** Index (0 = oldest) of the 30-day bucket a timestamp falls in, or -1 when outside. */
function bucket(at: Date, start: number): number {
  const i = Math.floor((at.getTime() - start) / DAY)
  return i >= 0 && i < DAYS ? i : -1
}

function cumulative(dates: Date[], start: number): number[] {
  const out = Array.from({ length: DAYS }, () => 0)
  let before = 0
  for (const d of dates) {
    const i = bucket(d, start)
    if (i === -1) {
      if (d.getTime() < start) before++
      continue
    }
    out[i] = (out[i] ?? 0) + 1
  }
  let run = before
  return out.map((n) => (run += n))
}

function perDay(dates: Date[], start: number): number[] {
  const out = Array.from({ length: DAYS }, () => 0)
  for (const d of dates) {
    const i = bucket(d, start)
    if (i !== -1) out[i] = (out[i] ?? 0) + 1
  }
  return out
}

export async function getDashboard(tenantId: string): Promise<DashboardData> {
  const now = Date.now()
  // Buckets end at "now" so today's activity lands in the last point.
  const start = now - DAYS * DAY
  const since = new Date(start)
  const prevSince = new Date(start - DAYS * DAY)
  const [[tenant], [productCount], stateRows, partyRows, taskRows, [scanCount], [brand], [mapCount], activity] =
    await Promise.all([
      db.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1),
      db.select({ n: count() }).from(products).where(eq(products.tenantId, tenantId)),
      db
        .select({ state: passports.state, n: count() })
        .from(passports)
        .where(eq(passports.tenantId, tenantId))
        .groupBy(passports.state),
      db
        .select({ status: parties.status, n: count() })
        .from(parties)
        .where(and(eq(parties.tenantId, tenantId), eq(parties.kind, 'supplier')))
        .groupBy(parties.status),
      db
        .select({ status: tasks.status, n: count() })
        .from(tasks)
        .where(and(eq(tasks.tenantId, tenantId), inArray(tasks.status, ['open', 'submitted'])))
        .groupBy(tasks.status),
      db
        .select({ n: count() })
        .from(passportScans)
        .where(and(eq(passportScans.tenantId, tenantId), gte(passportScans.createdAt, since))),
      db.select().from(brandThemes).where(eq(brandThemes.tenantId, tenantId)).limit(1),
      db.select({ n: count() }).from(processMaps).where(eq(processMaps.tenantId, tenantId)),
      db
        .select({
          id: auditEvents.id,
          action: auditEvents.action,
          entityType: auditEvents.entityType,
          entityId: auditEvents.entityId,
          actorName: users.name,
          createdAt: auditEvents.createdAt,
        })
        .from(auditEvents)
        .leftJoin(users, eq(users.id, auditEvents.actorUserId))
        .where(eq(auditEvents.tenantId, tenantId))
        .orderBy(desc(auditEvents.id))
        .limit(7),
    ])

  const [scanRows, [prevScans], passportDates, supplierRows, taskDates, verRows, latestPassport] = await Promise.all([
    db
      .select({ at: passportScans.createdAt })
      .from(passportScans)
      .where(and(eq(passportScans.tenantId, tenantId), gte(passportScans.createdAt, since))),
    db
      .select({ n: count() })
      .from(passportScans)
      .where(
        and(
          eq(passportScans.tenantId, tenantId),
          gte(passportScans.createdAt, prevSince),
          lt(passportScans.createdAt, since),
        ),
      ),
    db.select({ at: passports.createdAt }).from(passports).where(eq(passports.tenantId, tenantId)),
    db
      .select({
        id: parties.id,
        name: parties.name,
        nameZh: parties.nameZh,
        country: parties.country,
        tier: parties.tier,
        status: parties.status,
        at: parties.createdAt,
      })
      .from(parties)
      .where(and(eq(parties.tenantId, tenantId), eq(parties.kind, 'supplier')))
      .orderBy(asc(parties.tier), asc(parties.createdAt)),
    db
      .select({ at: tasks.createdAt })
      .from(tasks)
      .where(and(eq(tasks.tenantId, tenantId), gte(tasks.createdAt, since))),
    // current rows only: nothing supersedes them
    db
      .select({ v: dataPoints.verification, n: count() })
      .from(dataPoints)
      .where(
        and(
          eq(dataPoints.tenantId, tenantId),
          sql`not exists (select 1 from ${dataPoints} d2 where d2.supersedes_id = ${dataPoints.id} and d2.tenant_id = ${tenantId})`,
        ),
      )
      .groupBy(dataPoints.verification),
    db
      .select({ id: passports.id, upi: passports.upi })
      .from(passports)
      .where(and(eq(passports.tenantId, tenantId), eq(passports.state, 'published')))
      .orderBy(desc(passports.publishedAt))
      .limit(1),
  ])

  const verBy = (keys: string[]) => verRows.filter((r) => keys.includes(r.v)).reduce((a, r) => a + Number(r.n), 0)
  const verification = {
    verified: verBy(['reviewed', 'third_party_verified']),
    selfDeclared: verBy(['self_declared']),
    unverified: verBy(['unverified']),
    total: verBy(['reviewed', 'third_party_verified', 'self_declared', 'unverified']),
  }
  const pickParty = (p: (typeof supplierRows)[number]) => ({
    id: p.id,
    name: p.name,
    nameZh: p.nameZh,
    country: p.country,
  })
  const chain = {
    tier1: supplierRows
      .filter((p) => p.tier <= 1 && p.status !== 'suspended')
      .slice(0, 3)
      .map(pickParty),
    tier2: supplierRows
      .filter((p) => p.tier >= 2 && p.status !== 'suspended')
      .slice(0, 2)
      .map(pickParty),
    passport: latestPassport[0] ?? null,
    mill: { country: tenant?.country ?? 'CN', city: tenant?.city ?? null },
  }

  const passportsByState = Object.fromEntries(STATES.map((s) => [s, 0])) as Record<PassportState, number>
  for (const r of stateRows) passportsByState[r.state] = Number(r.n)
  const passportsTotal = Object.values(passportsByState).reduce((a, b) => a + b, 0)

  const partyBy = (s: string) => Number(partyRows.find((r) => r.status === s)?.n ?? 0)
  const suppliers = { active: partyBy('active'), onboarding: partyBy('onboarding'), invited: partyBy('invited') }
  const supplierTotal = partyRows.reduce((a, r) => a + Number(r.n), 0)
  const taskBy = (s: string) => Number(taskRows.find((r) => r.status === s)?.n ?? 0)

  // Brand counts as done once someone saved it, or uploaded a logo / cover / tagline.
  const brandDone =
    !!brand && (brand.updatedBy !== null || brand.logoFileId !== null || brand.coverFileId !== null || !!brand.tagline)

  const productsN = Number(productCount?.n ?? 0)
  const checklist: DashboardData['checklist'] = [
    { key: 'company', done: !!tenant?.uscc && !!(tenant.address || tenant.city), href: '/console/organisation' },
    { key: 'brand', done: brandDone, href: '/console/brand' },
    { key: 'product', done: productsN > 0, href: '/console/products' },
    { key: 'process', done: Number(mapCount?.n ?? 0) > 0, href: '/console/products' },
    { key: 'suppliers', done: supplierTotal > 0, href: '/console/suppliers' },
    { key: 'passport', done: passportsByState.published > 0, href: '/console/passports/new' },
  ]

  const trialEndsAt = tenant?.trialEndsAt ?? null
  const daysLeft = trialEndsAt ? Math.max(0, Math.ceil((trialEndsAt.getTime() - now) / DAY)) : null

  return {
    products: productsN,
    passportsByState,
    passportsTotal,
    suppliers,
    tasks: { open: taskBy('open'), submitted: taskBy('submitted') },
    scans30d: Number(scanCount?.n ?? 0),
    scansPrev30d: Number(prevScans?.n ?? 0),
    series: {
      scans: perDay(
        scanRows.map((r) => r.at),
        start,
      ),
      passports: cumulative(
        passportDates.map((r) => r.at),
        start,
      ),
      suppliers: cumulative(
        supplierRows.map((r) => r.at),
        start,
      ),
      tasks: perDay(
        taskDates.map((r) => r.at),
        start,
      ),
    },
    verification,
    chain,
    checklist,
    activity: activity.map((a) => ({ ...a })),
    trial: {
      plan: tenant?.plan ?? 'trial',
      trialEndsAt,
      daysLeft,
      limits: tenant?.limits ?? null,
      usage: { products: productsN, passports: passportsTotal, suppliers: supplierTotal },
    },
  }
}
