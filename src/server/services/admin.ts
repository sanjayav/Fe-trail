/**
 * Platform admin service (Aeiforo owner staff + SmartESG partner staff).
 *
 * Every exported function takes the acting `SessionUser` and derives the
 * visibility scope itself (`scopeOf`). Partner staff are hard-filtered to
 * leads/tenants with `partner = 'smartesg'`; owner-only actions throw for them.
 * Routers / pages never build their own scope, so the filter can't be bypassed.
 */
import 'server-only'
import { csvCell } from '@/lib/csv'
import { and, desc, eq, gte, ilike, inArray, isNotNull, isNull, lte, or, sql, type SQL } from 'drizzle-orm'
import { db } from '@/server/db/client'
import {
  auditEvents,
  leads,
  memberships,
  parties,
  passports,
  platformEvents,
  products,
  roleAssignments,
  tenants,
  users,
  type LeadStatus,
  type Locale,
} from '@/server/db/schema'
import type { SessionUser } from '@/server/auth/session'
import { createInvitation } from '@/server/auth/invitations'
import { appendAudit } from '@/server/services/audit'
import { recordPlatformEvent } from '@/server/services/platform-events'
import { TRIAL_DAYS, TRIAL_LIMITS, isFreeMail } from '@/server/services/leads'
import { APP_TIME_ZONE } from '@/lib/datetime'
import { loadSampleData } from '@/server/demo/sample-data'
import { SANDBOX_DAYS, SANDBOX_LIMITS } from '@/server/services/sandbox'

export const PARTNER_KEY = 'smartesg'
export const LEAD_STATUSES: readonly LeadStatus[] = [
  'new',
  'contacted',
  'qualified',
  'trial_provisioned',
  'converted',
  'lost',
]
const DAY = 24 * 60 * 60 * 1000

// ─── Scope ───────────────────────────────────────────────────────────────────
export interface AdminScope {
  isOwner: boolean
  /** non-null → every query is restricted to this partner */
  partner: string | null
}

export function scopeOf(user: SessionUser): AdminScope {
  if (user.platformRole === 'owner') return { isOwner: true, partner: null }
  if (user.platformRole === 'partner') return { isOwner: false, partner: PARTNER_KEY }
  throw new Error('forbidden')
}

function assertOwner(s: AdminScope): void {
  if (!s.isOwner) throw new Error('forbidden')
}

const leadScope = (s: AdminScope): SQL | undefined => (s.partner ? eq(leads.partner, s.partner) : undefined)
const tenantScope = (s: AdminScope): SQL | undefined => (s.partner ? eq(tenants.partner, s.partner) : undefined)

function scopedTenantIds(s: AdminScope) {
  return db
    .select({ id: tenants.id })
    .from(tenants)
    .where(eq(tenants.partner, s.partner ?? ''))
}
/** Restrict any tenant-scoped column to the partner's tenants. */
function tenantColScope(col: Parameters<typeof inArray>[0], s: AdminScope): SQL | undefined {
  return s.partner ? inArray(col, scopedTenantIds(s)) : undefined
}
function eventScope(s: AdminScope): SQL | undefined {
  if (!s.partner) return undefined
  return or(
    inArray(platformEvents.tenantId, scopedTenantIds(s)),
    sql`${platformEvents.data}->>'partner' = ${s.partner}`,
    sql`${platformEvents.data}->>'leadId' in (select id::text from leads where partner = ${s.partner})`,
  )
}

function toDate(v: unknown): Date | null {
  if (v == null) return null
  const d = v instanceof Date ? v : new Date(String(v))
  return Number.isNaN(d.getTime()) ? null : d
}
const iso = (d: Date) => d.toISOString()

