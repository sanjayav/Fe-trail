/**
 * Guide service — data for the command palette and guided tours.
 *
 *  - `guideContext(ctx)`: which surface the user is on, the nav keys they may
 *    open (same map the shell uses), the quick actions they may run and a few
 *    sample ids from their own tenant so tours can open real pages.
 *  - `searchWorkspace(ctx, q)`: tenant-scoped, permission-aware search over
 *    passports (UPI, heat, coil), trace units, products, suppliers, members and
 *    tasks. Every query filters by `ctx.tenantId`; each group is limited.
 *
 * Read-only: no mutations, so no audit entries.
 */
import 'server-only'
import { and, desc, eq, ilike, inArray, or, sql, type SQL } from 'drizzle-orm'
import { consoleNavAllowed, portalNavAllowed } from '@/components/shell/nav-access'
import type { Permission } from '@/domain/roles'
import { pick } from '@/lib/i18n-text'
import { can, scopedProductIds } from '@/server/auth/rbac'
import type { TenantCtx } from '@/server/auth/session'
import { db } from '@/server/db/client'
import { memberships, parties, passports, products, tasks, traceUnits, users } from '@/server/db/schema'

export type GuideSurface = 'console' | 'portal'

export type QuickActionKey = 'newPassport' | 'inviteSupplier' | 'newRequest' | 'runCopilot' | 'inviteMember'

export interface GuideContext {
  surface: GuideSurface
  userId: string
  tenantId: string
  /** nav item keys the user may open (mirrors the shell sidebar) */
  allowed: string[]
  actions: QuickActionKey[]
  samples: { productId: string | null; passportId: string | null; supplierId: string | null; taskId: string | null }
}

export type SearchKind = 'passport' | 'unit' | 'product' | 'supplier' | 'member' | 'task'

export interface SearchHit {
  kind: SearchKind
  id: string
  title: string
  subtitle: string | null
  /** identifier rendered in mono (UPI, heat / coil code, USCC, email…) */
  code: string | null
  href: string
}

export const surfaceOf = (ctx: TenantCtx): GuideSurface => (ctx.membership.kind === 'internal' ? 'console' : 'portal')

const PRODUCT_READ: Permission[] = [
  'product.manage',
  'process.edit',
  'passport.create',
  'passport.approve',
  'passport.publish',
  'compliance.view',
  'data.review',
  'production.record',
]

/** Products the user may see anywhere in the console: 'all' or a list of ids. */
function visibleProducts(ctx: TenantCtx): 'all' | string[] {
  const ids = new Set<string>()
  for (const p of PRODUCT_READ) {
    const s = scopedProductIds(ctx, p)
    if (s === 'all') return 'all'
    for (const id of s) ids.add(id)
  }
  return [...ids]
}

function productFilter(
  ctx: TenantCtx,
  column: typeof products.id | typeof passports.productId | typeof traceUnits.productId,
): SQL | undefined {
  const scope = visibleProducts(ctx)
  if (scope === 'all') return undefined
  if (!scope.length) return sql`false`
  return inArray(column, scope)
}

