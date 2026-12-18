/* eslint-disable no-console -- CLI script: progress output is the point */
/**
 * Fe Trail seed: additive and idempotent. Safe to run against a live database.
 *
 *   pnpm db:seed
 *
 * What it ensures (and never touches anything else, in particular other tenants):
 *   1. Platform staff `admin@aeiforo.demo` (owner) and `partner@smartesg.demo` (partner).
 *      Created with PLATFORM_PASSWORD when missing; an existing hash is never overwritten.
 *   2. The pilot tenant `aeiforo-steel`: "Aeiforo Steel Co., Ltd. · 艾弗罗钢铁有限公司" (fictional),
 *      partner SmartESG, owner `owner@aeiforo-steel.demo`, loaded with the fictional sample dataset
 *      (src/server/demo/sample-data.ts) whose personas get friendly `@aeiforo-steel.demo` sign-ins.
 *   3. A handful of fictional leads (matched by email), one linked to `aeiforo-steel`.
 *
 * Re-running is a no-op apart from a missing piece (e.g. sample data that failed to load).
 * Every company, person and identifier here is fictional; USCC / BPN values are structurally
 * valid (GB 32100-2015 / CX-0010) but belong to no real entity.
 */
import bcrypt from 'bcryptjs'
import { and, eq, inArray } from 'drizzle-orm'
import { loadSampleData } from '@/server/demo/sample-data'
import type { PersonaKey } from '@/server/demo/personas'
import { appendAudit } from '@/server/services/audit'
import { recordPlatformEvent } from '@/server/services/platform-events'
import { mintBpn } from '@/server/trust/bpn'
import { buildUscc } from '@/server/trust/uscc'
import { db } from './client'
import { leads, memberships, passports, roleAssignments, tenants, users, type LeadStatus } from './schema'

/** Public demo password for the pilot's sign-ins (shown on the login page's demo panel). */
const DEMO_PASSWORD = 'FeTrail-Demo-2026!'
const PILOT_SLUG = 'aeiforo-steel'
const DAY = 24 * 60 * 60 * 1000
const NOW = Date.now()
const daysAgo = (d: number) => new Date(NOW - d * DAY)

const PILOT = {
  name: 'Aeiforo Steel Co., Ltd.',
  nameZh: '艾弗罗钢铁有限公司',
  city: 'Hengyuan, Hebei · 河北衡远',
  address: 'No. 18 Foundry Avenue, Hengyuan, Hebei (fictional) · 河北省衡远市铸造大道18号（虚构）',
  owner: { email: 'owner@aeiforo-steel.demo', name: '周启航', title: 'Head of Sustainability · 可持续发展部总监' },
} as const

/** Friendly sign-ins for the sample personas of the pilot. */
const PERSONA_EMAILS: Record<PersonaKey, string> = {
  product: 'product@aeiforo-steel.demo',
  reviewer: 'reviewer@aeiforo-steel.demo',
  supplier: 'supplier@aeiforo-steel.demo',
  subsupplier: 'mine@aeiforo-steel.demo',
  lab: 'lab@aeiforo-steel.demo',
  importer: 'importer@aeiforo-steel.demo',
}

const PLATFORM_STAFF = [
  { email: 'admin@aeiforo.demo', name: 'Aeiforo Admin', platformRole: 'owner' as const, locale: 'en' as const },
  {
    email: 'partner@smartesg.demo',
    name: 'SmartESG 渠道经理',
    platformRole: 'partner' as const,
    locale: 'zh-CN' as const,
  },
]