// ─── Overview ────────────────────────────────────────────────────────────────
export async function getOverview(user: SessionUser) {
  const s = scopeOf(user)
  const now = Date.now()
  const d7 = iso(new Date(now - 7 * DAY))
  const d30 = iso(new Date(now - 30 * DAY))
  const nowIso = iso(new Date(now))
  const d14 = iso(new Date(now + 14 * DAY))

  const [leadAgg, byStatus, tenantAgg, passportAgg, scanAgg, activeUsers, perDay, activity] = await Promise.all([
    db
      .select({
        total: sql<number>`count(*)::int`,
        d7: sql<number>`(count(*) filter (where ${leads.createdAt} >= ${d7}::timestamptz))::int`,
        d30: sql<number>`(count(*) filter (where ${leads.createdAt} >= ${d30}::timestamptz))::int`,
        fullPlatform: sql<number>`(count(*) filter (where ${leads.kind} = 'full_platform'))::int`,
      })
      .from(leads)
      .where(leadScope(s)),
    db
      .select({ status: leads.status, n: sql<number>`count(*)::int` })
      .from(leads)
      .where(leadScope(s))
      .groupBy(leads.status),
    db
      .select({
        trial: sql<number>`(count(*) filter (where ${tenants.plan} = 'trial'))::int`,
        full: sql<number>`(count(*) filter (where ${tenants.plan} = 'full'))::int`,
        expiring: sql<number>`(count(*) filter (where ${tenants.plan} = 'trial' and ${tenants.trialEndsAt} >= ${nowIso}::timestamptz and ${tenants.trialEndsAt} < ${d14}::timestamptz))::int`,
        expired: sql<number>`(count(*) filter (where ${tenants.plan} = 'trial' and ${tenants.trialEndsAt} < ${nowIso}::timestamptz))::int`,
      })
      .from(tenants)
      .where(tenantScope(s)),
    db
      .select({
        published: sql<number>`(count(*) filter (where ${passports.state} = 'published'))::int`,
        total: sql<number>`count(*)::int`,
      })
      .from(passports)
      .where(tenantColScope(passports.tenantId, s)),
    db.execute<{ n: number }>(
      s.partner
        ? sql`select count(*)::int as n from passport_scans where created_at >= ${d30}::timestamptz and tenant_id in (select id from tenants where partner = ${s.partner})`
        : sql`select count(*)::int as n from passport_scans where created_at >= ${d30}::timestamptz`,
    ),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(users)
      .where(
        and(
          gte(users.lastLoginAt, new Date(now - 7 * DAY)),
          s.partner
            ? sql`exists (select 1 from memberships m join tenants t on t.id = m.tenant_id where m.user_id = ${users.id} and t.partner = ${s.partner})`
            : undefined,
        ),
      ),
    db
      .select({
        day: sql<string>`to_char(date_trunc('day', ${leads.createdAt} at time zone 'Asia/Shanghai'), 'YYYY-MM-DD')`,
        n: sql<number>`count(*)::int`,
      })
      .from(leads)
      .where(and(leadScope(s), gte(leads.createdAt, new Date(now - 30 * DAY))))
      .groupBy(sql`1`),
    listActivity(user, { limit: 8 }),
  ])

  // 30-day series, Shanghai calendar days, oldest → newest.
  const counts = new Map(perDay.map((r) => [r.day, r.n]))
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIME_ZONE })
  const series: { day: string; n: number }[] = []
  for (let i = 29; i >= 0; i--) {
    const day = fmt.format(new Date(now - i * DAY))
    series.push({ day, n: counts.get(day) ?? 0 })
  }

  const statusCounts = Object.fromEntries(LEAD_STATUSES.map((st) => [st, 0])) as Record<LeadStatus, number>
  for (const r of byStatus) if (r.status in statusCounts) statusCounts[r.status] = r.n

  return {
    scope: s,
    leads: leadAgg[0] ?? { total: 0, d7: 0, d30: 0, fullPlatform: 0 },
    statusCounts,
    tenants: tenantAgg[0] ?? { trial: 0, full: 0, expiring: 0, expired: 0 },
    passports: passportAgg[0] ?? { published: 0, total: 0 },
    scans30d: Number(scanAgg[0]?.n ?? 0),
    activeUsers7d: activeUsers[0]?.n ?? 0,
    series,
    activity,
  }
}

// ─── Leads ───────────────────────────────────────────────────────────────────
export interface LeadFilters {
  q?: string
  kind?: string
  status?: string
  /** a partner slug, or 'direct' for leads without a partner */
  partner?: string
  country?: string
  from?: string
  to?: string
}