export async function guideContext(ctx: TenantCtx): Promise<GuideContext> {
  const surface = surfaceOf(ctx)
  const allowed = surface === 'console' ? consoleNavAllowed(ctx) : portalNavAllowed(ctx)
  const actions: QuickActionKey[] = []
  if (surface === 'console') {
    if (can(ctx, 'passport.create')) actions.push('newPassport')
    if (can(ctx, 'supplier.invite')) actions.push('inviteSupplier')
    if (can(ctx, 'task.assign')) actions.push('newRequest')
    if (can(ctx, 'compliance.view')) actions.push('runCopilot')
    if (can(ctx, 'team.manage')) actions.push('inviteMember')
  } else {
    if (can(ctx, 'supplier.invite')) actions.push('inviteSupplier')
    if (can(ctx, 'team.manage')) actions.push('inviteMember')
  }

  const samples: GuideContext['samples'] = { productId: null, passportId: null, supplierId: null, taskId: null }
  if (surface === 'console') {
    const [product, passport, supplier, task] = await Promise.all([
      db
        .select({ id: products.id })
        .from(products)
        .where(and(eq(products.tenantId, ctx.tenantId), productFilter(ctx, products.id)))
        .orderBy(products.createdAt)
        .limit(1),
      db
        .select({ id: passports.id })
        .from(passports)
        .where(and(eq(passports.tenantId, ctx.tenantId), productFilter(ctx, passports.productId)))
        // published first, then the most recent
        .orderBy(sql`case when ${passports.state} = 'published' then 0 else 1 end`, desc(passports.updatedAt))
        .limit(1),
      db
        .select({ id: parties.id })
        .from(parties)
        .where(and(eq(parties.tenantId, ctx.tenantId), eq(parties.kind, 'supplier')))
        .orderBy(parties.tier, parties.createdAt)
        .limit(1),
      db
        .select({ id: tasks.id })
        .from(tasks)
        .where(eq(tasks.tenantId, ctx.tenantId))
        // prefer a task already handed to a supplier (shows delegation + evidence)
        .orderBy(sql`case when ${tasks.assigneeType} = 'party' then 0 else 1 end`, desc(tasks.updatedAt))
        .limit(1),
    ])
    samples.productId = product[0]?.id ?? null
    samples.passportId = passport[0]?.id ?? null
    samples.supplierId = allowed.includes('suppliers') ? (supplier[0]?.id ?? null) : null
    samples.taskId = allowed.includes('tasks') ? (task[0]?.id ?? null) : null
  }

  return { surface, userId: ctx.userId, tenantId: ctx.tenantId, allowed, actions, samples }
}

/** `%term%` for ILIKE with the user's wildcards escaped. */
function likePattern(q: string): string {
  return `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`
}

export async function searchWorkspace(
  ctx: TenantCtx,
  rawQuery: string,
  opts: { limit: number; locale: string },
): Promise<SearchHit[]> {
  const q = rawQuery.trim().slice(0, 80)
  if (q.length < 1) return []
  const like = likePattern(q)
  const limit = Math.max(1, Math.min(opts.limit, 10))
  const L = opts.locale
  return surfaceOf(ctx) === 'console' ? searchConsole(ctx, like, limit, L) : searchPortal(ctx, like, limit, L)
}

