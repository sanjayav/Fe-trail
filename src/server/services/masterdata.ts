/**
 * Master-data service — sites, input materials, certificates and the stewards
 * who own each master-data area. Every query is tenant-scoped; every mutation
 * is audited. Permission checks live in the calling server actions.
 */
import 'server-only'
import { and, asc, desc, eq, inArray, or, sql } from 'drizzle-orm'
import { db } from '@/server/db/client'
import {
  certificates,
  files,
  materials,
  memberships,
  parties,
  products,
  roleAssignments,
  sites,
  users,
  type MasterdataArea,
} from '@/server/db/schema'
import { appendAudit } from '@/server/services/audit'
import { mintBpn } from '@/server/trust/bpn'

export interface Actor {
  tenantId: string
  userId: string
}

export const MASTERDATA_AREAS: MasterdataArea[] = ['sites', 'materials', 'suppliers', 'certificates', 'factors']

export const SITE_FUNCTIONS = [
  'mine',
  'pellet_plant',
  'coke_plant',
  'blast_furnace',
  'dri_plant',
  'bof_shop',
  'eaf_shop',
  'ladle_furnace',
  'caster',
  'hot_strip_mill',
  'cold_mill',
  'coating_line',
  'scrap_yard',
  'warehouse',
  'lab',
] as const

export const MATERIAL_CATEGORIES = [
  'ore',
  'pellet',
  'coke',
  'scrap',
  'dri',
  'ferroalloy',
  'zinc',
  'electrode',
  'other',
] as const

export const CERTIFICATE_KINDS = [
  'iso_9001',
  'iso_14001',
  'iso_50001',
  'responsiblesteel',
  'epd',
  'cbam_verification',
  'pcf_verification',
  'mtc_3_1',
] as const

export const CERT_SUBJECT_TYPES = ['tenant', 'site', 'product', 'party'] as const
export type CertSubjectType = (typeof CERT_SUBJECT_TYPES)[number]

// ─── Sites ───────────────────────────────────────────────────────────────────

export async function listSites(tenantId: string) {
  return db
    .select({ site: sites, partyName: parties.name, partyNameZh: parties.nameZh, partyKind: parties.kind })
    .from(sites)
    .leftJoin(parties, and(eq(parties.id, sites.partyId), eq(parties.tenantId, tenantId)))
    .where(eq(sites.tenantId, tenantId))
    .orderBy(asc(sites.createdAt))
}

export interface SiteInput {
  name: string
  nameZh: string | null
  function: string
  city: string | null
  country: string
  cbamInstallationId: string | null
  partyId: string | null
  bpns: string | null
}

async function partyBelongs(tenantId: string, partyId: string | null): Promise<boolean> {
  if (!partyId) return true
  const [p] = await db
    .select({ id: parties.id })
    .from(parties)
    .where(and(eq(parties.tenantId, tenantId), eq(parties.id, partyId)))
    .limit(1)
  return Boolean(p)
}

export async function upsertSite(actor: Actor, id: string | null, input: SiteInput): Promise<string | null> {
  if (!(await partyBelongs(actor.tenantId, input.partyId))) return null
  if (id) {
    const rows = await db
      .update(sites)
      .set(input)
      .where(and(eq(sites.tenantId, actor.tenantId), eq(sites.id, id)))
      .returning({ id: sites.id })
    if (rows.length === 0) return null
    await appendAudit({
      tenantId: actor.tenantId,
      actorUserId: actor.userId,
      action: 'site.updated',
      entityType: 'site',
      entityId: id,
      data: { ...input },
    })
    return id
  }
  const [row] = await db
    .insert(sites)
    .values({ tenantId: actor.tenantId, ...input })
    .returning({ id: sites.id })
  if (!row) return null
  await appendAudit({
    tenantId: actor.tenantId,
    actorUserId: actor.userId,
    action: 'site.created',
    entityType: 'site',
    entityId: row.id,
    data: { ...input },
  })
  return row.id
}

/** Mint a CX-0010 BPNS for a site that has none. Returns the BPNS. */
export async function mintSiteBpns(actor: Actor, siteId: string): Promise<string | null> {
  const [site] = await db
    .select()
    .from(sites)
    .where(and(eq(sites.tenantId, actor.tenantId), eq(sites.id, siteId)))
    .limit(1)
  if (!site) return null
  if (site.bpns) return site.bpns
  const bpns = mintBpn('S', `${actor.tenantId}:${site.id}`)
  await db
    .update(sites)
    .set({ bpns })
    .where(and(eq(sites.tenantId, actor.tenantId), eq(sites.id, siteId)))
  await appendAudit({
    tenantId: actor.tenantId,
    actorUserId: actor.userId,
    action: 'site.bpns_minted',
    entityType: 'site',
    entityId: siteId,
    data: { bpns },
  })
  return bpns
}