export async function listLeads(user: SessionUser, f: LeadFilters = {}) {
  const s = scopeOf(user)
  const conds: (SQL | undefined)[] = [leadScope(s)]
  if (f.kind === 'trial' || f.kind === 'full_platform') conds.push(eq(leads.kind, f.kind))
  if (f.status && (LEAD_STATUSES as readonly string[]).includes(f.status))
    conds.push(eq(leads.status, f.status as LeadStatus))
  if (s.isOwner && f.partner) conds.push(f.partner === 'direct' ? isNull(leads.partner) : eq(leads.partner, f.partner))
  if (f.country && /^[A-Z]{2}$/.test(f.country)) conds.push(eq(leads.country, f.country))
  const from = f.from ? toDate(`${f.from}T00:00:00+08:00`) : null
  const to = f.to ? toDate(`${f.to}T23:59:59.999+08:00`) : null
  if (from) conds.push(gte(leads.createdAt, from))
  if (to) conds.push(lte(leads.createdAt, to))
  const q = f.q?.trim()
  if (q) {
    const like = `%${q.replace(/[%_\\]/g, (m) => `\\${m}`)}%`
    conds.push(or(ilike(leads.name, like), ilike(leads.email, like), ilike(leads.company, like)))
  }
  const rows = await db
    .select()
    .from(leads)
    .where(and(...conds))
    .orderBy(desc(leads.createdAt))
    .limit(1000)
  return rows.map((r) => ({ ...r, freeMail: isFreeMail(r.email) }))
}
export type AdminLead = Awaited<ReturnType<typeof listLeads>>[number]

/** Distinct values for the lead filter selects (already scoped). */
export async function leadFacets(user: SessionUser) {
  const s = scopeOf(user)
  const [countries, partnerRows] = await Promise.all([
    db
      .selectDistinct({ v: leads.country })
      .from(leads)
      .where(and(leadScope(s), isNotNull(leads.country))),
    db
      .selectDistinct({ v: leads.partner })
      .from(leads)
      .where(and(leadScope(s), isNotNull(leads.partner))),
  ])
  return {
    countries: countries
      .map((r) => r.v)
      .filter((v): v is string => !!v)
      .sort(),
    partners: partnerRows
      .map((r) => r.v)
      .filter((v): v is string => !!v)
      .sort(),
  }
}

async function loadScopedLead(s: AdminScope, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null
  const [row] = await db
    .select()
    .from(leads)
    .where(and(eq(leads.id, id), leadScope(s)))
    .limit(1)
  return row ?? null
}

export interface LeadNote {
  at: string
  by: string
  text: string
}
/** `leads.notes` holds a JSON array of notes; legacy plain text is read as one note. */
export function parseNotes(raw: string | null): LeadNote[] {
  if (!raw) return []
  try {
    const v: unknown = JSON.parse(raw)
    if (Array.isArray(v)) {
      return v.flatMap((n): LeadNote[] => {
        if (n && typeof n === 'object' && 'text' in n) {
          const o = n as Record<string, unknown>
          return [{ at: String(o.at ?? ''), by: String(o.by ?? ''), text: String(o.text ?? '') }]
        }
        return []
      })
    }
  } catch {
    /* legacy plain text */
  }
  return [{ at: '', by: '', text: raw }]
}

export async function getLead(user: SessionUser, id: string) {
  const s = scopeOf(user)
  const lead = await loadScopedLead(s, id)
  if (!lead) return null
  const [timeline, tenant, staff] = await Promise.all([
    db
      .select({
        id: platformEvents.id,
        type: platformEvents.type,
        summary: platformEvents.summary,
        data: platformEvents.data,
        createdAt: platformEvents.createdAt,
        actorName: users.name,
      })
      .from(platformEvents)
      .leftJoin(users, eq(users.id, platformEvents.actorUserId))
      .where(sql`${platformEvents.data}->>'leadId' = ${lead.id}`)
      .orderBy(desc(platformEvents.createdAt))
      .limit(100),
    lead.tenantId
      ? db
          .select({
            id: tenants.id,
            name: tenants.name,
            nameZh: tenants.nameZh,
            slug: tenants.slug,
            plan: tenants.plan,
            trialEndsAt: tenants.trialEndsAt,
          })
          .from(tenants)
          .where(and(eq(tenants.id, lead.tenantId), tenantScope(s)))
          .limit(1)
          .then((r) => r[0] ?? null)
      : Promise.resolve(null),
    listPlatformStaff(),
  ])
  return {
    lead: { ...lead, freeMail: isFreeMail(lead.email) },
    notes: parseNotes(lead.notes),
    timeline,
    tenant,
    staff,
    scope: s,
  }
}