async function searchConsole(ctx: TenantCtx, like: string, limit: number, L: string): Promise<SearchHit[]> {
  const allowed = new Set(consoleNavAllowed(ctx))
  const T = ctx.tenantId
  const none = Promise.resolve([] as SearchHit[])

  const passportHits = allowed.has('passports')
    ? db
        .select({
          id: passports.id,
          upi: passports.upi,
          heat: passports.heatCode,
          batch: passports.batchCode,
          state: passports.state,
          name: products.name,
          nameZh: products.nameZh,
        })
        .from(passports)
        .innerJoin(products, and(eq(products.id, passports.productId), eq(products.tenantId, T)))
        .where(
          and(
            eq(passports.tenantId, T),
            productFilter(ctx, passports.productId),
            or(ilike(passports.upi, like), ilike(passports.heatCode, like), ilike(passports.batchCode, like)),
          ),
        )
        .orderBy(desc(passports.updatedAt))
        .limit(limit)
        .then((rows) =>
          rows.map<SearchHit>((r) => ({
            kind: 'passport',
            id: r.id,
            title: pick(L, r.name, r.nameZh),
            subtitle: [r.heat, r.batch].filter(Boolean).join(' · ') || null,
            code: r.upi,
            href: `/console/passports/${r.id}`,
          })),
        )
    : none

  // Heats / slabs / coils: open the passport issued for the unit, else production.
  const unitHits =
    allowed.has('production') || allowed.has('passports')
      ? db
          .select({
            id: traceUnits.id,
            kind: traceUnits.kind,
            code: traceUnits.code,
            passportId: passports.id,
            name: products.name,
            nameZh: products.nameZh,
          })
          .from(traceUnits)
          .leftJoin(passports, and(eq(passports.traceUnitId, traceUnits.id), eq(passports.tenantId, T)))
          .leftJoin(products, and(eq(products.id, traceUnits.productId), eq(products.tenantId, T)))
          .where(
            and(eq(traceUnits.tenantId, T), ilike(traceUnits.code, like), productFilter(ctx, traceUnits.productId)),
          )
          .orderBy(desc(traceUnits.createdAt))
          .limit(limit)
          .then((rows) =>
            rows.map<SearchHit>((r) => ({
              kind: 'unit',
              id: r.id,
              title: r.name ? pick(L, r.name, r.nameZh) : r.code,
              subtitle: r.kind,
              code: r.code,
              href:
                r.passportId && allowed.has('passports') ? `/console/passports/${r.passportId}` : '/console/production',
            })),
          )
      : none

  const productHits = allowed.has('products')
    ? db
        .select({
          id: products.id,
          name: products.name,
          nameZh: products.nameZh,
          grade: products.gradeEn,
          gradeGb: products.gradeGb,
          cn: products.cnCode,
        })
        .from(products)
        .where(
          and(
            eq(products.tenantId, T),
            productFilter(ctx, products.id),
            or(
              ilike(products.name, like),
              ilike(products.nameZh, like),
              ilike(products.gradeEn, like),
              ilike(products.gradeGb, like),
              ilike(products.cnCode, like),
            ),
          ),
        )
        .orderBy(products.name)
        .limit(limit)
        .then((rows) =>
          rows.map<SearchHit>((r) => ({
            kind: 'product',
            id: r.id,
            title: pick(L, r.name, r.nameZh),
            subtitle: [r.grade, r.gradeGb].filter(Boolean).join(' · ') || null,
            code: r.cn,
            href: `/console/products/${r.id}`,
          })),
        )
    : none

  const supplierHits = allowed.has('suppliers')
    ? db
        .select({
          id: parties.id,
          name: parties.name,
          nameZh: parties.nameZh,
          uscc: parties.uscc,
          bpnl: parties.bpnl,
          tier: parties.tier,
          contact: parties.contactName,
        })
        .from(parties)
        .where(
          and(
            eq(parties.tenantId, T),
            or(
              ilike(parties.name, like),
              ilike(parties.nameZh, like),
              ilike(parties.uscc, like),
              ilike(parties.bpnl, like),
              ilike(parties.contactName, like),
            ),
          ),
        )
        .orderBy(parties.tier, parties.name)
        .limit(limit)
        .then((rows) =>
          rows.map<SearchHit>((r) => ({
            kind: 'supplier',
            id: r.id,
            title: pick(L, r.name, r.nameZh),
            subtitle: r.contact,
            code: r.uscc ?? r.bpnl,
            href: `/console/suppliers/${r.id}`,
          })),
        )
    : none

  const memberHits = allowed.has('team')
    ? db
        .select({ id: users.id, name: users.name, email: users.email, title: users.title, kind: memberships.kind })
        .from(memberships)
        .innerJoin(users, eq(users.id, memberships.userId))
        .where(
          and(
            eq(memberships.tenantId, T),
            eq(memberships.status, 'active'),
            eq(memberships.kind, 'internal'),
            or(ilike(users.name, like), ilike(users.email, like)),
          ),
        )
        .orderBy(users.name)
        .limit(limit)
        .then((rows) =>
          rows.map<SearchHit>((r) => ({
            kind: 'member',
            id: r.id,
            title: r.name,
            subtitle: r.title,
            code: r.email,
            href: `/console/team/${r.id}`,
          })),
        )
    : none

  let taskHits: Promise<SearchHit[]> = none
  if (allowed.has('tasks')) {
    const assign = scopedProductIds(ctx, 'task.assign')
    const review = scopedProductIds(ctx, 'data.review')
    const scope: 'all' | string[] = assign === 'all' || review === 'all' ? 'all' : [...new Set([...assign, ...review])]
    const visibility =
      scope === 'all'
        ? undefined
        : or(
            eq(tasks.assigneeUserId, ctx.userId),
            eq(tasks.createdBy, ctx.userId),
            scope.length ? inArray(tasks.productId, scope) : undefined,
          )
    taskHits = db
      .select({ id: tasks.id, title: tasks.title, titleZh: tasks.titleZh, batch: tasks.batchRef, status: tasks.status })
      .from(tasks)
      .where(
        and(
          eq(tasks.tenantId, T),
          visibility,
          or(ilike(tasks.title, like), ilike(tasks.titleZh, like), ilike(tasks.batchRef, like)),
        ),
      )
      .orderBy(desc(tasks.updatedAt))
      .limit(limit)
      .then((rows) =>
        rows.map<SearchHit>((r) => ({
          kind: 'task',
          id: r.id,
          title: pick(L, r.title, r.titleZh),
          subtitle: r.status,
          code: r.batch,
          href: `/console/tasks/${r.id}`,
        })),
      )
  }

  const groups = await Promise.all([passportHits, unitHits, productHits, supplierHits, memberHits, taskHits])
  return groups.flat()
}

