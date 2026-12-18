/**
 * Self-serve demo workspaces ("sandboxes") and the workspace settings page.
 *
 *  - createSandbox()       sign-up: user + tenant(kind='sandbox', 30 days) + owner grant + lead
 *  - workspaceOverview()   /console/workspace data
 *  - load / clear sample data, reset (sandbox only), delete (sandbox only)
 *
 * Every workspace mutation requires `org.manage` at org scope and a sandbox or
 * pilot tenant; expired sandboxes may only be deleted (or upgraded).
 */
import 'server-only'
import bcrypt from 'bcryptjs'
import { and, eq, ilike, or, sql } from 'drizzle-orm'
import { z } from 'zod'
import { assertCan } from '@/server/auth/rbac'
import { isWorkspaceExpired, type TenantCtx } from '@/server/auth/session'
import { db } from '@/server/db/client'
import { leads, memberships, roleAssignments, tenants, users, type IndustryRole } from '@/server/db/schema'
import {
  clearSampleData,
  countSampleRows,
  loadSampleData,
  resetWorkspace,
  type LoadSampleDataResult,
} from '@/server/demo/sample-data'
import { purgeTenant } from '@/server/demo/purge'
import { hasCjk, nextFreeSlug, personalWorkspaceName, slugBase } from '@/server/demo/slug'
import { appendAudit } from '@/server/services/audit'
import { COUNTRY_CODES } from '@/server/services/leads'
import { recordPlatformEvent } from '@/server/services/platform-events'

const DAY = 24 * 60 * 60 * 1000
export const SANDBOX_DAYS = 30
/** Trial-like limits, with headroom for the 3 sample products and their supplier network. */
export const SANDBOX_LIMITS = { products: 6, passports: 100, suppliers: 30 } as const

export const INDUSTRY_ROLES = [
  'producer',
  'supplier',
  'importer',
  'verifier',
  'other',
] as const satisfies readonly IndustryRole[]
export const TEAM_SIZES = ['1_10', '11_50', '51_200', '201_1000', 'gt_1000'] as const
export const OWNER_TYPES = ['organization', 'individual'] as const

export class WorkspaceError extends Error {
  constructor(
    public code:
      | 'forbidden'
      | 'not_demo'
      | 'not_sandbox'
      | 'expired'
      | 'already_loaded'
      | 'not_loaded'
      | 'confirm_mismatch'
      | 'email_taken',
  ) {
    super(code)
    this.name = 'WorkspaceError'
  }
}

// ─── Sign-up ─────────────────────────────────────────────────────────────────
const emptyToUndefined = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v)

/** Error messages are i18n keys under `sandbox.signup.errors`. */
export const signupSchema = z
  .object({
    name: z.string().trim().min(2, 'nameRequired').max(120, 'tooLong'),
    email: z.string().trim().toLowerCase().pipe(z.email('invalidEmail').max(200, 'tooLong')),
    password: z.string().min(10, 'passwordTooShort').max(200, 'tooLong'),
    locale: z.enum(['en', 'zh-CN']),
    ownerType: z.enum(OWNER_TYPES, 'ownerTypeRequired'),
    company: z.preprocess(emptyToUndefined, z.string().trim().min(2, 'companyRequired').max(200, 'tooLong').optional()),
    companyZh: z.preprocess(emptyToUndefined, z.string().trim().max(200, 'tooLong').optional()),
    country: z.preprocess(emptyToUndefined, z.enum(COUNTRY_CODES, 'countryRequired').optional()),
    industryRole: z.preprocess(emptyToUndefined, z.enum(INDUSTRY_ROLES, 'industryRequired').optional()),
    teamSize: z.preprocess(emptyToUndefined, z.enum(TEAM_SIZES).optional()),
    sample: z.enum(['yes', 'no']),
    contactConsent: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (v.ownerType !== 'organization') return
    if (!v.company) ctx.addIssue({ code: 'custom', path: ['company'], message: 'companyRequired' })
    if (!v.country) ctx.addIssue({ code: 'custom', path: ['country'], message: 'countryRequired' })
    if (!v.industryRole) ctx.addIssue({ code: 'custom', path: ['industryRole'], message: 'industryRequired' })
  })
export type SignupInput = z.infer<typeof signupSchema>

export async function emailTaken(email: string): Promise<boolean> {
  const [row] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(sql`lower(${users.email})`, email.trim().toLowerCase()))
    .limit(1)
  return Boolean(row)
}

/** A tenant slug not used yet: `acme-steel`, `acme-steel-2`… (`ws-xxxxxx` for non-Latin names). */
export async function uniqueTenantSlug(name: string): Promise<string> {
  const base = slugBase(name, Math.random().toString(36).slice(2, 8))
  const taken = await db
    .select({ slug: tenants.slug })
    .from(tenants)
    .where(or(eq(tenants.slug, base), ilike(tenants.slug, `${base}-%`)))
  return nextFreeSlug(base, new Set(taken.map((t) => t.slug)))
}

export interface CreatedSandbox {
  userId: string
  tenantId: string
  slug: string
  leadId: string
}