export async function listPlatformStaff() {
  return db
    .select({ id: users.id, name: users.name, email: users.email, platformRole: users.platformRole })
    .from(users)
    .where(isNotNull(users.platformRole))
    .orderBy(users.name)
}

export async function updateLeadStatus(user: SessionUser, id: string, status: LeadStatus) {
  const s = scopeOf(user)
  if (!LEAD_STATUSES.includes(status)) throw new Error('invalid status')
  const lead = await loadScopedLead(s, id)
  if (!lead) throw new Error('not_found')
  if (lead.status === status) return
  await db.update(leads).set({ status, updatedAt: new Date() }).where(eq(leads.id, id))
  await recordPlatformEvent({
    tenantId: lead.tenantId ?? undefined,
    actorUserId: user.userId,
    type: 'lead.status_changed',
    summary: `${lead.company}: ${lead.status} → ${status}`,
    data: { leadId: id, partner: lead.partner, from: lead.status, to: status },
  })
}

export async function addLeadNote(user: SessionUser, id: string, text: string) {
  const s = scopeOf(user)
  const lead = await loadScopedLead(s, id)
  if (!lead) throw new Error('not_found')
  const notes = parseNotes(lead.notes)
  notes.push({ at: new Date().toISOString(), by: user.name || user.email, text })
  await db
    .update(leads)
    .set({ notes: JSON.stringify(notes), updatedAt: new Date() })
    .where(eq(leads.id, id))
  await recordPlatformEvent({
    tenantId: lead.tenantId ?? undefined,
    actorUserId: user.userId,
    type: 'lead.note_added',
    summary: `${lead.company}: note added`,
    data: { leadId: id, partner: lead.partner, note: text.slice(0, 500) },
  })
}

export async function setLeadOwner(user: SessionUser, id: string, ownerEmail: string | null) {
  const s = scopeOf(user)
  const lead = await loadScopedLead(s, id)
  if (!lead) throw new Error('not_found')
  if (ownerEmail) {
    const [staff] = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.email, ownerEmail), isNotNull(users.platformRole)))
      .limit(1)
    if (!staff) throw new Error('invalid owner')
  }
  await db.update(leads).set({ owner: ownerEmail, updatedAt: new Date() }).where(eq(leads.id, id))
  await recordPlatformEvent({
    tenantId: lead.tenantId ?? undefined,
    actorUserId: user.userId,
    type: 'lead.owner_changed',
    summary: `${lead.company}: owner → ${ownerEmail ?? '—'}`,
    data: { leadId: id, partner: lead.partner, owner: ownerEmail },
  })
}

// ─── Provisioning ────────────────────────────────────────────────────────────
function slugify(company: string): string {
  const base = company
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\b(co|ltd|limited|inc|gmbh|llc|plc|corp|corporation|company|s\.?a|ag|spa)\b\.?/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32)
    .replace(/-+$/g, '')
  return base.length >= 3 ? base : `tenant-${Math.random().toString(36).slice(2, 8)}`
}

async function uniqueSlug(company: string): Promise<string> {
  const base = slugify(company)
  const taken = await db
    .select({ slug: tenants.slug })
    .from(tenants)
    .where(or(eq(tenants.slug, base), ilike(tenants.slug, `${base}-%`)))
  const set = new Set(taken.map((t) => t.slug))
  if (!set.has(base)) return base
  for (let i = 2; i < 500; i++) if (!set.has(`${base}-${i}`)) return `${base}-${i}`
  return `${base}-${Math.random().toString(36).slice(2, 8)}`
}

const hasCjk = (s: string) => /[㐀-鿿]/.test(s)
const asLocale = (v: string | null | undefined): Locale => (v === 'en' ? 'en' : 'zh-CN')

export async function provisionTrialTenant(user: SessionUser, leadId: string) {
  const res = await provisionWorkspace(user, leadId, { kind: 'pilot', loadSample: false })
  return { tenantId: res.tenantId, slug: res.slug, inviteUrl: res.inviteUrl }
}

