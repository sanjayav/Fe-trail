/**
 * Fe Trail — database schema (single source of truth for tables).
 *
 * Conventions
 *  - Every tenant-scoped table has a non-null `tenantId`. Service functions in
 *    `src/server/services/*` ALWAYS filter by the caller's tenant. (Postgres RLS
 *    lands with the Supabase move; until then the service layer is the guard.)
 *  - Append-only where it matters: data_points, passport_versions,
 *    passport_events, audit_events, platform_events are never UPDATEd.
 *  - Text enums are plain `text` columns validated by the TS unions below, so
 *    adding a value never needs a migration.
 */
import { sql } from 'drizzle-orm'
import {
  bigserial,
  boolean,
  customType,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => 'bytea',
})

const id = () => uuid('id').primaryKey().defaultRandom()
const tenantId = () => uuid('tenant_id').notNull()
/** Rows created by the sample-data loader; clearing sample data deletes exactly these (demo workspaces only). */
const isSample = () => boolean('is_sample').notNull().default(false)
const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
const updatedAt = () => timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()

// ─── Enum-like unions (validated in TS, stored as text) ─────────────────────
export type Locale = 'en' | 'zh-CN'
export type TenantPlan = 'trial' | 'full'
export type LeadStatus = 'new' | 'contacted' | 'qualified' | 'trial_provisioned' | 'converted' | 'lost'
export type MembershipKind = 'internal' | 'supplier' | 'third_party' | 'customer'
export type RoleKey =
  | 'org_owner'
  | 'org_admin'
  | 'compliance_manager'
  | 'auditor'
  | 'product_admin'
  | 'data_steward'
  | 'step_owner'
  | 'contributor'
  | 'reviewer'
  | 'publisher'
  | 'brand_manager'
  | 'supplier_admin'
  | 'supplier_contributor'
  | 'lab'
  | 'verifier'
  | 'customer_viewer'
export type ScopeType = 'org' | 'product' | 'masterdata' | 'step' | 'party' | 'passport'
export type MasterdataArea = 'sites' | 'materials' | 'suppliers' | 'certificates' | 'factors'
export type ProductForm = 'hrc' | 'crc' | 'hdg' | 'plate' | 'rebar' | 'wire_rod' | 'section'
export type Route = 'bf_bof' | 'dri_eaf' | 'scrap_eaf'
export type DataSetVersion = '1.0' | '1.5' | '2.0'
export type PartyKind = 'producer' | 'supplier' | 'third_party' | 'customer'
export type PartyStatus = 'invited' | 'onboarding' | 'active' | 'suspended'
export type TaskStatus = 'open' | 'submitted' | 'accepted' | 'rejected'
export type SourceKind = 'manual' | 'supplier' | 'lab' | 'calculation' | 'erp' | 'default'
export type Verification = 'unverified' | 'self_declared' | 'reviewed' | 'third_party_verified' | 'rejected'
export type TraceKind = 'lot' | 'heat' | 'slab' | 'coil' | 'bundle'
export type PassportState = 'draft' | 'in_review' | 'approved' | 'published' | 'suspended' | 'revoked'
export type BrandPreset = 'editorial' | 'industrial' | 'technical'
/** sandbox = self-serve demo workspace; pilot = provisioned by Aeiforo / SmartESG; customer = paying */
export type TenantKind = 'sandbox' | 'pilot' | 'customer'
export type SandboxOwnerType = 'organization' | 'individual'
export type IndustryRole = 'producer' | 'supplier' | 'importer' | 'verifier' | 'other'
export type AccessRequestStatus = 'pending' | 'approved' | 'rejected' | 'cancelled'
export type AccessReviewDecision = 'pending' | 'keep' | 'revoke'