/**
 * Create the user, the sandbox tenant (30 days), the owner membership + org_owner
 * grant and a `leads` row (kind 'sandbox') in one transaction.
 * TODO(email-verification): accounts are active immediately; add a verification
 * mail (and block publishing until verified) before opening sign-up widely.
 */
export async function createSandbox(
  input: SignupInput,
  meta: { partner: string | null; source: string | null },
): Promise<CreatedSandbox> {
  if (await emailTaken(input.email)) throw new WorkspaceError('email_taken')
  const passwordHash = await bcrypt.hash(input.password, 12)
  const now = new Date()
  const expiresAt = new Date(now.getTime() + SANDBOX_DAYS * DAY)

  let name: string
  let nameZh: string | null
  if (input.ownerType === 'individual') {
    const n = personalWorkspaceName(input.name)
    name = n.en
    nameZh = n.zh
  } else {
    const company = input.company ?? input.name
    name = company
    nameZh = input.companyZh ?? (hasCjk(company) ? company : null)
  }
  const slugSource = input.ownerType === 'individual' ? `${input.name} workspace` : (input.company ?? input.name)

  for (let attempt = 0; ; attempt++) {
    const slug = await uniqueTenantSlug(slugSource)
    try {
      return await db.transaction(async (tx) => {
        const [user] = await tx
          .insert(users)
          .values({ email: input.email, name: input.name, passwordHash, locale: input.locale, lastLoginAt: now })
          .returning({ id: users.id })
        const [tenant] = await tx
          .insert(tenants)
          .values({
            slug,
            name,
            nameZh,
            country: input.country ?? 'CN',
            plan: 'trial',
            status: 'active',
            trialEndsAt: expiresAt,
            expiresAt,
            limits: { ...SANDBOX_LIMITS },
            partner: meta.partner,
            defaultLocale: input.locale,
            kind: 'sandbox',
            sandboxOwnerType: input.ownerType,
            industryRole: input.industryRole ?? (input.ownerType === 'individual' ? 'other' : null),
            onboardedAt: now,
          })
          .returning({ id: tenants.id })
        const userId = user!.id
        const tenantId = tenant!.id
        await tx.insert(memberships).values({ tenantId, userId, kind: 'internal', status: 'active' })
        await tx
          .insert(roleAssignments)
          .values({ tenantId, userId, role: 'org_owner', scopeType: 'org', scopeId: null, grantedBy: null })
        const [lead] = await tx
          .insert(leads)
          .values({
            name: input.name,
            email: input.email,
            company: input.ownerType === 'organization' ? (input.company ?? name) : `${input.name} (individual)`,
            role: input.industryRole ?? null,
            country: input.country ?? null,
            companySize: input.teamSize ?? null,
            consent: input.contactConsent,
            kind: 'sandbox',
            source: meta.source ?? 'signup',
            partner: meta.partner,
            locale: input.locale,
            tenantId,
            status: 'trial_provisioned',
            message:
              input.ownerType === 'organization'
                ? `Self-serve demo workspace (${input.industryRole ?? 'other'}, sample data: ${input.sample})`
                : `Self-serve personal demo workspace (sample data: ${input.sample})`,
          })
          .returning({ id: leads.id })
        await appendAudit(
          {
            tenantId,
            actorUserId: userId,
            action: 'tenant.created',
            entityType: 'tenant',
            entityId: tenantId,
            data: {
              slug,
              kind: 'sandbox',
              ownerType: input.ownerType,
              industryRole: input.industryRole ?? null,
              expiresAt: expiresAt.toISOString(),
              partner: meta.partner,
            },
          },
          tx,
        )
        return { userId, tenantId, slug, leadId: lead!.id }
      })
    } catch (err) {
      // Lost a race for the slug: try the next free one (twice at most).
      const code =
        (err as { code?: string; cause?: { code?: string } }).code ?? (err as { cause?: { code?: string } }).cause?.code
      if (code === '23505' && attempt < 2 && !(await emailTaken(input.email))) continue
      if (code === '23505') throw new WorkspaceError('email_taken')
      throw err
    }
  }
}

/** Platform activity for a fresh sign-up (best-effort). */
export async function recordSandboxCreated(created: CreatedSandbox, input: SignupInput, partner: string | null) {
  await recordPlatformEvent({
    tenantId: created.tenantId,
    actorUserId: created.userId,
    type: 'sandbox.created',
    summary: `${input.ownerType === 'organization' ? (input.company ?? input.name) : input.name}: self-serve demo workspace (${created.slug})`,
    data: {
      leadId: created.leadId,
      partner,
      slug: created.slug,
      ownerType: input.ownerType,
      industryRole: input.industryRole ?? null,
      sample: input.sample,
    },
  })
}

// ─── Workspace settings ──────────────────────────────────────────────────────