export interface ProvisionWorkspaceOptions {
  /** pilot = provisioned evaluation (TRIAL_DAYS) · sandbox = self-serve style demo that expires after SANDBOX_DAYS */
  kind: 'pilot' | 'sandbox'
  /** load the fictional sample dataset straight after provisioning */
  loadSample: boolean
}

/**
 * Provision a pilot or sandbox workspace for a lead: tenant + org-owner invitation,
 * optionally followed by the fictional sample dataset (personas get unusable passwords).
 * A failed sample load does not roll back the tenant; `sampleError` reports it.
 */
export async function provisionWorkspace(user: SessionUser, leadId: string, opts: ProvisionWorkspaceOptions) {
  const s = scopeOf(user)
  const lead = await loadScopedLead(s, leadId)
  if (!lead) throw new Error('not_found')
  if (lead.tenantId) throw new Error('already_provisioned')

  const locale = asLocale(lead.locale)
  const slug = await uniqueSlug(lead.company)
  const isSandbox = opts.kind === 'sandbox'
  const trialEndsAt = new Date(Date.now() + (isSandbox ? SANDBOX_DAYS : TRIAL_DAYS) * DAY)
  const expiresAt = isSandbox ? trialEndsAt : null
  // Partner staff can only provision into their own partner channel.
  const partner = s.partner ?? lead.partner ?? null

  const { tenant, invite } = await db.transaction(async (tx) => {
    // Re-check under the transaction so a double click can't provision twice.
    const [locked] = await tx
      .select({ tenantId: leads.tenantId })
      .from(leads)
      .where(eq(leads.id, lead.id))
      .for('update')
    if (locked?.tenantId) throw new Error('already_provisioned')

    const [tenant] = await tx
      .insert(tenants)
      .values({
        slug,
        name: lead.company,
        nameZh: hasCjk(lead.company) ? lead.company : null,
        country: lead.country ?? 'CN',
        plan: 'trial',
        status: 'active',
        trialEndsAt,
        limits: isSandbox ? { ...SANDBOX_LIMITS } : { ...TRIAL_LIMITS },
        partner,
        defaultLocale: locale,
        kind: opts.kind,
        expiresAt,
      })
      .returning({ id: tenants.id, slug: tenants.slug })
    if (!tenant) throw new Error('tenant insert failed')

    const invite = await createInvitation(
      {
        tenantId: tenant.id,
        invitedBy: user.userId,
        email: lead.email,
        name: lead.name,
        role: 'org_owner',
        scopeType: 'org',
        scopeId: null,
        partyId: null,
        kind: 'internal',
        locale,
      },
      tx,
    )

    await tx
      .update(leads)
      .set({ tenantId: tenant.id, status: 'trial_provisioned', updatedAt: new Date() })
      .where(eq(leads.id, lead.id))

    await appendAudit(
      {
        tenantId: tenant.id,
        actorUserId: user.userId,
        action: 'tenant.provisioned',
        entityType: 'tenant',
        entityId: tenant.id,
        data: {
          leadId: lead.id,
          plan: 'trial',
          kind: opts.kind,
          trialEndsAt: trialEndsAt.toISOString(),
          partner,
          ownerEmail: lead.email,
        },
      },
      tx,
    )
    return { tenant, invite }
  })

  await recordPlatformEvent({
    tenantId: tenant.id,
    actorUserId: user.userId,
    type: 'tenant.provisioned',
    summary: `${lead.company}: ${opts.kind} workspace provisioned (${tenant.slug})`,
    data: { leadId: lead.id, partner, slug: tenant.slug, ownerEmail: lead.email, kind: opts.kind },
  })
  await recordPlatformEvent({
    tenantId: tenant.id,
    actorUserId: user.userId,
    type: 'lead.status_changed',
    summary: `${lead.company}: ${lead.status} → trial_provisioned`,
    data: { leadId: lead.id, partner, from: lead.status, to: 'trial_provisioned' },
  })

  let sample: { ms: number; passports: number } | null = null
  let sampleError = false
  if (opts.loadSample) {
    try {
      const r = await loadSampleData({ tenantId: tenant.id, ownerUserId: null, actorUserId: user.userId, locale })
      sample = { ms: r.ms, passports: r.passports.length }
    } catch (err) {
      console.error('[admin] sample data load failed', err)
      sampleError = true
    }
  }
  return { tenantId: tenant.id, slug: tenant.slug, inviteUrl: invite.url, kind: opts.kind, sample, sampleError }
}

