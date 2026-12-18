/**
 * Leads — public lead capture (free trial / full platform / early access).
 *
 * Leads are platform-scoped (not tenant data). Bot protection is deliberately
 * CAPTCHA-free so it works in mainland China: honeypot + minimum fill time +
 * per-IP (in-memory) and per-email (database) rate limits.
 */
import 'server-only'
import { and, eq, gte, sql } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/server/db/client'
import { leads, parties, passports, products, tenants } from '@/server/db/schema'
import { appendAudit } from '@/server/services/audit'
import { recordPlatformEvent } from '@/server/services/platform-events'

// ─── Vocabulary (passed to client forms as props) ────────────────────────────
export const LEAD_KINDS = ['trial', 'full_platform'] as const
export type LeadKind = (typeof LEAD_KINDS)[number]

export const PRODUCT_INTERESTS = [
  'hr_coil',
  'cr_coil',
  'coated',
  'plate',
  'rebar_long',
  'wire_rod',
  'sections',
  'other',
] as const
export type ProductInterest = (typeof PRODUCT_INTERESTS)[number]

export const COMPANY_SIZES = ['lt_250', '250_1000', '1000_5000', 'gt_5000'] as const
export const SUPPLIER_COUNTS = ['lt_10', '10_50', '50_200', 'gt_200'] as const

/** CN first, then the EU-27, then other steel-trade countries. */
export const COUNTRY_CODES = [
  'CN',
  'AT',
  'BE',
  'BG',
  'HR',
  'CY',
  'CZ',
  'DK',
  'EE',
  'FI',
  'FR',
  'DE',
  'GR',
  'HU',
  'IE',
  'IT',
  'LV',
  'LT',
  'LU',
  'MT',
  'NL',
  'PL',
  'PT',
  'RO',
  'SK',
  'SI',
  'ES',
  'SE',
  'GB',
  'NO',
  'CH',
  'TR',
  'IN',
  'JP',
  'KR',
  'VN',
  'TH',
  'ID',
  'MY',
  'SG',
  'AE',
  'SA',
  'US',
  'CA',
  'MX',
  'BR',
  'AU',
  'ZA',
] as const
export const EU_COUNTRY_CODES: ReadonlySet<string> = new Set(COUNTRY_CODES.slice(1, 28))

/** Trial plan limits (plan §4.3). */
export const TRIAL_LIMITS = { products: 3, passports: 100, suppliers: 25 } as const
export const TRIAL_DAYS = 90

/** Free-mail domains are flagged (not blocked) in the admin. */
const FREE_MAIL = new Set([
  'qq.com',
  '163.com',
  '126.com',
  'sina.com',
  'sina.cn',
  'sohu.com',
  'yeah.net',
  'foxmail.com',
  'aliyun.com',
  '139.com',
  'gmail.com',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'yahoo.com',
  'icloud.com',
  'me.com',
  'proton.me',
  'protonmail.com',
  'gmx.de',
  'web.de',
  'mail.ru',
])
export function isFreeMail(email: string): boolean {
  const domain = email.split('@')[1]?.toLowerCase() ?? ''
  return FREE_MAIL.has(domain)
}

// ─── Validation ──────────────────────────────────────────────────────────────
const emptyToUndefined = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v)
const optionalText = (max: number) => z.preprocess(emptyToUndefined, z.string().trim().max(max).optional())

export const leadInputSchema = z.object({
  kind: z.enum(LEAD_KINDS),
  name: z.string().trim().min(2, 'required').max(120, 'tooLong'),
  email: z.string().trim().toLowerCase().pipe(z.email('invalidEmail').max(200, 'tooLong')),
  company: z.string().trim().min(2, 'required').max(200, 'tooLong'),
  role: z.string().trim().min(2, 'required').max(120, 'tooLong'),
  country: z.enum(COUNTRY_CODES, 'required'),
  phone: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .trim()
      .max(40, 'tooLong')
      .regex(/^[+()\d\s-]{5,40}$/, 'invalidPhone')
      .optional(),
  ),
  companySize: z.preprocess(emptyToUndefined, z.enum(COMPANY_SIZES).optional()),
  products: z.array(z.enum(PRODUCT_INTERESTS)).max(PRODUCT_INTERESTS.length).default([]),
  supplierCount: z.preprocess(emptyToUndefined, z.enum(SUPPLIER_COUNTS).optional()),
  message: optionalText(2000),
  consent: z.literal(true, 'consentRequired'),
})
export type LeadInput = z.infer<typeof leadInputSchema>

/** Normalise attribution params (`?partner=`, `?source=`) to a safe slug. */
export function cleanSlug(v: unknown, max = 60): string | null {
  if (typeof v !== 'string') return null
  const s = v
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max)
  return s.length ? s : null
}

// ─── Rate limits ─────────────────────────────────────────────────────────────
const IP_WINDOW_MS = 10 * 60 * 1000
const IP_MAX = 5
const EMAIL_MAX_PER_DAY = 5
const globalForRl = globalThis as unknown as { __feTrailLeadRl?: Map<string, number[]> }
const ipHits = globalForRl.__feTrailLeadRl ?? new Map<string, number[]>()
globalForRl.__feTrailLeadRl = ipHits

/** In-memory sliding window per IP. Returns true when the request is allowed (and records it). */
export function takeIpToken(ip: string, now = Date.now()): boolean {
  const recent = (ipHits.get(ip) ?? []).filter((t) => now - t < IP_WINDOW_MS)
  if (recent.length >= IP_MAX) {
    ipHits.set(ip, recent)
    return false
  }
  recent.push(now)
  ipHits.set(ip, recent)
  if (ipHits.size > 5000) {
    for (const [k, v] of ipHits) if (v.every((t) => now - t >= IP_WINDOW_MS)) ipHits.delete(k)
  }
  return true
}