// ─── 1. Platform staff ───────────────────────────────────────────────────────
async function ensurePlatformStaff(): Promise<void> {
  const existing = await db
    .select({ email: users.email, passwordHash: users.passwordHash, platformRole: users.platformRole })
    .from(users)
    .where(
      inArray(
        users.email,
        PLATFORM_STAFF.map((s) => s.email),
      ),
    )
  const byEmail = new Map(existing.map((u) => [u.email, u]))
  const pw = process.env.PLATFORM_PASSWORD
  for (const s of PLATFORM_STAFF) {
    const u = byEmail.get(s.email)
    if (u) {
      if (u.platformRole !== s.platformRole) {
        console.warn(`  ! ${s.email} exists with platform role ${u.platformRole ?? 'none'}; left unchanged`)
      }
      if (pw && u.passwordHash && !(await bcrypt.compare(pw, u.passwordHash))) {
        console.warn(`  ! ${s.email}: PLATFORM_PASSWORD does not match the stored password; left unchanged`)
      }
      console.log(`  = ${s.email} (exists)`)
      continue
    }
    if (!pw || pw.length < 16) {
      throw new Error(`PLATFORM_PASSWORD (16+ chars) must be set to create ${s.email}`)
    }
    await db.insert(users).values({
      email: s.email,
      name: s.name,
      passwordHash: await bcrypt.hash(pw, 12),
      platformRole: s.platformRole,
      locale: s.locale,
    })
    console.log(`  + ${s.email} (created)`)
  }
}

// ─── 2. Pilot tenant ─────────────────────────────────────────────────────────
async function ensurePilot(): Promise<{ tenantId: string; ownerUserId: string; created: boolean }> {
  const [found] = await db.select({ id: tenants.id }).from(tenants).where(eq(tenants.slug, PILOT_SLUG)).limit(1)
  const [ownerRow] = await db.select({ id: users.id }).from(users).where(eq(users.email, PILOT.owner.email)).limit(1)

  if (found) {
    if (!ownerRow) throw new Error(`tenant ${PILOT_SLUG} exists but ${PILOT.owner.email} is missing`)
    console.log(`  = tenant ${PILOT_SLUG} (exists)`)
    return { tenantId: found.id, ownerUserId: ownerRow.id, created: false }
  }

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10)
  const createdAt = daysAgo(21)
  const res = await db.transaction(async (tx) => {
    let ownerUserId = ownerRow?.id
    if (!ownerUserId) {
      const [u] = await tx
        .insert(users)
        .values({
          email: PILOT.owner.email,
          name: PILOT.owner.name,
          title: PILOT.owner.title,
          passwordHash,
          locale: 'zh-CN',
          createdAt,
        })
        .returning({ id: users.id })
      ownerUserId = u!.id
    }
    const [t] = await tx
      .insert(tenants)
      .values({
        slug: PILOT_SLUG,
        name: PILOT.name,
        nameZh: PILOT.nameZh,
        uscc: buildUscc('130209', '8M4R2K57'),
        bpnl: mintBpn('L', `fe-trail:pilot:${PILOT_SLUG}`),
        country: 'CN',
        city: PILOT.city,
        address: PILOT.address,
        plan: 'trial',
        status: 'active',
        kind: 'pilot',
        trialEndsAt: new Date(NOW + 90 * DAY),
        limits: { products: 6, passports: 200, suppliers: 50 },
        partner: 'smartesg',
        defaultLocale: 'zh-CN',
        onboardedAt: daysAgo(20),
        createdAt,
      })
      .returning({ id: tenants.id })
    const tenantId = t!.id
    await tx
      .insert(memberships)
      .values({ tenantId, userId: ownerUserId, kind: 'internal', status: 'active', createdAt })
    await tx.insert(roleAssignments).values({
      tenantId,
      userId: ownerUserId,
      role: 'org_owner',
      scopeType: 'org',
      scopeId: null,
      grantedBy: null,
      createdAt,
    })
    await appendAudit(
      {
        tenantId,
        actorUserId: null,
        action: 'tenant.provisioned',
        entityType: 'tenant',
        entityId: tenantId,
        data: { slug: PILOT_SLUG, kind: 'pilot', partner: 'smartesg', ownerEmail: PILOT.owner.email, via: 'seed' },
      },
      tx,
    )
    return { tenantId, ownerUserId }
  })
  await recordPlatformEvent({
    tenantId: res.tenantId,
    type: 'tenant_provisioned',
    summary: `${PILOT.name}: pilot workspace provisioned (${PILOT_SLUG})`,
    data: { slug: PILOT_SLUG, partner: 'smartesg', kind: 'pilot', via: 'seed' },
    createdAt,
  })
  console.log(`  + tenant ${PILOT_SLUG} (created) · owner ${PILOT.owner.email}`)
  return { ...res, created: true }
}