function assertDemo(ctx: TenantCtx, opts: { sandboxOnly?: boolean; allowExpired?: boolean } = {}) {
  assertCan(ctx, 'org.manage', { type: 'org' })
  if (ctx.actingAs) throw new WorkspaceError('forbidden')
  const kind = ctx.tenant.kind
  if (kind !== 'sandbox' && kind !== 'pilot') throw new WorkspaceError('not_demo')
  if (opts.sandboxOnly && kind !== 'sandbox') throw new WorkspaceError('not_sandbox')
  if (!opts.allowExpired && isWorkspaceExpired(ctx.tenant)) throw new WorkspaceError('expired')
}

export async function workspaceOverview(ctx: TenantCtx) {
  const [tenantRows, sample, owners, usage] = await Promise.all([
    db
      .select({
        kind: tenants.kind,
        sandboxOwnerType: tenants.sandboxOwnerType,
        industryRole: tenants.industryRole,
        createdAt: tenants.createdAt,
        expiresAt: tenants.expiresAt,
        sampleDataLoadedAt: tenants.sampleDataLoadedAt,
        partner: tenants.partner,
        plan: tenants.plan,
        slug: tenants.slug,
      })
      .from(tenants)
      .where(eq(tenants.id, ctx.tenantId))
      .limit(1),
    countSampleRows(ctx.tenantId),
    db
      .select({ name: users.name, email: users.email })
      .from(roleAssignments)
      .innerJoin(users, eq(users.id, roleAssignments.userId))
      .where(
        and(
          eq(roleAssignments.tenantId, ctx.tenantId),
          eq(roleAssignments.role, 'org_owner'),
          eq(roleAssignments.isSample, false),
        ),
      ),
    db.execute<{ products: number; passports: number; parties: number; datapoints: number }>(
      sql`select
            (select count(*) from products where tenant_id = ${ctx.tenantId})::int as products,
            (select count(*) from passports where tenant_id = ${ctx.tenantId})::int as passports,
            (select count(*) from parties where tenant_id = ${ctx.tenantId} and kind <> 'producer')::int as parties,
            (select count(*) from data_points where tenant_id = ${ctx.tenantId})::int as datapoints`,
    ),
  ])
  const t = tenantRows[0]
  const u = usage[0]
  return {
    tenant: t ?? null,
    sampleCounts: sample,
    sampleTotal: Object.values(sample).reduce((a, b) => a + b, 0),
    owners,
    usage: {
      products: Number(u?.products ?? 0),
      passports: Number(u?.passports ?? 0),
      parties: Number(u?.parties ?? 0),
      dataPoints: Number(u?.datapoints ?? 0),
    },
  }
}

export async function loadSampleForWorkspace(ctx: TenantCtx): Promise<LoadSampleDataResult> {
  assertDemo(ctx)
  if (ctx.tenant.sampleDataLoadedAt) throw new WorkspaceError('already_loaded')
  return loadSampleData({
    tenantId: ctx.tenantId,
    ownerUserId: ctx.userId,
    locale: ctx.locale,
    actorUserId: ctx.userId,
  })
}

export async function clearSampleForWorkspace(ctx: TenantCtx) {
  assertDemo(ctx)
  return clearSampleData({ tenantId: ctx.tenantId, actorUserId: ctx.userId })
}

/** Type-to-confirm value for reset / delete: the workspace slug. */
export function confirmMatches(typed: string, slug: string): boolean {
  return typed.trim().toLowerCase() === slug.toLowerCase()
}

export async function resetSandbox(ctx: TenantCtx, typed: string) {
  assertDemo(ctx, { sandboxOnly: true })
  if (!confirmMatches(typed, ctx.tenant.slug)) throw new WorkspaceError('confirm_mismatch')
  return resetWorkspace({ tenantId: ctx.tenantId, actorUserId: ctx.userId })
}

/**
 * Delete the whole sandbox (the user's own demo tenant). Removes every row of
 * the tenant and the users whose only membership it was — usually the owner
 * themself. Returns whether the acting user's account was removed.
 */
export async function deleteSandbox(ctx: TenantCtx, typed: string): Promise<{ userDeleted: boolean }> {
  assertDemo(ctx, { sandboxOnly: true, allowExpired: true })
  if (!confirmMatches(typed, ctx.tenant.slug)) throw new WorkspaceError('confirm_mismatch')
  const report = await purgeTenant({ id: ctx.tenantId })
  const userDeleted = report.users.some((u) => u.id === ctx.userId)
  await appendAudit({
    tenantId: null,
    actorUserId: userDeleted ? null : ctx.userId,
    action: 'sandbox.deleted',
    entityType: 'tenant',
    entityId: ctx.tenantId,
    data: { slug: ctx.tenant.slug, name: ctx.tenant.name, byEmail: ctx.email, rows: report.rows },
  })
  await recordPlatformEvent({
    tenantId: null,
    actorUserId: userDeleted ? null : ctx.userId,
    type: 'sandbox.deleted',
    summary: `${ctx.tenant.name}: demo workspace deleted by its owner (${ctx.tenant.slug})`,
    data: { slug: ctx.tenant.slug, email: ctx.email, usersRemoved: report.users.length },
  })
  return { userDeleted }
}