// ─── Platform ────────────────────────────────────────────────────────────────
export const tenants = pgTable('tenants', {
  id: id(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  nameZh: text('name_zh'),
  uscc: text('uscc'),
  bpnl: text('bpnl'),
  country: text('country').notNull().default('CN'),
  city: text('city'),
  address: text('address'),
  eori: text('eori'),
  website: text('website'),
  plan: text('plan').$type<TenantPlan>().notNull().default('trial'),
  status: text('status').notNull().default('active'),
  trialEndsAt: timestamp('trial_ends_at', { withTimezone: true }),
  limits: jsonb('limits').$type<{ products: number; passports: number; suppliers: number }>(),
  partner: text('partner'),
  defaultLocale: text('default_locale').$type<Locale>().notNull().default('zh-CN'),
  onboardedAt: timestamp('onboarded_at', { withTimezone: true }),
  kind: text('kind').$type<TenantKind>().notNull().default('pilot'),
  sandboxOwnerType: text('sandbox_owner_type').$type<SandboxOwnerType>(),
  industryRole: text('industry_role').$type<IndustryRole>(),
  sampleDataLoadedAt: timestamp('sample_data_loaded_at', { withTimezone: true }),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  createdAt: createdAt(),
}).enableRLS()

export const leads = pgTable('leads', {
  id: id(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  company: text('company').notNull(),
  role: text('role'),
  country: text('country'),
  phone: text('phone'),
  companySize: text('company_size'),
  products: text('products'),
  supplierCount: text('supplier_count'),
  message: text('message'),
  consent: boolean('consent').notNull().default(false),
  kind: text('kind').notNull().default('trial'), // 'trial' | 'full_platform'
  source: text('source'),
  partner: text('partner'),
  locale: text('locale'),
  tenantId: uuid('tenant_id'),
  status: text('status').$type<LeadStatus>().notNull().default('new'),
  owner: text('owner'),
  notes: text('notes'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}).enableRLS()

export const platformEvents = pgTable(
  'platform_events',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    tenantId: uuid('tenant_id'),
    actorUserId: uuid('actor_user_id'),
    type: text('type').notNull(),
    summary: text('summary').notNull(),
    data: jsonb('data').$type<Record<string, unknown>>(),
    createdAt: createdAt(),
  },
  (t) => [index('platform_events_created_idx').on(t.createdAt)],
).enableRLS()

// ─── Identity & access ───────────────────────────────────────────────────────
export const users = pgTable('users', {
  id: id(),
  isSample: isSample(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  passwordHash: text('password_hash'),
  locale: text('locale').$type<Locale>().notNull().default('zh-CN'),
  title: text('title'),
  /** 'owner' = Aeiforo staff, 'partner' = SmartESG staff, null = customer user */
  platformRole: text('platform_role').$type<'owner' | 'partner' | null>(),
  lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
  /**
   * Bumped to revoke every session of the user (password change, removal, "sign out everywhere").
   * The session JWT carries it as `sv`; a token whose `sv` differs is rejected (missing `sv` = 0).
   */
  sessionVersion: integer('session_version').notNull().default(0),
  createdAt: createdAt(),
}).enableRLS()

export const memberships = pgTable(
  'memberships',
  {
    id: id(),
    isSample: isSample(),
    tenantId: tenantId(),
    userId: uuid('user_id').notNull(),
    partyId: uuid('party_id'),
    kind: text('kind').$type<MembershipKind>().notNull().default('internal'),
    status: text('status').notNull().default('active'),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('memberships_tenant_user_uq').on(t.tenantId, t.userId)],
).enableRLS()

export const roleAssignments = pgTable(
  'role_assignments',
  {
    id: id(),
    isSample: isSample(),
    tenantId: tenantId(),
    userId: uuid('user_id').notNull(),
    role: text('role').$type<RoleKey>().notNull(),
    scopeType: text('scope_type').$type<ScopeType>().notNull().default('org'),
    /** uuid of product/step/party/passport, or MasterdataArea for 'masterdata', null for 'org' */
    scopeId: text('scope_id'),
    grantedBy: uuid('granted_by'),
    validUntil: timestamp('valid_until', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index('role_assignments_user_idx').on(t.tenantId, t.userId)],
).enableRLS()

export const invitations = pgTable('invitations', {
  id: id(),
  tenantId: tenantId(),
  email: text('email').notNull(),
  name: text('name'),
  role: text('role').$type<RoleKey>().notNull(),
  scopeType: text('scope_type').$type<ScopeType>().notNull().default('org'),
  scopeId: text('scope_id'),
  partyId: uuid('party_id'),
  kind: text('kind').$type<MembershipKind>().notNull().default('internal'),
  tokenHash: text('token_hash').notNull().unique(),
  invitedBy: uuid('invited_by'),
  locale: text('locale').$type<Locale>().notNull().default('zh-CN'),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  acceptedAt: timestamp('accepted_at', { withTimezone: true }),
  createdAt: createdAt(),
}).enableRLS()

// ─── Catalogue ───────────────────────────────────────────────────────────────
export const productFamilies = pgTable('product_families', {
  id: id(),
  isSample: isSample(),
  tenantId: tenantId(),
  name: text('name').notNull(),
  nameZh: text('name_zh'),
  form: text('form').$type<ProductForm>().notNull(),
  createdAt: createdAt(),
}).enableRLS()

export const products = pgTable('products', {
  id: id(),
  isSample: isSample(),
  tenantId: tenantId(),
  familyId: uuid('family_id'),
  name: text('name').notNull(),
  nameZh: text('name_zh'),
  gradeEn: text('grade_en').notNull(),
  gradeGb: text('grade_gb'),
  standard: text('standard'),
  cnCode: text('cn_code'),
  form: text('form').$type<ProductForm>().notNull(),
  route: text('route').$type<Route>().notNull(),
  gtin: text('gtin'),
  description: text('description'),
  descriptionZh: text('description_zh'),
  imageUrl: text('image_url'),
  defaultDataSet: text('default_data_set').$type<DataSetVersion>().notNull().default('1.5'),
  /** reference PCF for the model, t CO2e / t (sourced in presets, never hand-typed in UI) */
  referencePcf: doublePrecision('reference_pcf'),
  status: text('status').notNull().default('active'),
  createdAt: createdAt(),
}).enableRLS()

// ─── Master data ─────────────────────────────────────────────────────────────
export const parties = pgTable('parties', {
  id: id(),
  isSample: isSample(),
  tenantId: tenantId(),
  name: text('name').notNull(),
  nameZh: text('name_zh'),
  uscc: text('uscc'),
  bpnl: text('bpnl'),
  country: text('country').notNull().default('CN'),
  kind: text('kind').$type<PartyKind>().notNull(),
  /** e.g. ore_supplier, scrap_supplier, alloy_supplier, precursor_supplier, lab, verifier, importer, logistics */
  roles: text('roles')
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  parentPartyId: uuid('parent_party_id'),
  tier: integer('tier').notNull().default(1),
  status: text('status').$type<PartyStatus>().notNull().default('invited'),
  contactName: text('contact_name'),
  contactEmail: text('contact_email'),
  onboardingOwnerUserId: uuid('onboarding_owner_user_id'),
  createdAt: createdAt(),
}).enableRLS()

export const sites = pgTable('sites', {
  id: id(),
  isSample: isSample(),
  tenantId: tenantId(),
  partyId: uuid('party_id'),
  name: text('name').notNull(),
  nameZh: text('name_zh'),
  bpns: text('bpns'),
  /** mine, pellet_plant, coke_plant, blast_furnace, dri_plant, bof_shop, eaf_shop, ladle_furnace, caster, hot_strip_mill, cold_mill, coating_line, scrap_yard, warehouse, lab */
  function: text('function').notNull(),
  city: text('city'),
  country: text('country').notNull().default('CN'),
  cbamInstallationId: text('cbam_installation_id'),
  createdAt: createdAt(),
}).enableRLS()

export const materials = pgTable('materials', {
  id: id(),
  isSample: isSample(),
  tenantId: tenantId(),
  name: text('name').notNull(),
  nameZh: text('name_zh'),
  category: text('category').notNull(), // ore, pellet, coke, scrap, dri, ferroalloy, zinc, electrode, other
  supplierPartyId: uuid('supplier_party_id'),
  createdAt: createdAt(),
}).enableRLS()

export const certificates = pgTable('certificates', {
  id: id(),
  isSample: isSample(),
  tenantId: tenantId(),
  subjectType: text('subject_type').notNull(), // tenant | site | product | party
  subjectId: uuid('subject_id'),
  kind: text('kind').notNull(), // iso_9001, iso_14001, iso_50001, responsiblesteel, epd, cbam_verification, pcf_verification, mtc_3_1
  reference: text('reference').notNull(),
  issuer: text('issuer'),
  validFrom: timestamp('valid_from', { withTimezone: true }),
  validUntil: timestamp('valid_until', { withTimezone: true }),
  fileId: uuid('file_id'),
  createdAt: createdAt(),
}).enableRLS()

export const files = pgTable('files', {
  id: id(),
  isSample: isSample(),
  tenantId: uuid('tenant_id'),
  name: text('name').notNull(),
  mime: text('mime').notNull(),
  size: integer('size').notNull(),
  sha256: text('sha256').notNull(),
  bytes: bytea('bytes').notNull(),
  uploadedBy: uuid('uploaded_by'),
  createdAt: createdAt(),
}).enableRLS()

// ─── Process map ─────────────────────────────────────────────────────────────
export const processMaps = pgTable('process_maps', {
  id: id(),
  isSample: isSample(),
  tenantId: tenantId(),
  productId: uuid('product_id').notNull(),
  version: integer('version').notNull().default(1),
  routeTemplate: text('route_template').$type<Route>().notNull(),
  status: text('status').notNull().default('active'),
  createdAt: createdAt(),
}).enableRLS()

export const processSteps = pgTable('process_steps', {
  id: id(),
  isSample: isSample(),
  tenantId: tenantId(),
  mapId: uuid('map_id').notNull(),
  position: integer('position').notNull(),
  key: text('key').notNull(),
  name: text('name').notNull(),
  nameZh: text('name_zh'),
  siteId: uuid('site_id'),
  cadence: text('cadence').notNull().default('per_heat'), // per_heat | monthly | annual | once
  attributeKeys: text('attribute_keys')
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  ownerType: text('owner_type').$type<'user' | 'party'>(),
  ownerUserId: uuid('owner_user_id'),
  ownerPartyId: uuid('owner_party_id'),
  createdAt: createdAt(),
}).enableRLS()

// ─── Data collection & provenance ────────────────────────────────────────────
export const tasks = pgTable(
  'tasks',
  {
    id: id(),
    isSample: isSample(),
    tenantId: tenantId(),
    productId: uuid('product_id'),
    stepId: uuid('step_id'),
    passportId: uuid('passport_id'),
    batchRef: text('batch_ref'),
    title: text('title').notNull(),
    titleZh: text('title_zh'),
    attributeKeys: text('attribute_keys')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    assigneeType: text('assignee_type').$type<'user' | 'party'>().notNull(),
    assigneeUserId: uuid('assignee_user_id'),
    assigneePartyId: uuid('assignee_party_id'),
    delegatedFromTaskId: uuid('delegated_from_task_id'),
    status: text('status').$type<TaskStatus>().notNull().default('open'),
    reviewNote: text('review_note'),
    dueAt: timestamp('due_at', { withTimezone: true }),
    createdBy: uuid('created_by'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('tasks_assignee_party_idx').on(t.tenantId, t.assigneePartyId)],
).enableRLS()

export const dataPoints = pgTable(
  'data_points',
  {
    id: id(),
    isSample: isSample(),
    tenantId: tenantId(),
    subjectType: text('subject_type').notNull(), // product | batch | passport | party | site
    subjectId: text('subject_id').notNull(),
    attributeKey: text('attribute_key').notNull(),
    value: jsonb('value').$type<unknown>().notNull(),
    unit: text('unit'),
    locale: text('locale').$type<Locale>(),
    sourceKind: text('source_kind').$type<SourceKind>().notNull(),
    taskId: uuid('task_id'),
    submittedByUserId: uuid('submitted_by_user_id'),
    submittedByPartyId: uuid('submitted_by_party_id'),
    supersedesId: uuid('supersedes_id'),
    verification: text('verification').$type<Verification>().notNull().default('unverified'),
    verifiedBy: uuid('verified_by'),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    evidenceFileId: uuid('evidence_file_id'),
    rowHash: text('row_hash').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('data_points_subject_idx').on(t.tenantId, t.subjectType, t.subjectId, t.attributeKey)],
).enableRLS()

// ─── Trace (heat → slab → coil) ──────────────────────────────────────────────
export const traceUnits = pgTable(
  'trace_units',
  {
    id: id(),
    isSample: isSample(),
    tenantId: tenantId(),
    productId: uuid('product_id'),
    kind: text('kind').$type<TraceKind>().notNull(),
    code: text('code').notNull(),
    parentId: uuid('parent_id'),
    quantityT: doublePrecision('quantity_t'),
    attributes: jsonb('attributes').$type<Record<string, unknown>>(),
    siteId: uuid('site_id'),
    producedAt: timestamp('produced_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('trace_units_code_uq').on(t.tenantId, t.kind, t.code)],
).enableRLS()

// ─── Passports ───────────────────────────────────────────────────────────────
export const passports = pgTable('passports', {
  id: id(),
  isSample: isSample(),
  tenantId: tenantId(),
  productId: uuid('product_id').notNull(),
  dataSetVersion: text('data_set_version').$type<DataSetVersion>().notNull(),
  traceUnitId: uuid('trace_unit_id'),
  heatCode: text('heat_code'),
  batchCode: text('batch_code'),
  upi: text('upi').notNull().unique(),
  state: text('state').$type<PassportState>().notNull().default('draft'),
  currentVersion: integer('current_version').notNull().default(0),
  createdBy: uuid('created_by'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  publishedAt: timestamp('published_at', { withTimezone: true }),
}).enableRLS()

export const passportVersions = pgTable(
  'passport_versions',
  {
    id: id(),
    isSample: isSample(),
    tenantId: tenantId(),
    passportId: uuid('passport_id').notNull(),
    version: integer('version').notNull(),
    body: jsonb('body').$type<Record<string, unknown>>().notNull(),
    bodySha256: text('body_sha256').notNull(),
    signature: text('signature').notNull(),
    keyId: text('key_id').notNull(),
    changeReason: text('change_reason'),
    createdBy: uuid('created_by'),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('passport_versions_uq').on(t.passportId, t.version)],
).enableRLS()

export const passportEvents = pgTable('passport_events', {
  id: id(),
  isSample: isSample(),
  tenantId: tenantId(),
  passportId: uuid('passport_id').notNull(),
  fromState: text('from_state'),
  toState: text('to_state').notNull(),
  actorUserId: uuid('actor_user_id'),
  note: text('note'),
  createdAt: createdAt(),
}).enableRLS()

export const passportScans = pgTable('passport_scans', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  isSample: isSample(),
  passportId: uuid('passport_id').notNull(),
  tenantId: tenantId(),
  locale: text('locale'),
  audience: text('audience'),
  createdAt: createdAt(),
}).enableRLS()

// ─── Branding ────────────────────────────────────────────────────────────────
export const brandThemes = pgTable('brand_themes', {
  tenantId: uuid('tenant_id').primaryKey(),
  logoFileId: uuid('logo_file_id'),
  logoDarkFileId: uuid('logo_dark_file_id'),
  coverFileId: uuid('cover_file_id'),
  accent: text('accent').notNull().default('#2D5BD0'),
  preset: text('preset').$type<BrandPreset>().notNull().default('editorial'),
  showPlatformCredit: boolean('show_platform_credit').notNull().default(true),
  contactEmail: text('contact_email'),
  tagline: text('tagline'),
  taglineZh: text('tagline_zh'),
  updatedBy: uuid('updated_by'),
  updatedAt: updatedAt(),
}).enableRLS()

// ─── Audit (hash chain per tenant; written only via services/audit.ts) ──────
export const auditEvents = pgTable(
  'audit_events',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    tenantId: uuid('tenant_id'),
    actorUserId: uuid('actor_user_id'),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id'),
    data: jsonb('data').$type<Record<string, unknown>>(),
    prevHash: text('prev_hash').notNull(),
    hash: text('hash').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('audit_events_tenant_idx').on(t.tenantId, t.id)],
).enableRLS()

// ─── Access governance ───────────────────────────────────────────────────────
export const accessRequests = pgTable(
  'access_requests',
  {
    id: id(),
    tenantId: tenantId(),
    requesterUserId: uuid('requester_user_id').notNull(),
    role: text('role').$type<RoleKey>().notNull(),
    scopeType: text('scope_type').$type<ScopeType>().notNull().default('org'),
    scopeId: text('scope_id'),
    reason: text('reason'),
    status: text('status').$type<AccessRequestStatus>().notNull().default('pending'),
    decidedBy: uuid('decided_by'),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    decisionNote: text('decision_note'),
    createdAt: createdAt(),
  },
  (t) => [index('access_requests_tenant_idx').on(t.tenantId, t.status)],
).enableRLS()

export const accessReviews = pgTable('access_reviews', {
  id: id(),
  tenantId: tenantId(),
  name: text('name').notNull(),
  status: text('status').$type<'open' | 'closed'>().notNull().default('open'),
  createdBy: uuid('created_by'),
  dueAt: timestamp('due_at', { withTimezone: true }),
  closedAt: timestamp('closed_at', { withTimezone: true }),
  createdAt: createdAt(),
}).enableRLS()

export const accessReviewItems = pgTable(
  'access_review_items',
  {
    id: id(),
    tenantId: tenantId(),
    reviewId: uuid('review_id').notNull(),
    roleAssignmentId: uuid('role_assignment_id').notNull(),
    userId: uuid('user_id').notNull(),
    role: text('role').$type<RoleKey>().notNull(),
    scopeType: text('scope_type').$type<ScopeType>().notNull(),
    scopeId: text('scope_id'),
    decision: text('decision').$type<AccessReviewDecision>().notNull().default('pending'),
    decidedBy: uuid('decided_by'),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index('access_review_items_review_idx').on(t.reviewId)],
).enableRLS()

// ─── CBAM Copilot (beta, simulated) ──────────────────────────────────────────
export const copilotRuns = pgTable(
  'copilot_runs',
  {
    id: id(),
    tenantId: tenantId(),
    productId: uuid('product_id').notNull(),
    userId: uuid('user_id'),
    /** snapshot of the simulated report shown to the user */
    result: jsonb('result').$type<Record<string, unknown>>(),
    createdAt: createdAt(),
  },
  (t) => [index('copilot_runs_tenant_idx').on(t.tenantId)],
).enableRLS()

// ─── Rate limits (shared across serverless instances) ───────────────────────
/**
 * One row per limiter key (bucket + hashed client id): a fixed window and its hit count,
 * updated atomically by `src/lib/rate-limit.ts`. Rows past `expiresAt` are deleted opportunistically.
 */
export const rateLimits = pgTable(
  'rate_limits',
  {
    key: text('key').primaryKey(),
    windowStart: timestamp('window_start', { withTimezone: true }).notNull(),
    count: integer('count').notNull().default(0),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (t) => [index('rate_limits_expires_idx').on(t.expiresAt)],
).enableRLS()
