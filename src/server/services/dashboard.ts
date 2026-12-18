/** Console home dashboard — KPIs, onboarding checklist, activity. Read-only. */
import { and, count, desc, eq, gte, inArray } from 'drizzle-orm'
import { db } from '@/server/db/client'
import {
  auditEvents,
  brandThemes,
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

export async function getDashboard(tenantId: string): Promise<DashboardData> {
  const since = new Date(Date.now() - 30 * 86_400_000)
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
        .limit(8),
    ])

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
  const daysLeft = trialEndsAt ? Math.max(0, Math.ceil((trialEndsAt.getTime() - Date.now()) / 86_400_000)) : null

  return {
    products: productsN,
    passportsByState,
    passportsTotal,
    suppliers,
    tasks: { open: taskBy('open'), submitted: taskBy('submitted') },
    scans30d: Number(scanCount?.n ?? 0),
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