/** Issue a fresh org-owner invitation for an already provisioned lead. */
export async function reissueOwnerInvite(user: SessionUser, leadId: string) {
  const s = scopeOf(user)
  const lead = await loadScopedLead(s, leadId)
  if (!lead?.tenantId) throw new Error('not_found')
  const [tenant] = await db
    .select({ id: tenants.id })
    .from(tenants)
    .where(and(eq(tenants.id, lead.tenantId), tenantScope(s)))
    .limit(1)
  if (!tenant) throw new Error('not_found')
  const invite = await createInvitation({
    tenantId: tenant.id,
    invitedBy: user.userId,
    email: lead.email,
    name: lead.name,
    role: 'org_owner',
    scopeType: 'org',
    scopeId: null,
    partyId: null,
    kind: 'internal',
    locale: asLocale(lead.locale),
  })
  await appendAudit({
    tenantId: tenant.id,
    actorUserId: user.userId,
    action: 'invitation.reissued',
    entityType: 'invitation',
    data: { email: lead.email, role: 'org_owner', leadId: lead.id },
  })
  await recordPlatformEvent({
    tenantId: tenant.id,
    actorUserId: user.userId,
    type: 'invitation.created',
    summary: `${lead.company}: owner invitation re-issued to ${lead.email}`,
    data: { leadId: lead.id, partner: lead.partner },
  })
  return { inviteUrl: invite.url }
}

// ─── Tenants ─────────────────────────────────────────────────────────────────
// Drizzle renders `${tenants.id}` as a bare `"id"` in single-table selects, which
// inside a correlated subquery binds to the *inner* table's id. Qualify it.
const TENANT_ID = sql.raw('"tenants"."id"')
const usageCols = {
  users: sql<number>`(select count(*) from memberships m where m.tenant_id = ${TENANT_ID})::int`,
  products: sql<number>`(select count(*) from products p where p.tenant_id = ${TENANT_ID})::int`,
  passportsPublished: sql<number>`(select count(*) from passports p where p.tenant_id = ${TENANT_ID} and p.state = 'published')::int`,
  passportsTotal: sql<number>`(select count(*) from passports p where p.tenant_id = ${TENANT_ID})::int`,
  suppliers: sql<number>`(select count(*) from parties p where p.tenant_id = ${TENANT_ID} and p.kind = 'supplier')::int`,
  lastActivity: sql<string | null>`greatest(
    (select max(a.created_at) from audit_events a where a.tenant_id = ${TENANT_ID}),
    (select max(e.created_at) from platform_events e where e.tenant_id = ${TENANT_ID}))`,
}

export async function listTenants(user: SessionUser) {
  const s = scopeOf(user)
  const rows = await db
    .select({
      id: tenants.id,
      slug: tenants.slug,
      name: tenants.name,
      nameZh: tenants.nameZh,
      plan: tenants.plan,
      kind: tenants.kind,
      status: tenants.status,
      partner: tenants.partner,
      country: tenants.country,
      trialEndsAt: tenants.trialEndsAt,
      limits: tenants.limits,
      createdAt: tenants.createdAt,
      ...usageCols,
    })
    .from(tenants)
    .where(tenantScope(s))
    .orderBy(desc(tenants.createdAt))
  return rows.map((r) => ({ ...r, lastActivity: toDate(r.lastActivity) }))
}
export type AdminTenantRow = Awaited<ReturnType<typeof listTenants>>[number]