async function ensurePilotSample(tenantId: string, ownerUserId: string): Promise<void> {
  const [t] = await db
    .select({ loadedAt: tenants.sampleDataLoadedAt })
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .limit(1)
  if (t?.loadedAt) {
    console.log('  = sample data (already loaded)')
    return
  }
  // Persona sign-ins must be free (a previous half-run may have left them behind).
  const taken = await db
    .select({ email: users.email })
    .from(users)
    .where(inArray(users.email, Object.values(PERSONA_EMAILS)))
  if (taken.length) {
    throw new Error(`persona emails already in use: ${taken.map((u) => u.email).join(', ')}`)
  }
  const r = await loadSampleData({
    tenantId,
    ownerUserId,
    actorUserId: ownerUserId,
    locale: 'zh-CN',
    personaEmails: PERSONA_EMAILS,
    personaPasswordHash: await bcrypt.hash(DEMO_PASSWORD, 10),
  })
  console.log(`  + sample data loaded in ${(r.ms / 1000).toFixed(1)} s`)
}

// ─── 3. Leads ────────────────────────────────────────────────────────────────
interface LeadSeed {
  name: string
  email: string
  company: string
  role: string
  country: string
  companySize: string
  products: string
  supplierCount: string
  message: string
  kind: string
  source: string
  partner: string | null
  locale: string
  status: LeadStatus
  owner: string
  notes: string
  createdDaysAgo: number
  updatedDaysAgo: number
  linkPilot?: boolean
}

const LEADS: LeadSeed[] = [
  {
    name: PILOT.owner.name,
    email: PILOT.owner.email,
    company: `${PILOT.name} ${PILOT.nameZh}`,
    role: '可持续发展部总监',
    country: 'CN',
    companySize: '5,000–10,000',
    products: 'HR coil, HDG coil, rebar',
    supplierCount: '50–100',
    message: '我们向欧盟出口热轧卷和镀锌卷，希望提前准备 CBAM 申报和数字产品护照。',
    kind: 'trial',
    source: 'partner:smartesg',
    partner: 'smartesg',
    locale: 'zh-CN',
    status: 'trial_provisioned',
    owner: 'partner@smartesg.demo',
    notes: 'Pilot workspace provisioned with the fictional sample dataset.',
    createdDaysAgo: 24,
    updatedDaysAgo: 21,
    linkPilot: true,
  },
  {
    name: 'Lena Vogt',
    email: 'lena.vogt@aldervale-strip.example',
    company: 'Aldervale Strip Products GmbH',
    role: 'Head of Product Compliance',
    country: 'DE',
    companySize: '1,000–5,000',
    products: 'CR coil, HDG coil',
    supplierCount: '20–50',
    message: 'Our automotive customers ask for product carbon footprints per coil. Interested in the full platform.',
    kind: 'full_platform',
    source: 'landing',
    partner: null,
    locale: 'en',
    status: 'contacted',
    owner: 'admin@aeiforo.demo',
    notes: 'Intro call done; wants to see the supplier portal.',
    createdDaysAgo: 8,
    updatedDaysAgo: 5,
  },
  {
    name: '刘思远',
    email: 'liu.siyuan@qinghe-wire.example',
    company: 'Qinghe Wire Rod Co., Ltd. 清河线材有限公司',
    role: '质量部经理',
    country: 'CN',
    companySize: '1,000–5,000',
    products: 'Wire rod, rebar',
    supplierCount: '20–50',
    message: '欧盟客户要求提供每批次的隐含排放数据，想了解试用流程。',
    kind: 'trial',
    source: 'partner:smartesg',
    partner: 'smartesg',
    locale: 'zh-CN',
    status: 'qualified',
    owner: 'partner@smartesg.demo',
    notes: 'Budget confirmed for next year; send a pilot invite after the Aeiforo Steel demo.',
    createdDaysAgo: 12,
    updatedDaysAgo: 3,
  },
  {
    name: 'Mateo Rossi',
    email: 'mateo.rossi@portoverde-sections.example',
    company: 'Portoverde Sections S.r.l.',
    role: 'Sustainability Manager',
    country: 'IT',
    companySize: '200–1,000',
    products: 'Sections, merchant bars',
    supplierCount: '10–20',
    message: 'Looking at digital product passports ahead of the steel delegated act.',
    kind: 'trial',
    source: 'landing',
    partner: null,
    locale: 'en',
    status: 'new',
    owner: 'admin@aeiforo.demo',
    notes: '',
    createdDaysAgo: 1,
    updatedDaysAgo: 1,
  },
]