// ─── Materials ───────────────────────────────────────────────────────────────

export async function listMaterials(tenantId: string) {
  return db
    .select({
      material: materials,
      supplierName: parties.name,
      supplierNameZh: parties.nameZh,
      supplierTier: parties.tier,
    })
    .from(materials)
    .leftJoin(parties, and(eq(parties.id, materials.supplierPartyId), eq(parties.tenantId, tenantId)))
    .where(eq(materials.tenantId, tenantId))
    .orderBy(asc(materials.category), asc(materials.name))
}

export interface MaterialInput {
  name: string
  nameZh: string | null
  category: string
  supplierPartyId: string | null
}

export async function upsertMaterial(actor: Actor, id: string | null, input: MaterialInput): Promise<string | null> {
  if (!(await partyBelongs(actor.tenantId, input.supplierPartyId))) return null
  if (id) {
    const rows = await db
      .update(materials)
      .set(input)
      .where(and(eq(materials.tenantId, actor.tenantId), eq(materials.id, id)))
      .returning({ id: materials.id })
    if (rows.length === 0) return null
    await appendAudit({
      tenantId: actor.tenantId,
      actorUserId: actor.userId,
      action: 'material.updated',
      entityType: 'material',
      entityId: id,
      data: { ...input },
    })
    return id
  }
  const [row] = await db
    .insert(materials)
    .values({ tenantId: actor.tenantId, ...input })
    .returning({ id: materials.id })
  if (!row) return null
  await appendAudit({
    tenantId: actor.tenantId,
    actorUserId: actor.userId,
    action: 'material.created',
    entityType: 'material',
    entityId: row.id,
    data: { ...input },
  })
  return row.id
}

// ─── Certificates ────────────────────────────────────────────────────────────

export interface CertificateRow {
  id: string
  subjectType: string
  subjectId: string | null
  subjectName: string | null
  subjectNameZh: string | null
  kind: string
  reference: string
  issuer: string | null
  validFrom: Date | null
  validUntil: Date | null
  fileId: string | null
  fileName: string | null
  createdAt: Date
}

/** Certificates, optionally limited to one subject (e.g. a supplier party). */
export async function listCertificates(
  tenantId: string,
  subject?: { type: CertSubjectType; id: string },
): Promise<CertificateRow[]> {
  const where = subject
    ? and(
        eq(certificates.tenantId, tenantId),
        eq(certificates.subjectType, subject.type),
        eq(certificates.subjectId, subject.id),
      )
    : eq(certificates.tenantId, tenantId)
  const rows = await db
    .select({ c: certificates, fileName: files.name })
    .from(certificates)
    .leftJoin(files, and(eq(files.id, certificates.fileId), eq(files.tenantId, tenantId)))
    .where(where)
    .orderBy(asc(certificates.validUntil), desc(certificates.createdAt))

  const ids = (t: string) =>
    rows.filter((r) => r.c.subjectType === t && r.c.subjectId).map((r) => r.c.subjectId as string)
  const [siteRows, productRows, partyRows] = await Promise.all([
    ids('site').length
      ? db
          .select({ id: sites.id, name: sites.name, nameZh: sites.nameZh })
          .from(sites)
          .where(and(eq(sites.tenantId, tenantId), inArray(sites.id, ids('site'))))
      : Promise.resolve([]),
    ids('product').length
      ? db
          .select({ id: products.id, name: products.name, nameZh: products.nameZh })
          .from(products)
          .where(and(eq(products.tenantId, tenantId), inArray(products.id, ids('product'))))
      : Promise.resolve([]),
    ids('party').length
      ? db
          .select({ id: parties.id, name: parties.name, nameZh: parties.nameZh })
          .from(parties)
          .where(and(eq(parties.tenantId, tenantId), inArray(parties.id, ids('party'))))
      : Promise.resolve([]),
  ])
  const names = new Map<string, { name: string; nameZh: string | null }>()
  for (const r of [...siteRows, ...productRows, ...partyRows]) names.set(r.id, { name: r.name, nameZh: r.nameZh })

  return rows.map(({ c, fileName }) => ({
    id: c.id,
    subjectType: c.subjectType,
    subjectId: c.subjectId,
    subjectName: c.subjectId ? (names.get(c.subjectId)?.name ?? null) : null,
    subjectNameZh: c.subjectId ? (names.get(c.subjectId)?.nameZh ?? null) : null,
    kind: c.kind,
    reference: c.reference,
    issuer: c.issuer,
    validFrom: c.validFrom,
    validUntil: c.validUntil,
    fileId: c.fileId,
    fileName: fileName ?? null,
    createdAt: c.createdAt,
  }))
}