export async function getTenant(user: SessionUser, id: string) {
  const s = scopeOf(user)
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null
  const [row] = await db
    .select({
      id: tenants.id,
      slug: tenants.slug,
      name: tenants.name,
      nameZh: tenants.nameZh,
      uscc: tenants.uscc,
      bpnl: tenants.bpnl,
      city: tenants.city,
      plan: tenants.plan,
      status: tenants.status,
      partner: tenants.partner,
      country: tenants.country,
      defaultLocale: tenants.defaultLocale,
      trialEndsAt: tenants.trialEndsAt,
      limits: tenants.limits,
      createdAt: tenants.createdAt,
      onboardedAt: tenants.onboardedAt,
      ...usageCols,
    })
    .from(tenants)
    .where(and(eq(tenants.id, id), tenantScope(s)))
    .limit(1)
  if (!row) return null

  const [members, audit, events, relatedLeads, supplierStats] = await Promise.all([
    db
      .select({
        userId: users.id,
        name: users.name,
        email: users.email,
        kind: memberships.kind,
        lastLoginAt: users.lastLoginAt,
        roles: sql<
          string[]
        >`coalesce(array_agg(distinct ${roleAssignments.role}) filter (where ${roleAssignments.role} is not null), '{}')`,
      })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .leftJoin(
        roleAssignments,
        and(eq(roleAssignments.tenantId, memberships.tenantId), eq(roleAssignments.userId, memberships.userId)),
      )
      .where(eq(memberships.tenantId, id))
      .groupBy(users.id, users.name, users.email, memberships.kind, users.lastLoginAt)
      .orderBy(users.name),
    db
      .select({
        id: auditEvents.id,
        action: auditEvents.action,
        entityType: auditEvents.entityType,
        entityId: auditEvents.entityId,
        createdAt: auditEvents.createdAt,
        actorName: users.name,
      })
      .from(auditEvents)
      .leftJoin(users, eq(users.id, auditEvents.actorUserId))
      .where(eq(auditEvents.tenantId, id))
      .orderBy(desc(auditEvents.id))
      .limit(15),
    db
      .select({
        id: platformEvents.id,
        type: platformEvents.type,
        summary: platformEvents.summary,
        createdAt: platformEvents.createdAt,
      })
      .from(platformEvents)
      .where(eq(platformEvents.tenantId, id))
      .orderBy(desc(platformEvents.createdAt))
      .limit(10),
    db
      .select({
        id: leads.id,
        company: leads.company,
        kind: leads.kind,
        status: leads.status,
        createdAt: leads.createdAt,
      })
      .from(leads)
      .where(and(eq(leads.tenantId, id), leadScope(s)))
      .orderBy(desc(leads.createdAt)),
    db
      .select({
        active: sql<number>`(count(*) filter (where ${parties.status} = 'active'))::int`,
        invited: sql<number>`count(*)::int`,
      })
      .from(parties)
      .where(and(eq(parties.tenantId, id), eq(parties.kind, 'supplier'))),
  ])

  const productRows = await db
    .select({ id: products.id, name: products.name, nameZh: products.nameZh, gradeEn: products.gradeEn })
    .from(products)
    .where(eq(products.tenantId, id))
    .orderBy(products.name)

  return {
    tenant: { ...row, lastActivity: toDate(row.lastActivity) },
    members,
    audit,
    events,
    leads: relatedLeads,
    products: productRows,
    supplierStats: supplierStats[0] ?? { active: 0, invited: 0 },
    scope: s,
  }
}

export async function extendTrial(user: SessionUser, tenantId: string, days = 30) {
  const s = scopeOf(user)
  const [t] = await db
    .select({
      id: tenants.id,
      name: tenants.name,
      plan: tenants.plan,
      trialEndsAt: tenants.trialEndsAt,
      partner: tenants.partner,
    })
    .from(tenants)
    .where(and(eq(tenants.id, tenantId), tenantScope(s)))
    .limit(1)
  if (!t) throw new Error('not_found')
  if (t.plan !== 'trial') throw new Error('not_trial')
  const base = Math.max(Date.now(), t.trialEndsAt?.getTime() ?? 0)
  const next = new Date(base + days * DAY)
  await db.update(tenants).set({ trialEndsAt: next }).where(eq(tenants.id, t.id))
  await appendAudit({
    tenantId: t.id,
    actorUserId: user.userId,
    action: 'tenant.trial_extended',
    entityType: 'tenant',
    entityId: t.id,
    data: { from: t.trialEndsAt?.toISOString() ?? null, to: next.toISOString(), days },
  })
  await recordPlatformEvent({
    tenantId: t.id,
    actorUserId: user.userId,
    type: 'tenant.trial_extended',
    summary: `${t.name}: trial extended by ${days} days`,
    data: { partner: t.partner, to: next.toISOString(), days },
  })
  return { trialEndsAt: next }
}