async function searchPortal(ctx: TenantCtx, like: string, limit: number, L: string): Promise<SearchHit[]> {
  const allowed = new Set(portalNavAllowed(ctx))
  const T = ctx.tenantId
  const partyId = ctx.membership.partyId
  const none = Promise.resolve([] as SearchHit[])

  const mine: SQL[] = [eq(tasks.assigneeUserId, ctx.userId), eq(tasks.createdBy, ctx.userId)]
  if (partyId) mine.push(eq(tasks.assigneePartyId, partyId))
  const taskHits = db
    .select({ id: tasks.id, title: tasks.title, titleZh: tasks.titleZh, batch: tasks.batchRef, status: tasks.status })
    .from(tasks)
    .where(
      and(
        eq(tasks.tenantId, T),
        or(...mine),
        or(ilike(tasks.title, like), ilike(tasks.titleZh, like), ilike(tasks.batchRef, like)),
      ),
    )
    .orderBy(desc(tasks.updatedAt))
    .limit(limit)
    .then((rows) =>
      rows.map<SearchHit>((r) => ({
        kind: 'task',
        id: r.id,
        title: pick(L, r.title, r.titleZh),
        subtitle: r.status,
        code: r.batch,
        href: `/portal/tasks/${r.id}`,
      })),
    )

  const subHits =
    partyId && allowed.has('subSuppliers')
      ? db
          .select({
            id: parties.id,
            name: parties.name,
            nameZh: parties.nameZh,
            uscc: parties.uscc,
            tier: parties.tier,
          })
          .from(parties)
          .where(
            and(
              eq(parties.tenantId, T),
              eq(parties.parentPartyId, partyId),
              or(ilike(parties.name, like), ilike(parties.nameZh, like), ilike(parties.uscc, like)),
            ),
          )
          .orderBy(parties.name)
          .limit(limit)
          .then((rows) =>
            rows.map<SearchHit>((r) => ({
              kind: 'supplier',
              id: r.id,
              title: pick(L, r.name, r.nameZh),
              subtitle: null,
              code: r.uscc,
              href: '/portal/sub-suppliers',
            })),
          )
      : none

  const memberHits =
    partyId && allowed.has('team')
      ? db
          .select({ id: users.id, name: users.name, email: users.email, title: users.title })
          .from(memberships)
          .innerJoin(users, eq(users.id, memberships.userId))
          .where(
            and(
              eq(memberships.tenantId, T),
              eq(memberships.partyId, partyId),
              eq(memberships.status, 'active'),
              or(ilike(users.name, like), ilike(users.email, like)),
            ),
          )
          .orderBy(users.name)
          .limit(limit)
          .then((rows) =>
            rows.map<SearchHit>((r) => ({
              kind: 'member',
              id: r.id,
              title: r.name,
              subtitle: r.title,
              code: r.email,
              href: '/portal/team',
            })),
          )
      : none

  const groups = await Promise.all([taskHits, subHits, memberHits])
  return groups.flat()
}

/** `?surface=` hint from the client → which membership to resolve (the same split requireTenant / requirePortal use). */
export function kindFor(surface: string | null): 'internal' | 'external' | 'any' {
  return surface === 'console' ? 'internal' : surface === 'portal' ? 'external' : 'any'
}