export interface CertificateInput {
  subjectType: CertSubjectType
  subjectId: string | null
  kind: string
  reference: string
  issuer: string | null
  validFrom: Date | null
  validUntil: Date | null
  fileId: string | null
}

async function subjectBelongs(tenantId: string, type: CertSubjectType, id: string | null): Promise<boolean> {
  if (type === 'tenant') return true
  if (!id) return false
  const rows =
    type === 'site'
      ? await db
          .select({ id: sites.id })
          .from(sites)
          .where(and(eq(sites.tenantId, tenantId), eq(sites.id, id)))
          .limit(1)
      : type === 'product'
        ? await db
            .select({ id: products.id })
            .from(products)
            .where(and(eq(products.tenantId, tenantId), eq(products.id, id)))
            .limit(1)
        : await db
            .select({ id: parties.id })
            .from(parties)
            .where(and(eq(parties.tenantId, tenantId), eq(parties.id, id)))
            .limit(1)
  return rows.length > 0
}

export async function upsertCertificate(
  actor: Actor,
  id: string | null,
  input: CertificateInput,
): Promise<string | null> {
  const subjectId = input.subjectType === 'tenant' ? actor.tenantId : input.subjectId
  if (!(await subjectBelongs(actor.tenantId, input.subjectType, subjectId))) return null
  const values = { ...input, subjectId }
  if (id) {
    const patch = input.fileId ? values : { ...values, fileId: undefined }
    const rows = await db
      .update(certificates)
      .set(patch)
      .where(and(eq(certificates.tenantId, actor.tenantId), eq(certificates.id, id)))
      .returning({ id: certificates.id })
    if (rows.length === 0) return null
    await appendAudit({
      tenantId: actor.tenantId,
      actorUserId: actor.userId,
      action: 'certificate.updated',
      entityType: 'certificate',
      entityId: id,
      data: {
        ...values,
        validFrom: input.validFrom?.toISOString() ?? null,
        validUntil: input.validUntil?.toISOString() ?? null,
      },
    })
    return id
  }
  const [row] = await db
    .insert(certificates)
    .values({ tenantId: actor.tenantId, ...values })
    .returning({ id: certificates.id })
  if (!row) return null
  await appendAudit({
    tenantId: actor.tenantId,
    actorUserId: actor.userId,
    action: 'certificate.created',
    entityType: 'certificate',
    entityId: row.id,
    data: {
      ...values,
      validFrom: input.validFrom?.toISOString() ?? null,
      validUntil: input.validUntil?.toISOString() ?? null,
    },
  })
  return row.id
}

// ─── Stewards ────────────────────────────────────────────────────────────────

export interface StewardRow {
  assignmentId: string
  userId: string
  name: string
  email: string
  area: MasterdataArea | 'all'
  partyId: string | null
  partyName: string | null
  partyNameZh: string | null
  validUntil: Date | null
}

export async function listStewards(tenantId: string): Promise<StewardRow[]> {
  const rows = await db
    .select({
      assignmentId: roleAssignments.id,
      userId: users.id,
      name: users.name,
      email: users.email,
      scopeType: roleAssignments.scopeType,
      scopeId: roleAssignments.scopeId,
      validUntil: roleAssignments.validUntil,
      partyId: memberships.partyId,
      partyName: parties.name,
      partyNameZh: parties.nameZh,
    })
    .from(roleAssignments)
    .innerJoin(users, eq(users.id, roleAssignments.userId))
    .leftJoin(memberships, and(eq(memberships.userId, users.id), eq(memberships.tenantId, tenantId)))
    .leftJoin(parties, and(eq(parties.id, memberships.partyId), eq(parties.tenantId, tenantId)))
    .where(
      and(
        eq(roleAssignments.tenantId, tenantId),
        eq(roleAssignments.role, 'data_steward'),
        or(eq(roleAssignments.scopeType, 'masterdata'), eq(roleAssignments.scopeType, 'org')),
      ),
    )
    .orderBy(asc(users.name))
  return rows.map((r) => ({
    assignmentId: r.assignmentId,
    userId: r.userId,
    name: r.name,
    email: r.email,
    area: r.scopeType === 'org' ? 'all' : ((r.scopeId ?? 'sites') as MasterdataArea),
    partyId: r.partyId ?? null,
    partyName: r.partyName ?? null,
    partyNameZh: r.partyNameZh ?? null,
    validUntil: r.validUntil,
  }))
}