/** Owner-only: move a tenant to the full platform (no trial end, no limits). */
export async function convertToFull(user: SessionUser, tenantId: string) {
  const s = scopeOf(user)
  assertOwner(s)
  const [t] = await db
    .select({ id: tenants.id, name: tenants.name, plan: tenants.plan, partner: tenants.partner })
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .limit(1)
  if (!t) throw new Error('not_found')
  if (t.plan === 'full') return
  await db.update(tenants).set({ plan: 'full', trialEndsAt: null, limits: null }).where(eq(tenants.id, t.id))
  const converted = await db
    .update(leads)
    .set({ status: 'converted', updatedAt: new Date() })
    .where(and(eq(leads.tenantId, t.id), sql`${leads.status} not in ('converted', 'lost')`))
    .returning({ id: leads.id, company: leads.company })
  await appendAudit({
    tenantId: t.id,
    actorUserId: user.userId,
    action: 'tenant.converted_full',
    entityType: 'tenant',
    entityId: t.id,
    data: { from: t.plan, to: 'full' },
  })
  await recordPlatformEvent({
    tenantId: t.id,
    actorUserId: user.userId,
    type: 'tenant.converted',
    summary: `${t.name}: converted to full platform`,
    data: { partner: t.partner },
  })
  for (const l of converted) {
    await recordPlatformEvent({
      tenantId: t.id,
      actorUserId: user.userId,
      type: 'lead.status_changed',
      summary: `${l.company}: → converted`,
      data: { leadId: l.id, partner: t.partner, to: 'converted' },
    })
  }
}

// ─── Activity ────────────────────────────────────────────────────────────────
export interface ActivityFilters {
  type?: string
  tenantId?: string
  limit?: number
}

export async function listActivity(user: SessionUser, f: ActivityFilters = {}) {
  const s = scopeOf(user)
  const conds: (SQL | undefined)[] = [eventScope(s)]
  if (f.type)
    conds.push(
      f.type.endsWith('.*') ? ilike(platformEvents.type, `${f.type.slice(0, -1)}%`) : eq(platformEvents.type, f.type),
    )
  if (f.tenantId && /^[0-9a-f-]{36}$/i.test(f.tenantId)) conds.push(eq(platformEvents.tenantId, f.tenantId))
  return db
    .select({
      id: platformEvents.id,
      type: platformEvents.type,
      summary: platformEvents.summary,
      data: platformEvents.data,
      createdAt: platformEvents.createdAt,
      tenantId: platformEvents.tenantId,
      tenantName: tenants.name,
      tenantNameZh: tenants.nameZh,
      actorName: users.name,
    })
    .from(platformEvents)
    .leftJoin(tenants, eq(tenants.id, platformEvents.tenantId))
    .leftJoin(users, eq(users.id, platformEvents.actorUserId))
    .where(and(...conds))
    .orderBy(desc(platformEvents.createdAt), desc(platformEvents.id))
    .limit(Math.min(Math.max(f.limit ?? 100, 1), 500))
}
export type ActivityRow = Awaited<ReturnType<typeof listActivity>>[number]

export async function activityFacets(user: SessionUser) {
  const s = scopeOf(user)
  const [types, tenantRows] = await Promise.all([
    db.selectDistinct({ v: platformEvents.type }).from(platformEvents).where(eventScope(s)),
    db
      .select({ id: tenants.id, name: tenants.name, nameZh: tenants.nameZh })
      .from(tenants)
      .where(tenantScope(s))
      .orderBy(tenants.name),
  ])
  return { types: types.map((t) => t.v).sort(), tenants: tenantRows }
}

// ─── CSV ─────────────────────────────────────────────────────────────────────
const CSV_COLUMNS = [
  'createdAt',
  'kind',
  'status',
  'name',
  'email',
  'company',
  'role',
  'country',
  'phone',
  'companySize',
  'products',
  'supplierCount',
  'message',
  'partner',
  'source',
  'locale',
  'owner',
  'tenantId',
  'consent',
  'id',
] as const

export async function leadsCsv(user: SessionUser, f: LeadFilters = {}): Promise<string> {
  const rows = await listLeads(user, f)
  const lines = [CSV_COLUMNS.join(',')]
  for (const r of rows) lines.push(CSV_COLUMNS.map((c) => csvCell(r[c])).join(','))
  // BOM so Excel (incl. Chinese Excel/WPS) opens UTF-8 correctly.
  return `﻿${lines.join('\r\n')}\r\n`
}