async function ensureLeads(pilotTenantId: string): Promise<void> {
  const existing = await db
    .select({ email: leads.email })
    .from(leads)
    .where(
      inArray(
        leads.email,
        LEADS.map((l) => l.email),
      ),
    )
  const have = new Set(existing.map((l) => l.email))
  for (const l of LEADS) {
    if (have.has(l.email)) {
      console.log(`  = lead ${l.email} (exists)`)
      continue
    }
    const { createdDaysAgo, updatedDaysAgo, linkPilot, notes, ...rest } = l
    await db.insert(leads).values({
      ...rest,
      notes: notes || null,
      consent: true,
      tenantId: linkPilot ? pilotTenantId : null,
      createdAt: daysAgo(createdDaysAgo),
      updatedAt: daysAgo(updatedDaysAgo),
    })
    await recordPlatformEvent({
      tenantId: linkPilot ? pilotTenantId : null,
      type: 'lead_created',
      summary: `${l.company}: new ${l.kind === 'full_platform' ? 'full platform' : 'trial'} lead`,
      data: { email: l.email, partner: l.partner, source: l.source },
      createdAt: daysAgo(createdDaysAgo),
    })
    console.log(`  + lead ${l.email}`)
  }
}

// ─── Main ────────────────────────────────────────────────────────────────────
async function main(): Promise<void> {
  const t0 = Date.now()
  console.log('→ Fe Trail seed (additive, idempotent)')
  console.log('Platform staff')
  await ensurePlatformStaff()
  console.log(`Pilot workspace (${PILOT_SLUG})`)
  const pilot = await ensurePilot()
  await ensurePilotSample(pilot.tenantId, pilot.ownerUserId)
  console.log('Leads')
  await ensureLeads(pilot.tenantId)

  const published = await db
    .select({ upi: passports.upi })
    .from(passports)
    .where(and(eq(passports.tenantId, pilot.tenantId), eq(passports.state, 'published')))
  const base = (process.env.PUBLIC_BASE_URL ?? 'http://localhost:3100').replace(/\/+$/, '')
  console.log(`\n✓ Done in ${((Date.now() - t0) / 1000).toFixed(1)} s`)
  console.log(`  pilot: ${PILOT_SLUG} · ${PILOT.name} · ${PILOT.nameZh}`)
  console.log(`  sign-ins (password ${DEMO_PASSWORD}):`)
  for (const e of [PILOT.owner.email, ...Object.values(PERSONA_EMAILS)]) console.log(`    ${e}`)
  console.log('  published passports:')
  for (const p of published) console.log(`    ${p.upi}  ${base}/p/${p.upi}`)
}

main()
  .then(() => process.exit(0))
  .catch((err: unknown) => {
    console.error('✗ seed failed:', err)
    process.exit(1)
  })