/** Every active member of the tenant (internal and external), for delegation pickers. */
export async function listAllMembers(tenantId: string) {
  return db
    .select({
      userId: users.id,
      name: users.name,
      email: users.email,
      kind: memberships.kind,
      partyId: memberships.partyId,
      partyName: parties.name,
      partyNameZh: parties.nameZh,
    })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .leftJoin(parties, and(eq(parties.id, memberships.partyId), eq(parties.tenantId, tenantId)))
    .where(and(eq(memberships.tenantId, tenantId), eq(memberships.status, 'active')))
    .orderBy(sql`${memberships.kind} = 'internal' desc`, asc(users.name))
}

export async function assignSteward(
  actor: Actor,
  area: MasterdataArea,
  userId: string,
): Promise<'ok' | 'exists' | 'not_member'> {
  const [member] = await db
    .select({ id: memberships.id })
    .from(memberships)
    .where(and(eq(memberships.tenantId, actor.tenantId), eq(memberships.userId, userId)))
    .limit(1)
  if (!member) return 'not_member'
  const [existing] = await db
    .select({ id: roleAssignments.id })
    .from(roleAssignments)
    .where(
      and(
        eq(roleAssignments.tenantId, actor.tenantId),
        eq(roleAssignments.userId, userId),
        eq(roleAssignments.role, 'data_steward'),
        eq(roleAssignments.scopeType, 'masterdata'),
        eq(roleAssignments.scopeId, area),
      ),
    )
    .limit(1)
  if (existing) return 'exists'
  const [row] = await db
    .insert(roleAssignments)
    .values({
      tenantId: actor.tenantId,
      userId,
      role: 'data_steward',
      scopeType: 'masterdata',
      scopeId: area,
      grantedBy: actor.userId,
    })
    .returning({ id: roleAssignments.id })
  await appendAudit({
    tenantId: actor.tenantId,
    actorUserId: actor.userId,
    action: 'role.granted',
    entityType: 'role_assignment',
    entityId: row?.id,
    data: { userId, role: 'data_steward', scopeType: 'masterdata', scopeId: area },
  })
  return 'ok'
}

export async function revokeSteward(actor: Actor, assignmentId: string, area: string): Promise<boolean> {
  const rows = await db
    .delete(roleAssignments)
    .where(
      and(
        eq(roleAssignments.tenantId, actor.tenantId),
        eq(roleAssignments.id, assignmentId),
        eq(roleAssignments.role, 'data_steward'),
        eq(roleAssignments.scopeType, 'masterdata'),
        // the permission check was made for this area — never revoke another area's steward
        eq(roleAssignments.scopeId, area),
      ),
    )
    .returning({ id: roleAssignments.id, userId: roleAssignments.userId, scopeId: roleAssignments.scopeId })
  const row = rows[0]
  if (!row) return false
  await appendAudit({
    tenantId: actor.tenantId,
    actorUserId: actor.userId,
    action: 'role.revoked',
    entityType: 'role_assignment',
    entityId: row.id,
    data: { userId: row.userId, role: 'data_steward', scopeType: 'masterdata', scopeId: row.scopeId },
  })
  return true
}

/** Lightweight option lists for subject pickers. */
export async function subjectOptions(tenantId: string) {
  const [s, p, pa] = await Promise.all([
    db
      .select({ id: sites.id, name: sites.name, nameZh: sites.nameZh })
      .from(sites)
      .where(eq(sites.tenantId, tenantId))
      .orderBy(asc(sites.name)),
    db
      .select({ id: products.id, name: products.name, nameZh: products.nameZh })
      .from(products)
      .where(eq(products.tenantId, tenantId))
      .orderBy(asc(products.name)),
    db
      .select({ id: parties.id, name: parties.name, nameZh: parties.nameZh, kind: parties.kind })
      .from(parties)
      .where(eq(parties.tenantId, tenantId))
      .orderBy(asc(parties.name)),
  ])
  return { sites: s, products: p, parties: pa }
}