async function emailLeadsToday(email: string): Promise<number> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000)
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(leads)
    .where(and(eq(sql`lower(${leads.email})`, email.toLowerCase()), gte(leads.createdAt, since)))
  return row?.n ?? 0
}

// ─── Create ──────────────────────────────────────────────────────────────────
export interface LeadMeta {
  ip: string | null
  partner: string | null
  source: string | null
  locale: string
  tenantId?: string | null
  actorUserId?: string | null
}

export type CreateLeadResult = { ok: true; id: string } | { ok: false; reason: 'rate_limited' }

export async function createLead(input: LeadInput, meta: LeadMeta): Promise<CreateLeadResult> {
  if (meta.ip && !takeIpToken(meta.ip)) return { ok: false, reason: 'rate_limited' }
  if ((await emailLeadsToday(input.email)) >= EMAIL_MAX_PER_DAY) return { ok: false, reason: 'rate_limited' }

  const partner = cleanSlug(meta.partner, 40)
  const [row] = await db
    .insert(leads)
    .values({
      kind: input.kind,
      name: input.name,
      email: input.email,
      company: input.company,
      role: input.role,
      country: input.country,
      phone: input.phone ?? null,
      companySize: input.companySize ?? null,
      products: input.products.length ? input.products.join(',') : null,
      supplierCount: input.supplierCount ?? null,
      message: input.message ?? null,
      consent: input.consent,
      source: cleanSlug(meta.source, 80),
      partner,
      locale: meta.locale,
      tenantId: meta.tenantId ?? null,
      status: 'new',
    })
    .returning({ id: leads.id })
  if (!row) throw new Error('lead insert failed')

  await recordPlatformEvent({
    tenantId: meta.tenantId ?? undefined,
    actorUserId: meta.actorUserId ?? undefined,
    type: 'lead.created',
    summary: `${input.company} · ${input.kind === 'trial' ? 'free trial' : 'full platform'}`,
    data: {
      leadId: row.id,
      kind: input.kind,
      partner,
      country: input.country,
      source: cleanSlug(meta.source, 80),
      freeMail: isFreeMail(input.email),
    },
  })
  return { ok: true, id: row.id }
}

/** The most recent open full-platform request for a tenant (for the in-app upgrade page). */
export async function findOpenUpgradeLead(tenantId: string) {
  const [row] = await db
    .select({ id: leads.id, status: leads.status, createdAt: leads.createdAt })
    .from(leads)
    .where(
      and(
        eq(leads.tenantId, tenantId),
        eq(leads.kind, 'full_platform'),
        sql`${leads.status} not in ('converted', 'lost')`,
      ),
    )
    .orderBy(sql`${leads.createdAt} desc`)
    .limit(1)
  return row ?? null
}

// ─── In-app upgrade (console → full platform) ────────────────────────────────
/** Usage against the trial limits, always for the caller's own tenant. */
export async function getTrialUsage(tenantId: string) {
  const [[p], [pp], [s]] = await Promise.all([
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(products)
      .where(eq(products.tenantId, tenantId)),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(passports)
      .where(and(eq(passports.tenantId, tenantId), eq(passports.state, 'published'))),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(parties)
      .where(and(eq(parties.tenantId, tenantId), eq(parties.kind, 'supplier'))),
  ])
  return { products: p?.n ?? 0, passports: pp?.n ?? 0, suppliers: s?.n ?? 0 }
}

export interface UpgradeRequester {
  tenantId: string
  userId: string
  name: string
  email: string
  locale: string
}

/**
 * Creates a `full_platform` lead prefilled from the tenant and user. Idempotent
 * while a request is still open: returns the existing lead instead.
 */
export async function createUpgradeLead(
  who: UpgradeRequester,
  message: string | null,
): Promise<{ id: string; created: boolean }> {
  const existing = await findOpenUpgradeLead(who.tenantId)
  if (existing) return { id: existing.id, created: false }

  const [tenant] = await db
    .select({ name: tenants.name, nameZh: tenants.nameZh, country: tenants.country, partner: tenants.partner })
    .from(tenants)
    .where(eq(tenants.id, who.tenantId))
    .limit(1)
  if (!tenant) throw new Error('tenant not found')

  const [row] = await db
    .insert(leads)
    .values({
      kind: 'full_platform',
      name: who.name,
      email: who.email.toLowerCase(),
      company: tenant.nameZh && who.locale === 'zh-CN' ? tenant.nameZh : tenant.name,
      country: tenant.country,
      message: message?.slice(0, 2000) || null,
      consent: true,
      source: 'console_upgrade',
      partner: tenant.partner,
      locale: who.locale,
      tenantId: who.tenantId,
      status: 'new',
    })
    .returning({ id: leads.id })
  if (!row) throw new Error('lead insert failed')

  await appendAudit({
    tenantId: who.tenantId,
    actorUserId: who.userId,
    action: 'plan.upgrade_requested',
    entityType: 'lead',
    entityId: row.id,
    data: { kind: 'full_platform' },
  })
  await recordPlatformEvent({
    tenantId: who.tenantId,
    actorUserId: who.userId,
    type: 'lead.created',
    summary: `${tenant.name} · full platform (in-app)`,
    data: { leadId: row.id, kind: 'full_platform', partner: tenant.partner, source: 'console_upgrade' },
  })
  return { id: row.id, created: true }
}
