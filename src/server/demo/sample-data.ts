/**
 * Sample data — a complete, 100 % fictional steel supply chain loaded into ANY
 * tenant (self-serve sandboxes, admin-provisioned pilots, the seed's pilot).
 *
 *   loadSampleData()   → producer sites, tier-1/2 suppliers, lab, verifier, EU
 *                        customer, 3 products, process maps, heats → slabs →
 *                        coils, provenance-tracked data points, tasks in every
 *                        state, 2 signed published passports, 1 in review,
 *                        1 draft, scans, brand theme and 6 "view as" personas.
 *   clearSampleData()  → deletes exactly the tenant's `isSample` rows.
 *   resetWorkspace()   → sandbox only: deletes everything except the owners,
 *                        the tenant row and the audit chain.
 *
 * Every row written here has `isSample: true` (brand_themes has no flag — it is
 * only created when the tenant has none). No real company, brand, certificate
 * or document number appears: producer "Aeiforo Works" (艾弗罗基地), suppliers
 * Northbrook Pellet, Redstone Ridge Mining, Silverpeak Ferroalloys, Loopline
 * Metals, Blackriver Coking Coal, Whitecliff Limestone, Lumen Zinc; lab Calibra
 * Testing; verifier Northwind Carbon Assurance; customer Lindenfeld Components.
 * Identifiers are structurally valid (USCC GB 32100, BPN CX-0010, GS1
 * restricted-circulation GTINs) but belong to nobody.
 *
 * Performance: all ids are generated client-side, so phase 1 is ONE transaction
 * of pipelined bulk inserts; phase 2 signs the two published passports in
 * parallel. Target < 12 s on Neon (serverless limit); typically 1–3 s.
 *
 * Pure server code: no `next/*`, no `server-only` (the seed runs it under tsx).
 */
import { randomUUID } from 'node:crypto'
import { and, eq, inArray, like, or, sql } from 'drizzle-orm'
import { ATTRIBUTES, ATTRIBUTE_BY_KEY, DATA_SETS, performanceClass } from '@/domain/datasets'
import { OPTIONAL_STEPS, ROUTE_TEMPLATES, type StepTemplate } from '@/domain/process-templates'
import { db } from '@/server/db/client'
import {
  brandThemes,
  certificates,
  dataPoints,
  files,
  materials,
  memberships,
  parties,
  passportEvents,
  passportScans,
  passports,
  processMaps,
  processSteps,
  productFamilies,
  products,
  roleAssignments,
  sites,
  tasks,
  tenants,
  traceUnits,
  users,
  type DataSetVersion,
  type Locale,
  type MembershipKind,
  type PassportState,
  type RoleKey,
  type ScopeType,
  type SourceKind,
  type TaskStatus,
  type Verification,
} from '@/server/db/schema'
import { appendAudit } from '@/server/services/audit'
import { canonicalRow, toStoredValue } from '@/server/services/datapoints'
import { issuePassportVersion } from '@/server/services/passport-issue'
import { recordPlatformEvent } from '@/server/services/platform-events'
import { mintBpn } from '@/server/trust/bpn'
import { sha256Hex } from '@/server/trust/sign'
import { buildUscc } from '@/server/trust/uscc'
import { gtin14, makeSampleLogo, makeSamplePdf } from './documents'
import { PERSONA_KEYS, personaEmail, unusablePasswordHash, type PersonaKey } from './personas'

const DAY = 24 * 60 * 60 * 1000

export class SampleDataError extends Error {
  constructor(public code: 'tenant_not_found' | 'already_loaded' | 'not_sandbox') {
    super(code)
    this.name = 'SampleDataError'
  }
}

export interface LoadSampleDataInput {
  tenantId: string
  /** The workspace's real owner (owns producer steps, creates records). Null when the owner hasn't joined yet. */
  ownerUserId: string | null
  locale: Locale
  /** Who triggered the load (audit actor). Defaults to `ownerUserId`. */
  actorUserId?: string | null
  /** Seed only: friendly persona emails (default `key+slug@sample.fetrail.invalid`). */
  personaEmails?: Partial<Record<PersonaKey, string>>
  /** Seed only: a real bcrypt hash so pilot personas can sign in (default: unusable). */
  personaPasswordHash?: string
}

export interface LoadSampleDataResult {
  ms: number
  personas: { key: PersonaKey; userId: string; email: string; name: string }[]
  passports: { upi: string; state: PassportState }[]
  counts: Record<string, number>
}

// ─── Fictional world ─────────────────────────────────────────────────────────

const PERSONA_DEFS: Record<
  PersonaKey,
  { name: string; title: string; locale: Locale | 'input'; kind: MembershipKind; party: string | null }
> = {
  product: {
    name: '陈晓梅',
    title: 'Product Manager, Hot-rolled Flat · 热轧板卷产品经理',
    locale: 'input',
    kind: 'internal',
    party: null,
  },
  reviewer: {
    name: '孙丽',
    title: 'Head of Quality & Compliance · 质量合规部部长',
    locale: 'input',
    kind: 'internal',
    party: null,
  },
  supplier: {
    name: '马志强',
    title: 'Sales & Compliance Manager, Northbrook Pellet · 北溪球团销售合规经理',
    locale: 'zh-CN',
    kind: 'supplier',
    party: 'pellet',
  },
  subsupplier: {
    name: 'Emma Clarke',
    title: 'Sustainability Lead, Redstone Ridge Mining',
    locale: 'en',
    kind: 'supplier',
    party: 'mine',
  },
  lab: {
    name: '黄静',
    title: 'Metallurgical Lab Supervisor, Calibra Testing · 卡利博检测冶金实验室主管',
    locale: 'zh-CN',
    kind: 'third_party',
    party: 'lab',
  },
  importer: {
    name: 'Lena Hartmann',
    title: 'CBAM & Product Compliance, Lindenfeld Components',
    locale: 'en',
    kind: 'customer',
    party: 'customer',
  },
}

type PartyKey =
  'producer' | 'pellet' | 'mine' | 'alloy' | 'scrap' | 'coal' | 'limestone' | 'zinc' | 'lab' | 'verifier' | 'customer'

interface PartyDef {
  k: PartyKey
  name: string
  nameZh: string | null
  uscc: string | null
  country: string
  kind: 'producer' | 'supplier' | 'third_party' | 'customer'
  roles: string[]
  tier: number
  parent?: PartyKey
  status: 'invited' | 'onboarding' | 'active'
  contactName: string
  contactEmail: string
  day: number
}

const SUPPLY_PARTIES: (PartyDef & { k: Exclude<PartyKey, 'producer'> })[] = [
  {
    k: 'pellet',
    name: 'Northbrook Pellet Co., Ltd.',
    nameZh: '北溪球团有限公司',
    uscc: buildUscc('130283', '5A7Q2K19'),
    country: 'CN',
    kind: 'supplier',
    roles: ['pellet_supplier', 'ore_supplier'],
    tier: 1,
    status: 'active',
    contactName: '马志强',
    contactEmail: 'compliance@northbrook-pellet.example',
    day: 27,
  },
  {
    k: 'mine',
    name: 'Redstone Ridge Mining Pty Ltd',
    nameZh: '赤岭矿业有限公司',
    uscc: null,
    country: 'AU',
    kind: 'supplier',
    roles: ['ore_supplier'],
    tier: 2,
    parent: 'pellet',
    status: 'onboarding',
    contactName: 'Emma Clarke',
    contactEmail: 'sustainability@redstone-ridge.example',
    day: 21,
  },
  {
    k: 'alloy',
    name: 'Silverpeak Ferroalloys Co., Ltd.',
    nameZh: '银峰铁合金有限公司',
    uscc: buildUscc('640200', '6B3M8T24'),
    country: 'CN',
    kind: 'supplier',
    roles: ['alloy_supplier', 'precursor_supplier'],
    tier: 1,
    status: 'active',
    contactName: '杨海波',
    contactEmail: 'technical@silverpeak-alloys.example',
    day: 26,
  },
  {
    k: 'scrap',
    name: 'Loopline Metals Recycling Co., Ltd.',
    nameZh: '环链再生金属有限公司',
    uscc: buildUscc('130207', '7C5N1W36'),
    country: 'CN',
    kind: 'supplier',
    roles: ['scrap_supplier'],
    tier: 1,
    status: 'invited',
    contactName: '周涛',
    contactEmail: 'scrap@loopline-metals.example',
    day: 6,
  },
  {
    k: 'coal',
    name: 'Blackriver Coking Coal Co., Ltd.',
    nameZh: '墨河焦煤有限公司',
    uscc: buildUscc('140100', '8D2P4X57'),
    country: 'CN',
    kind: 'supplier',
    roles: ['coke_supplier'],
    tier: 1,
    status: 'active',
    contactName: '郭建华',
    contactEmail: 'sales@blackriver-coal.example',
    day: 25,
  },
  {
    k: 'limestone',
    name: 'Whitecliff Limestone Co., Ltd.',
    nameZh: '白崖石灰石有限公司',
    uscc: buildUscc('130208', '9E6R3Y68'),
    country: 'CN',
    kind: 'supplier',
    roles: [],
    tier: 1,
    status: 'active',
    contactName: '吴芳',
    contactEmail: 'info@whitecliff-lime.example',
    day: 25,
  },
  {
    k: 'zinc',
    name: 'Lumen Zinc Industries Co., Ltd.',
    nameZh: '明锌实业有限公司',
    uscc: buildUscc('530800', '4F8T5U71'),
    country: 'CN',
    kind: 'supplier',
    roles: ['zinc_supplier'],
    tier: 1,
    status: 'active',
    contactName: '段明',
    contactEmail: 'export@lumen-zinc.example',
    day: 24,
  },
  {
    k: 'lab',
    name: 'Calibra Testing Laboratory Co., Ltd.',
    nameZh: '卡利博检测技术有限公司',
    uscc: buildUscc('120116', '3G1U7W82'),
    country: 'CN',
    kind: 'third_party',
    roles: ['lab'],
    tier: 1,
    status: 'active',
    contactName: '黄静',
    contactEmail: 'lab@calibra-testing.example',
    day: 27,
  },
  {
    k: 'verifier',
    name: 'Northwind Carbon Assurance GmbH',
    nameZh: '北风碳核查有限公司',
    uscc: null,
    country: 'DE',
    kind: 'third_party',
    roles: ['verifier'],
    tier: 1,
    status: 'active',
    contactName: 'Jonas Lindqvist',
    contactEmail: 'verify@northwind-assurance.example',
    day: 12,
  },
  {
    k: 'customer',
    name: 'Lindenfeld Components GmbH',
    nameZh: '林登菲尔德构件有限公司',
    uscc: null,
    country: 'DE',
    kind: 'customer',
    roles: ['importer'],
    tier: 1,
    status: 'active',
    contactName: 'Lena Hartmann',
    contactEmail: 'cbam@lindenfeld-components.example',
    day: 20,
  },
]

const INST = { main: 'CN-SAMPLE-INST-0001', harbour: 'CN-SAMPLE-INST-0002', east: 'CN-SAMPLE-INST-0003' }

const SITE_DEFS: {
  k: string
  name: string
  nameZh: string
  fn: string
  city: string
  country?: string
  inst: string | null
  party?: PartyKey
}[] = [
  {
    k: 'yard',
    name: 'Aeiforo Works · Raw materials yard',
    nameZh: '艾弗罗基地 · 原料场',
    fn: 'warehouse',
    city: 'Hengyuan, Hebei',
    inst: INST.main,
  },
  {
    k: 'bf2',
    name: 'Aeiforo Works · Blast furnace No. 2 (2,650 m³)',
    nameZh: '艾弗罗基地 · 2号高炉（2650 m³）',
    fn: 'blast_furnace',
    city: 'Hengyuan, Hebei',
    inst: INST.main,
  },
  {
    k: 'bof',
    name: 'Aeiforo Works · BOF shop (3 × 80 t)',
    nameZh: '艾弗罗基地 · 转炉炼钢车间（3×80 吨）',
    fn: 'bof_shop',
    city: 'Hengyuan, Hebei',
    inst: INST.main,
  },
  {
    k: 'lf',
    name: 'Aeiforo Works · LF ladle furnace No. 1',
    nameZh: '艾弗罗基地 · 1号 LF 钢包精炼炉',
    fn: 'ladle_furnace',
    city: 'Hengyuan, Hebei',
    inst: INST.main,
  },
  {
    k: 'caster',
    name: 'Aeiforo Works · Slab caster No. 2',
    nameZh: '艾弗罗基地 · 2号板坯连铸机',
    fn: 'caster',
    city: 'Hengyuan, Hebei',
    inst: INST.main,
  },
  {
    k: 'hsm',
    name: 'Aeiforo Works · 1780 mm hot strip mill',
    nameZh: '艾弗罗基地 · 1780 热连轧产线',
    fn: 'hot_strip_mill',
    city: 'Hengyuan, Hebei',
    inst: INST.main,
  },
  {
    k: 'lab',
    name: 'Aeiforo Works · Quality inspection centre',
    nameZh: '艾弗罗基地 · 质检中心',
    fn: 'lab',
    city: 'Hengyuan, Hebei',
    inst: null,
  },
  {
    k: 'cold',
    name: 'Harbour Works · Pickling & cold-rolling line',
    nameZh: '临港基地 · 酸洗冷轧联合机组',
    fn: 'cold_mill',
    city: 'Hengyuan Port, Hebei',
    inst: INST.harbour,
  },
  {
    k: 'hdgLine',
    name: 'Harbour Works · Hot-dip galvanising line No. 1',
    nameZh: '临港基地 · 1号热镀锌线',
    fn: 'coating_line',
    city: 'Hengyuan Port, Hebei',
    inst: INST.harbour,
  },
  {
    k: 'eaf',
    name: 'Eastfield Works · 100 t electric arc furnace',
    nameZh: '东郊分厂 · 100 吨电弧炉',
    fn: 'eaf_shop',
    city: 'Hengyuan East, Hebei',
    inst: INST.east,
  },
  {
    k: 'eafLf',
    name: 'Eastfield Works · LF ladle furnace',
    nameZh: '东郊分厂 · LF 钢包精炼炉',
    fn: 'ladle_furnace',
    city: 'Hengyuan East, Hebei',
    inst: INST.east,
  },
  {
    k: 'billet',
    name: 'Eastfield Works · Billet caster',
    nameZh: '东郊分厂 · 方坯连铸机',
    fn: 'caster',
    city: 'Hengyuan East, Hebei',
    inst: INST.east,
  },
  {
    k: 'bar',
    name: 'Eastfield Works · Bar & rebar rolling mill',
    nameZh: '东郊分厂 · 棒材轧钢厂',
    fn: 'hot_strip_mill',
    city: 'Hengyuan East, Hebei',
    inst: INST.east,
  },
  {
    k: 'pelletPlant',
    name: 'Northbrook Pellet · Belt-type pellet plant',
    nameZh: '北溪球团 · 带式焙烧球团厂',
    fn: 'pellet_plant',
    city: 'Northbrook, Hebei',
    inst: 'CN-SAMPLE-INST-0004',
    party: 'pellet',
  },
  {
    k: 'mine',
    name: 'Redstone Ridge · Ridge Hill iron ore mine',
    nameZh: '赤岭矿业 · 岭山铁矿',
    fn: 'mine',
    city: 'Western Australia',
    country: 'AU',
    inst: null,
    party: 'mine',
  },
  {
    k: 'scrapYard',
    name: 'Loopline Metals · Scrap processing yard',
    nameZh: '环链再生 · 废钢加工基地',
    fn: 'scrap_yard',
    city: 'Hengyuan East, Hebei',
    inst: null,
    party: 'scrap',
  },
]

const MATERIAL_DEFS: { name: string; nameZh: string; category: string; party: PartyKey }[] = [
  {
    name: 'Iron ore pellets (fluxed, 65 % Fe)',
    nameZh: '熔剂性球团矿（TFe 65%）',
    category: 'pellet',
    party: 'pellet',
  },
  { name: 'Iron ore fines (Ridge Hill blend)', nameZh: '铁矿粉（岭山混合粉）', category: 'ore', party: 'mine' },
  { name: 'Coking coal (low-volatile)', nameZh: '主焦煤（低挥发分）', category: 'coke', party: 'coal' },
  { name: 'Limestone (flux, CaO ≥ 52 %)', nameZh: '石灰石熔剂（CaO ≥ 52%）', category: 'other', party: 'limestone' },
  { name: 'Ferromanganese HC FeMn78', nameZh: '高碳锰铁 FeMn78', category: 'ferroalloy', party: 'alloy' },
  { name: 'Ferrosilicon FeSi75', nameZh: '硅铁 FeSi75', category: 'ferroalloy', party: 'alloy' },
  {
    name: 'Purchased steel scrap (HMS 1&2, shredded)',
    nameZh: '外购废钢（重废、破碎料）',
    category: 'scrap',
    party: 'scrap',
  },
  { name: 'Zinc ingot SHG 99.995 %', nameZh: '0# 锌锭（99.995%）', category: 'zinc', party: 'zinc' },
]

type ProductKey = 'hrc' | 'hdg' | 'rebar'
const PRODUCT_DEFS: {
  k: ProductKey
  family: 'hr' | 'coated' | 'long'
  name: string
  nameZh: string
  gradeEn: string
  gradeGb: string
  standard: string
  cnCode: string
  form: 'hrc' | 'hdg' | 'rebar'
  route: 'bf_bof' | 'scrap_eaf'
  gtin: string
  defaultDataSet: DataSetVersion
  referencePcf: number
  description: string
  descriptionZh: string
}[] = [
  {
    k: 'hrc',
    family: 'hr',
    name: 'Hot-rolled coil S355JR',
    nameZh: '热轧卷板 Q355B',
    gradeEn: 'S355JR',
    gradeGb: 'Q355B',
    standard: 'GB/T 1591-2018 · EN 10025-2:2019',
    cnCode: '7208 39 00',
    form: 'hrc',
    route: 'bf_bof',
    gtin: gtin14('0200001000001'),
    defaultDataSet: '1.5',
    referencePcf: 2.1,
    description:
      'Sample product. Structural hot-rolled coil, 2.0–2.95 mm × 1,000–1,600 mm, rolled on the 1780 mm hot strip mill at Aeiforo Works and shipped with EN 10204 3.1 certificates.',
    descriptionZh:
      '示例产品。结构用热轧卷板，厚度 2.0–2.95 mm，宽度 1000–1600 mm，艾弗罗基地 1780 热连轧产线生产，随附 EN 10204 3.1 质量证明书。',
  },
  {
    k: 'hdg',
    family: 'coated',
    name: 'Hot-dip galvanised coil DX51D+Z',
    nameZh: '热镀锌卷 DX51D+Z',
    gradeEn: 'DX51D+Z275',
    gradeGb: 'DX51D+Z',
    standard: 'GB/T 2518-2019 · EN 10346:2015',
    cnCode: '7210 49 00',
    form: 'hdg',
    route: 'bf_bof',
    gtin: gtin14('0200001000002'),
    defaultDataSet: '2.0',
    referencePcf: 2.4,
    description:
      'Sample product. Hot-dip galvanised coil for forming and construction, 0.4–2.0 mm, Z275 coating, processed on the Harbour Works pickling, cold-rolling and galvanising lines.',
    descriptionZh: '示例产品。成形及建筑用热镀锌卷，厚度 0.4–2.0 mm，锌层 Z275，于临港基地酸轧及热镀锌机组加工。',
  },
  {
    k: 'rebar',
    family: 'long',
    name: 'Reinforcing bar B500B',
    nameZh: '热轧带肋钢筋 HRB400E',
    gradeEn: 'B500B',
    gradeGb: 'HRB400E',
    standard: 'GB/T 1499.2-2024 · BS 4449:2005+A3:2016',
    cnCode: '7214 20 00',
    form: 'rebar',
    route: 'scrap_eaf',
    gtin: gtin14('0200001000003'),
    defaultDataSet: '1.0',
    referencePcf: 0.7,
    description:
      'Sample product. Seismic-grade ribbed reinforcing bar, Ø12–32 mm, melted from 100 % scrap in the Eastfield Works electric arc furnace.',
    descriptionZh: '示例产品。抗震热轧带肋钢筋，直径 12–32 mm，东郊分厂电弧炉全废钢冶炼。',
  },
]

interface HeatSpec {
  code: string
  day: number
  chem: { c: number; mn: number; si: number; p: number; s: number; cu: number; cev: number }
  coils: { serial: string; reh: number; rm: number; a: number }[]
  cbam: { direct: number; indirect: number; precursor: number }
  rc: { total: number; pre: number; post: number }
}

const HRC_HEATS: HeatSpec[] = [
  {
    code: 'H26-3K1187',
    day: 18,
    chem: { c: 0.16, mn: 1.38, si: 0.21, p: 0.014, s: 0.006, cu: 0.03, cev: 0.41 },
    coils: [
      { serial: '05523', reh: 382, rm: 528, a: 24 },
      { serial: '05524', reh: 376, rm: 521, a: 25 },
      { serial: '05525', reh: 389, rm: 534, a: 23 },
    ],
    cbam: { direct: 1.86, indirect: 0.17, precursor: 0.21 },
    rc: { total: 14, pre: 6, post: 8 },
  },
  {
    code: 'H26-3K1192',
    day: 16,
    chem: { c: 0.15, mn: 1.41, si: 0.23, p: 0.016, s: 0.005, cu: 0.02, cev: 0.4 },
    coils: [
      { serial: '05529', reh: 371, rm: 517, a: 25 },
      { serial: '05530', reh: 379, rm: 525, a: 24 },
      { serial: '05531', reh: 384, rm: 530, a: 24 },
    ],
    cbam: { direct: 1.88, indirect: 0.17, precursor: 0.21 },
    rc: { total: 13.5, pre: 5.7, post: 7.8 },
  },
  {
    code: 'H26-3K1203',
    day: 7,
    chem: { c: 0.17, mn: 1.35, si: 0.19, p: 0.013, s: 0.007, cu: 0.03, cev: 0.41 },
    coils: [
      { serial: '05561', reh: 386, rm: 532, a: 23 },
      { serial: '05562', reh: 391, rm: 538, a: 24 },
      { serial: '05563', reh: 380, rm: 527, a: 24 },
    ],
    cbam: { direct: 1.84, indirect: 0.16, precursor: 0.21 },
    rc: { total: 14.6, pre: 6.3, post: 8.3 },
  },
]

const MTC_KEYS = [
  'chemistry.c',
  'chemistry.mn',
  'chemistry.si',
  'chemistry.p',
  'chemistry.s',
  'chemistry.cu',
  'chemistry.cev',
  'chemistry.soc',
  'mechanical.yield',
  'mechanical.tensile',
  'mechanical.elongation',
  'certificates.mtc',
]

const PCF_METHOD = 'ISO 14067:2018, cradle-to-gate, mass-balanced BF-BOF / EAF routes'

/** `FT-<SLUG3>-<HEAT>-<UNIT>` like services/passports.ts buildUpi (A–Z 0–9 per segment). */
function sampleUpi(slug: string, heat: string, unit: string): string {
  const seg = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]+/g, '')
  const s3 = (seg(slug).slice(0, 3) || 'ORG').padEnd(3, 'X')
  return ['FT', s3, seg(heat), seg(unit)].join('-')
}

// ─── Load ────────────────────────────────────────────────────────────────────

type Row<T extends { $inferInsert: unknown }> = T['$inferInsert']

export async function loadSampleData(input: LoadSampleDataInput): Promise<LoadSampleDataResult> {
  const started = Date.now()
  const { tenantId: T, ownerUserId, locale } = input
  const NOW = started

  const [tenant] = await db
    .select({
      id: tenants.id,
      slug: tenants.slug,
      name: tenants.name,
      nameZh: tenants.nameZh,
      uscc: tenants.uscc,
      bpnl: tenants.bpnl,
      country: tenants.country,
      sampleDataLoadedAt: tenants.sampleDataLoadedAt,
    })
    .from(tenants)
    .where(eq(tenants.id, T))
    .limit(1)
  if (!tenant) throw new SampleDataError('tenant_not_found')
  if (tenant.sampleDataLoadedAt) throw new SampleDataError('already_loaded')

  /** Shanghai wall-clock time `d` days ago (negative = future). */
  const at = (daysAgo: number, hour = 10, minute = 0): Date => {
    const d = new Date(NOW - daysAgo * DAY)
    d.setUTCHours(hour - 8, minute, 0, 0)
    if (d.getTime() > NOW && daysAgo >= 0) return new Date(NOW - 60_000)
    return d
  }
  // Deterministic PRNG so every load looks the same.
  let rngState = 0x5eed1234
  const rand = (): number => {
    rngState = (rngState + 0x6d2b79f5) | 0
    let t = rngState
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const S0 = { isSample: true as const, tenantId: T }

  // ── Personas (users + memberships + grants) ───────────────────────────────
  const U = Object.fromEntries(PERSONA_KEYS.map((k) => [k, randomUUID()])) as Record<PersonaKey, string>
  const OWNER = ownerUserId ?? U.product
  const R = U.reviewer
  const personaRows: Row<typeof users>[] = PERSONA_KEYS.map((k) => {
    const d = PERSONA_DEFS[k]
    return {
      id: U[k],
      isSample: true,
      email: (input.personaEmails?.[k] ?? personaEmail(k, tenant.slug)).toLowerCase(),
      name: d.name,
      title: d.title,
      locale: d.locale === 'input' ? locale : d.locale,
      passwordHash: input.personaPasswordHash ?? unusablePasswordHash(),
      platformRole: null,
      createdAt: at(30, 12),
    }
  })

  // ── Parties ───────────────────────────────────────────────────────────────
  const P = {} as Record<PartyKey, string>
  const partyDefs: PartyDef[] = [
    {
      k: 'producer',
      name: tenant.name,
      nameZh: tenant.nameZh,
      uscc: tenant.uscc,
      country: tenant.country,
      kind: 'producer',
      roles: [],
      tier: 0,
      status: 'active',
      contactName: PERSONA_DEFS.product.name,
      contactEmail: personaRows[0]!.email,
      day: 30,
    },
    ...SUPPLY_PARTIES,
  ]
  for (const p of partyDefs) P[p.k] = randomUUID()
  const partyRows: Row<typeof parties>[] = partyDefs.map((p) => ({
    ...S0,
    id: P[p.k],
    name: p.name,
    nameZh: p.nameZh,
    uscc: p.uscc,
    bpnl: p.k === 'producer' ? tenant.bpnl : mintBpn('L', `sample:${T}:party:${p.k}`),
    country: p.country,
    kind: p.kind,
    roles: p.roles,
    parentPartyId: p.parent ? P[p.parent] : null,
    tier: p.tier,
    status: p.status,
    contactName: p.contactName,
    contactEmail: p.contactEmail,
    onboardingOwnerUserId: p.kind === 'producer' ? null : ownerUserId,
    createdAt: at(p.day, 10),
  }))

  const membershipRows: Row<typeof memberships>[] = PERSONA_KEYS.map((k) => {
    const d = PERSONA_DEFS[k]
    return {
      ...S0,
      userId: U[k],
      partyId: d.party ? P[d.party as PartyKey] : null,
      kind: d.kind,
      status: 'active',
      createdAt: at(k === 'subsupplier' ? 19 : 26, 11),
    }
  })

  // ── Catalogue ─────────────────────────────────────────────────────────────
  const FAM = { hr: randomUUID(), coated: randomUUID(), long: randomUUID() }
  const familyRows: Row<typeof productFamilies>[] = [
    { ...S0, id: FAM.hr, name: 'Hot-rolled flat', nameZh: '热轧板卷', form: 'hrc', createdAt: at(28, 9) },
    { ...S0, id: FAM.coated, name: 'Coated flat', nameZh: '镀层板卷', form: 'hdg', createdAt: at(28, 9) },
    { ...S0, id: FAM.long, name: 'Long products', nameZh: '长材', form: 'rebar', createdAt: at(28, 9) },
  ]
  const PR = { hrc: randomUUID(), hdg: randomUUID(), rebar: randomUUID() }
  const productRows: Row<typeof products>[] = PRODUCT_DEFS.map(({ k, family, ...p }) => ({
    ...S0,
    id: PR[k],
    familyId: FAM[family],
    ...p,
    status: 'active',
    createdAt: at(28, 10),
  }))

  // ── Sites + materials ─────────────────────────────────────────────────────
  const S: Record<string, string> = {}
  const siteRows: Row<typeof sites>[] = SITE_DEFS.map((s) => {
    S[s.k] = randomUUID()
    return {
      ...S0,
      id: S[s.k],
      partyId: s.party ? P[s.party] : null,
      name: s.name,
      nameZh: s.nameZh,
      bpns: mintBpn('S', `sample:${T}:site:${s.k}`),
      function: s.fn,
      city: s.city,
      country: s.country ?? 'CN',
      cbamInstallationId: s.inst,
      createdAt: at(28, 14),
    }
  })
  const materialRows: Row<typeof materials>[] = MATERIAL_DEFS.map((m) => ({
    ...S0,
    name: m.name,
    nameZh: m.nameZh,
    category: m.category,
    supplierPartyId: P[m.party],
    createdAt: at(27, 16),
  }))

  // ── Files ─────────────────────────────────────────────────────────────────
  const fileRows: Row<typeof files>[] = []
  const file = (name: string, mime: string, bytes: Buffer, by: string | null): { id: string; name: string } => {
    const id = randomUUID()
    fileRows.push({
      ...S0,
      id,
      name,
      mime,
      size: bytes.length,
      sha256: sha256Hex(bytes),
      bytes,
      uploadedBy: by,
      createdAt: at(27, 12),
    })
    return { id, name }
  }
  const logo = file('sample-logo.svg', 'image/svg+xml', makeSampleLogo(tenant.name, tenant.nameZh), OWNER)
  const isoFile = file(
    'ISO 14001 certificate (sample).pdf',
    'application/pdf',
    makeSamplePdf('ISO 14001:2015 Certificate - SAMPLE', [
      'Certificate no. SAMPLE-ISO14001-2024-0417',
      'Aeiforo Works, Harbour Works and Eastfield Works (fictional sites)',
      'Scope: iron and steelmaking, hot rolling, cold rolling and galvanising',
      'Valid 2024-03-12 to 2027-03-11',
    ]),
    OWNER,
  )
  const pcfReport = file(
    'PCF report HR coil S355JR 2026 (sample).pdf',
    'application/pdf',
    makeSamplePdf('Product Carbon Footprint Report - HR coil S355JR / Q355B', [
      'Method: ISO 14067:2018, cradle-to-gate',
      'Declared unit: 1 t hot-rolled coil at Aeiforo Works gate',
      'Result: 2.08 t CO2e/t (direct 1.86, indirect 0.17, upstream precursor 0.21 - net of credits)',
      'Reference period: 2025-10-01 to 2026-09-30; primary data share 81 %',
      'Prepared by the Energy & Environment department; internal review by Quality & Compliance',
    ]),
    U.product,
  )
  const pelletDecl = file(
    'Northbrook Pellet supplier declaration 2026-Q3 (sample).pdf',
    'application/pdf',
    makeSamplePdf('Supplier Declaration - Iron Ore Pellets, Q3 2026', [
      'Supplier: Northbrook Pellet Co., Ltd. (tier 1, fictional)',
      'Ore origin: Western Australia 62 % / Hebei 38 %',
      'Pellet plant embedded emissions: 0.118 t CO2e/t pellet (actual, CBAM monitoring)',
      'Sub-supplier: Redstone Ridge Mining Pty Ltd (tier 2, fictional) - mine-of-origin evidence attached',
    ]),
    U.supplier,
  )

  // ── Certificates ──────────────────────────────────────────────────────────
  const certRows: Row<typeof certificates>[] = [
    {
      subjectType: 'tenant',
      subjectId: T,
      kind: 'iso_14001',
      reference: 'SAMPLE-ISO14001-2024-0417',
      issuer: 'Harbourline Certification Ltd. (sample)',
      validFrom: new Date('2024-03-12'),
      validUntil: new Date('2027-03-11'),
      fileId: isoFile.id,
    },
    {
      subjectType: 'tenant',
      subjectId: T,
      kind: 'iso_9001',
      reference: 'SAMPLE-ISO9001-2024-0620',
      issuer: 'Harbourline Certification Ltd. (sample)',
      validFrom: new Date('2024-06-20'),
      validUntil: new Date('2027-06-19'),
      fileId: null,
    },
    {
      subjectType: 'tenant',
      subjectId: T,
      kind: 'iso_50001',
      reference: 'SAMPLE-ISO50001-2025-0108',
      issuer: 'Harbourline Certification Ltd. (sample)',
      validFrom: new Date('2025-01-08'),
      validUntil: new Date('2028-01-07'),
      fileId: null,
    },
    {
      subjectType: 'product',
      subjectId: PR.hrc,
      kind: 'epd',
      reference: 'EPD-SAMPLE-0001',
      issuer: 'Sample EPD Programme',
      validFrom: new Date('2025-06-01'),
      validUntil: new Date('2030-05-31'),
      fileId: null,
    },
    {
      subjectType: 'party',
      subjectId: P.pellet,
      kind: 'iso_9001',
      reference: 'SAMPLE-ISO9001-2023-0915',
      issuer: 'Harbourline Certification Ltd. (sample)',
      validFrom: new Date('2023-09-15'),
      validUntil: new Date('2026-09-14'),
      fileId: null,
    },
  ].map((c) => ({ ...S0, ...c, createdAt: at(27, 11) }))

  // ── Process maps ──────────────────────────────────────────────────────────
  const siteForStep: Record<ProductKey, Record<string, string>> = {
    hrc: {
      raw_materials: S.yard!,
      ironmaking: S.bf2!,
      steelmaking: S.bof!,
      secondary_metallurgy: S.lf!,
      casting: S.caster!,
      hot_rolling: S.hsm!,
      testing: S.lab!,
    },
    hdg: {
      raw_materials: S.yard!,
      ironmaking: S.bf2!,
      steelmaking: S.bof!,
      secondary_metallurgy: S.lf!,
      casting: S.caster!,
      hot_rolling: S.hsm!,
      pickling: S.cold!,
      cold_rolling: S.cold!,
      coating: S.hdgLine!,
      testing: S.lab!,
    },
    rebar: {
      raw_materials: S.scrapYard!,
      steelmaking: S.eaf!,
      secondary_metallurgy: S.eafLf!,
      casting: S.billet!,
      hot_rolling: S.bar!,
      testing: S.lab!,
    },
  }
  const ownerForStep = (pk: ProductKey, key: string) => {
    const user = (u: string) => ({ ownerType: 'user' as const, ownerUserId: u, ownerPartyId: null })
    const party = (p: string) => ({ ownerType: 'party' as const, ownerUserId: null, ownerPartyId: p })
    if (key === 'raw_materials') return party(pk === 'rebar' ? P.scrap : P.pellet)
    if (key === 'testing') return party(P.lab)
    // HRC is run by the product-admin persona; the other products by the workspace owner.
    return user(pk === 'hrc' ? U.product : OWNER)
  }
  const STEP: Record<ProductKey, Record<string, string>> = { hrc: {}, hdg: {}, rebar: {} }
  const mapRows: Row<typeof processMaps>[] = []
  const stepRows: Row<typeof processSteps>[] = []
  for (const pd of PRODUCT_DEFS) {
    let templ: StepTemplate[] = [...ROUTE_TEMPLATES[pd.route]]
    if (pd.k === 'hdg') {
      const extra = OPTIONAL_STEPS.filter((s) => ['pickling', 'cold_rolling', 'coating'].includes(s.key))
      const testIdx = templ.findIndex((s) => s.key === 'testing')
      templ = [...templ.slice(0, testIdx), ...extra, ...templ.slice(testIdx)]
    }
    const dsKeys = new Set(DATA_SETS[pd.defaultDataSet].attributes.map((a) => a.key))
    const mapId = randomUUID()
    mapRows.push({
      ...S0,
      id: mapId,
      productId: PR[pd.k],
      version: 1,
      routeTemplate: pd.route,
      status: 'active',
      createdAt: at(27, 15),
    })
    for (const [i, st] of templ.entries()) {
      const id = randomUUID()
      STEP[pd.k][st.key] = id
      stepRows.push({
        ...S0,
        id,
        mapId,
        position: i + 1,
        key: st.key,
        name: st.name,
        nameZh: st.nameZh,
        siteId: siteForStep[pd.k][st.key] ?? null,
        cadence: st.cadence,
        attributeKeys: ATTRIBUTES.filter((a) => a.defaultStep === st.key && dsKeys.has(a.key)).map((a) => a.key),
        ...ownerForStep(pd.k, st.key),
        createdAt: at(27, 15),
      })
    }
  }

  // ── Role assignments ──────────────────────────────────────────────────────
  const grants: { u: PersonaKey; role: RoleKey; scopeType: ScopeType; scopeId: string | null; day: number }[] = [
    { u: 'product', role: 'product_admin', scopeType: 'product', scopeId: PR.hrc, day: 29 },
    { u: 'product', role: 'contributor', scopeType: 'product', scopeId: PR.hrc, day: 29 },
    ...(['ironmaking', 'steelmaking', 'secondary_metallurgy', 'casting', 'hot_rolling'] as const)
      .filter((k) => STEP.hrc[k])
      .map((k) => ({
        u: 'product' as const,
        role: 'step_owner' as const,
        scopeType: 'step' as const,
        scopeId: STEP.hrc[k]!,
        day: 27,
      })),
    { u: 'reviewer', role: 'reviewer', scopeType: 'org', scopeId: null, day: 29 },
    { u: 'reviewer', role: 'publisher', scopeType: 'org', scopeId: null, day: 29 },
    { u: 'reviewer', role: 'compliance_manager', scopeType: 'org', scopeId: null, day: 29 },
    { u: 'supplier', role: 'supplier_admin', scopeType: 'party', scopeId: P.pellet, day: 26 },
    { u: 'subsupplier', role: 'supplier_admin', scopeType: 'party', scopeId: P.mine, day: 19 },
    { u: 'lab', role: 'lab', scopeType: 'party', scopeId: P.lab, day: 26 },
    { u: 'importer', role: 'customer_viewer', scopeType: 'party', scopeId: P.customer, day: 18 },
  ]
  const roleRows: Row<typeof roleAssignments>[] = grants.map((g) => ({
    ...S0,
    userId: U[g.u],
    role: g.role,
    scopeType: g.scopeType,
    scopeId: g.scopeId,
    grantedBy: g.u === 'subsupplier' ? U.supplier : ownerUserId,
    createdAt: at(g.day, 11, 10),
  }))

  // ── Trace units (heat → slab → coil / bundle) ─────────────────────────────
  type Unit = { id: string; code: string; qty: number }
  const traceRows: Row<typeof traceUnits>[] = []
  const unit = (v: Omit<Row<typeof traceUnits>, 'tenantId' | 'id' | 'isSample'>): Unit => {
    const id = randomUUID()
    traceRows.push({ ...S0, id, ...v })
    return { id, code: v.code, qty: v.quantityT ?? 0 }
  }
  const heats: { spec: HeatSpec; heat: Unit; coils: (Unit & { spec: HeatSpec['coils'][number] })[] }[] = []
  for (const h of HRC_HEATS) {
    const slabQty = [25.8, 25.6, 25.5].map((q) => +(q + (rand() - 0.5) * 0.6).toFixed(2))
    const heat = unit({
      productId: PR.hrc,
      kind: 'heat',
      code: h.code,
      quantityT: +(slabQty.reduce((a, b) => a + b, 0) + 1.4).toFixed(1),
      siteId: S.bof!,
      producedAt: at(h.day, 3, 40),
      attributes: {
        converter: `BOF-${1 + Math.floor(rand() * 3)}`,
        grade: 'S355JR / Q355B',
        tapTemperatureC: 1640 + Math.floor(rand() * 20),
        ladle: `LD-${10 + Math.floor(rand() * 9)}`,
        castSequence: `CC2-${h.code.slice(-4)}`,
      },
    })
    const coils: (Unit & { spec: HeatSpec['coils'][number] })[] = []
    for (const [i, cs] of h.coils.entries()) {
      const slab = unit({
        productId: PR.hrc,
        kind: 'slab',
        code: `S26-${h.code.slice(4)}-0${i + 1}`,
        parentId: heat.id,
        quantityT: slabQty[i]!,
        siteId: S.caster!,
        producedAt: at(h.day, 5, 10 + i * 12),
        attributes: { dimensionsMm: '230 × 1500 × 9600', strand: 1 + (i % 2) },
      })
      const coil = unit({
        productId: PR.hrc,
        kind: 'coil',
        code: `C26-1780-${cs.serial}`,
        parentId: slab.id,
        quantityT: +(slabQty[i]! * 0.982).toFixed(2),
        siteId: S.hsm!,
        producedAt: at(h.day - 1, 9, 20 + i * 7),
        attributes: {
          thicknessMm: [2.75, 2.5, 2.95][i],
          widthMm: 1500,
          finishingTemperatureC: 868 + i * 4,
          coilingTemperatureC: 605 + i * 5,
        },
      })
      coils.push({ ...coil, spec: cs })
    }
    heats.push({ spec: h, heat, coils })
  }
  const hdgHeat = unit({
    productId: PR.hdg,
    kind: 'heat',
    code: 'H26-3K1156',
    quantityT: 52.3,
    siteId: S.bof!,
    producedAt: at(24, 22, 15),
    attributes: { converter: 'BOF-3', grade: 'DX51D (low-carbon Al-killed)', tapTemperatureC: 1662 },
  })
  const hdgCoils: Unit[] = []
  for (const [i, serial] of ['01872', '01873'].entries()) {
    const slab = unit({
      productId: PR.hdg,
      kind: 'slab',
      code: `S26-3K1156-0${i + 1}`,
      parentId: hdgHeat.id,
      quantityT: [25.9, 25.7][i]!,
      siteId: S.caster!,
      producedAt: at(23, 1, 30 + i * 10),
      attributes: { dimensionsMm: '230 × 1250 × 10200' },
    })
    hdgCoils.push(
      unit({
        productId: PR.hdg,
        kind: 'coil',
        code: `G26-HW-${serial}`,
        parentId: slab.id,
        quantityT: [24.12, 23.95][i]!,
        siteId: S.hdgLine!,
        producedAt: at(19, 14, 5 + i * 25),
        attributes: {
          thicknessMm: 0.8,
          widthMm: 1250,
          coating: 'Z275 (275 g/m², both sides)',
          passivation: 'Cr-free',
          hotBandCoil: `C26-1780-0${4890 + i}`,
        },
      }),
    )
  }
  const rebarHeat = unit({
    productId: PR.rebar,
    kind: 'heat',
    code: 'E26-EF-40871',
    quantityT: 98.6,
    siteId: S.eaf!,
    producedAt: at(4, 6, 20),
    attributes: { furnace: 'EAF-100', charge: '100 % scrap (HMS 1&2 + shredded)', tapTemperatureC: 1638 },
  })
  const bundles: Unit[] = []
  for (let i = 1; i <= 4; i++) {
    bundles.push(
      unit({
        productId: PR.rebar,
        kind: 'bundle',
        code: `B26-EF-40871-0${i}`,
        parentId: rebarHeat.id,
        quantityT: +(2.45 + rand() * 0.1).toFixed(2),
        siteId: S.bar!,
        producedAt: at(3, 15, i * 6),
        attributes: { diameterMm: 25, lengthM: 12, bars: 54 },
      }),
    )
  }

  // ── Mill test certificates (evidence) ─────────────────────────────────────
  const mtcFiles: Record<string, { id: string; name: string }> = {}
  for (const h of heats) {
    mtcFiles[h.spec.code] = file(
      `MTC EN 10204 3.1 heat ${h.spec.code} (sample).pdf`,
      'application/pdf',
      makeSamplePdf(`Inspection Certificate EN 10204 3.1 - Heat ${h.spec.code}`, [
        'Manufacturer: Aeiforo Works (fictional sample site)',
        'Product: hot-rolled coil S355JR (EN 10025-2) / Q355B (GB/T 1591)',
        `Ladle analysis %: C ${h.spec.chem.c}  Mn ${h.spec.chem.mn}  Si ${h.spec.chem.si}  P ${h.spec.chem.p}  S ${h.spec.chem.s}  Cu ${h.spec.chem.cu}  CEV ${h.spec.chem.cev}`,
        ...h.coils.map(
          (c) => `Coil ${c.code}: ReH ${c.spec.reh} MPa  Rm ${c.spec.rm} MPa  A ${c.spec.a} %  - ${c.qty} t`,
        ),
        'Tests witnessed by Calibra Testing Laboratory (fictional); results conform.',
      ]),
      U.lab,
    )
  }
  const hdgMtc = file(
    'MTC EN 10204 3.1 heat H26-3K1156 HDG (sample).pdf',
    'application/pdf',
    makeSamplePdf('Inspection Certificate EN 10204 3.1 - Heat H26-3K1156', [
      'Product: hot-dip galvanised coil DX51D+Z275 (EN 10346) / DX51D+Z (GB/T 2518)',
      'Ladle analysis %: C 0.05  Mn 0.24  Si 0.02  P 0.012  S 0.008  Cu 0.02  Alt 0.035',
      'Coil G26-HW-01872: Rp0.2 265 MPa  Rm 352 MPa  A80 31 %  coating 286 g/m2',
      'Coil G26-HW-01873: Rp0.2 271 MPa  Rm 358 MPa  A80 30 %  coating 281 g/m2',
    ]),
    U.lab,
  )

  // ── Tasks ─────────────────────────────────────────────────────────────────
  const taskRows: Row<typeof tasks>[] = []
  const task = (t: Omit<Row<typeof tasks>, 'tenantId' | 'id' | 'isSample'> & { status: TaskStatus }): string => {
    const id = randomUUID()
    taskRows.push({ ...S0, id, ...t })
    return id
  }
  const mtcTask: Record<string, string> = {}
  for (const [i, h] of heats.entries()) {
    const submitted = i === 2
    mtcTask[h.spec.code] = task({
      productId: PR.hrc,
      stepId: STEP.hrc.testing,
      batchRef: h.spec.code,
      title: `Mill test certificate — heat ${h.spec.code}`,
      titleZh: `质量证明书 — 炉号 ${h.spec.code}`,
      attributeKeys: MTC_KEYS,
      assigneeType: 'party',
      assigneePartyId: P.lab,
      status: submitted ? 'submitted' : 'accepted',
      reviewNote: submitted ? null : 'Chemistry and tensile results conform to EN 10025-2 S355JR.',
      dueAt: at(h.spec.day - 3, 18),
      createdBy: U.product,
      createdAt: at(h.spec.day, 9),
      updatedAt: submitted ? at(1, 16, 40) : at(h.spec.day - 2, 15),
    })
  }
  const hdgMtcTask = task({
    productId: PR.hdg,
    stepId: STEP.hdg.testing,
    batchRef: 'H26-3K1156',
    title: 'Mill test certificate — heat H26-3K1156 (HDG)',
    titleZh: '质量证明书 — 炉号 H26-3K1156（镀锌）',
    attributeKeys: MTC_KEYS,
    assigneeType: 'party',
    assigneePartyId: P.lab,
    status: 'accepted',
    reviewNote: 'Conforms to EN 10346 DX51D+Z275.',
    dueAt: at(17, 18),
    createdBy: OWNER,
    createdAt: at(20, 9),
    updatedAt: at(17, 11),
  })
  const cbamTask: Record<string, string> = {}
  for (const h of heats) {
    cbamTask[h.spec.code] = task({
      productId: PR.hrc,
      stepId: STEP.hrc.steelmaking,
      batchRef: h.spec.code,
      title: `CBAM heat emissions & scrap charge — heat ${h.spec.code}`,
      titleZh: `CBAM 炉次排放及废钢配比 — 炉号 ${h.spec.code}`,
      attributeKeys: [
        'cbam.direct_see',
        'cbam.indirect_see',
        'cbam.precursor_see',
        'cbam.value_basis',
        'circularity.recycled_content',
        'circularity.pre_consumer',
        'circularity.post_consumer',
        'identity.heat_number',
      ],
      assigneeType: 'user',
      assigneeUserId: U.product,
      status: 'accepted',
      dueAt: at(h.spec.day - 4, 18),
      createdBy: U.product,
      createdAt: at(h.spec.day, 9, 30),
      updatedAt: at(h.spec.day - 2, 10),
    })
  }
  const pelletQ3Task = task({
    productId: PR.hdg,
    stepId: STEP.hdg.raw_materials,
    title: 'Pellet origin declaration — Q3 2026',
    titleZh: '球团矿产地声明 — 2026 年第三季度',
    attributeKeys: ['supply_chain.ore_origin', 'supply_chain.supplier_declarations'],
    assigneeType: 'party',
    assigneePartyId: P.pellet,
    status: 'accepted',
    reviewNote: 'Accepted. Mine-of-origin evidence from Redstone Ridge to follow for Q4.',
    dueAt: at(20, 18),
    createdBy: OWNER,
    createdAt: at(25, 10),
    updatedAt: at(21, 15),
  })
  const pelletQ4Task = task({
    productId: PR.hdg,
    stepId: STEP.hdg.raw_materials,
    title: 'Pellet origin declaration — Q4 2026 (data set 2.0)',
    titleZh: '球团矿产地声明 — 2026 年第四季度（数据集 2.0）',
    attributeKeys: ['supply_chain.ore_origin'],
    assigneeType: 'party',
    assigneePartyId: P.pellet,
    status: 'open',
    dueAt: at(-6, 18),
    createdBy: OWNER,
    createdAt: at(5, 10),
    updatedAt: at(5, 10),
  })
  task({
    productId: PR.hdg,
    stepId: STEP.hdg.raw_materials,
    delegatedFromTaskId: pelletQ4Task,
    title: 'Mine-of-origin evidence for the Q4 pellet blend',
    titleZh: 'Q4 球团配矿的矿山产地证明',
    attributeKeys: ['supply_chain.ore_origin'],
    assigneeType: 'party',
    assigneePartyId: P.mine,
    status: 'open',
    dueAt: at(-4, 18),
    createdBy: U.supplier,
    createdAt: at(4, 15),
    updatedAt: at(4, 15),
  })
  const alloyTask = task({
    productId: PR.hrc,
    stepId: STEP.hrc.steelmaking,
    title: 'Precursor embedded emissions — FeMn & FeSi (CBAM)',
    titleZh: '前体材料隐含排放 — 锰铁与硅铁（CBAM）',
    attributeKeys: ['cbam.precursor_see'],
    assigneeType: 'party',
    assigneePartyId: P.alloy,
    status: 'rejected',
    reviewNote:
      'Default values cover more than 20 % of embedded emissions. Please provide actual monitored data for the No. 2 submerged-arc furnace (Q3 2026).',
    dueAt: at(-10, 18),
    createdBy: OWNER,
    createdAt: at(12, 9),
    updatedAt: at(8, 14),
  })
  task({
    productId: PR.rebar,
    stepId: STEP.rebar.raw_materials,
    title: 'Scrap origin & mass-balance declaration — Q4 2026',
    titleZh: '废钢来源及质量平衡声明 — 2026 年第四季度',
    attributeKeys: ['circularity.recycled_content', 'circularity.pre_consumer', 'circularity.post_consumer'],
    assigneeType: 'party',
    assigneePartyId: P.scrap,
    status: 'open',
    dueAt: at(-12, 18),
    createdBy: OWNER,
    createdAt: at(6, 11),
    updatedAt: at(6, 11),
  })
  task({
    productId: PR.hrc,
    stepId: STEP.hrc.hot_rolling,
    batchRef: 'H26-3K1203',
    title: 'Hot-rolling records — heat H26-3K1203',
    titleZh: '热轧记录 — 炉号 H26-3K1203',
    attributeKeys: ['origin.manufacturing_date'],
    assigneeType: 'user',
    assigneeUserId: U.product,
    status: 'open',
    dueAt: at(-2, 18),
    createdBy: U.product,
    createdAt: at(6, 9),
    updatedAt: at(6, 9),
  })
  task({
    productId: PR.rebar,
    stepId: STEP.rebar.testing,
    batchRef: 'E26-EF-40871',
    title: 'Substances of concern — heat E26-EF-40871',
    titleZh: '关注物质检测 — 炉号 E26-EF-40871',
    attributeKeys: ['chemistry.soc'],
    assigneeType: 'party',
    assigneePartyId: P.lab,
    status: 'open',
    dueAt: at(-3, 18),
    createdBy: OWNER,
    createdAt: at(2, 10),
    updatedAt: at(2, 10),
  })

  // ── Data points (same rowHash scheme as services/datapoints.ts) ───────────
  const dpRows: Row<typeof dataPoints>[] = []
  const dpHead = new Map<string, { id: string; rowHash: string }>()
  const dp = (i: {
    subjectType: 'product' | 'trace_unit' | 'passport' | 'party' | 'site'
    subjectId: string
    key: string
    value: unknown
    sourceKind: SourceKind
    verification: Verification
    at: Date
    taskId?: string | null
    byUser?: string | null
    byParty?: string | null
    evidenceFileId?: string | null
    verifiedBy?: string | null
    verifiedAt?: Date | null
  }): string => {
    const def = ATTRIBUTE_BY_KEY[i.key]
    if (!def) throw new Error(`unknown attribute ${i.key}`)
    const headKey = `${i.subjectType}:${i.subjectId}:${i.key}`
    const prev = dpHead.get(headKey)
    const id = randomUUID()
    const base = {
      id,
      tenantId: T,
      subjectType: i.subjectType,
      subjectId: i.subjectId,
      attributeKey: i.key,
      value: toStoredValue(i.value),
      unit: def.unit ?? null,
      sourceKind: i.sourceKind,
      taskId: i.taskId ?? null,
      submittedByUserId: i.byUser ?? null,
      submittedByPartyId: i.byParty ?? null,
      supersedesId: prev?.id ?? null,
      evidenceFileId: i.evidenceFileId ?? null,
      createdAt: i.at,
    }
    const rowHash = sha256Hex(canonicalRow({ ...base, prevHash: prev?.rowHash ?? null }))
    const reviewed =
      i.verification === 'reviewed' || i.verification === 'third_party_verified' || i.verification === 'rejected'
    dpRows.push({
      ...base,
      isSample: true,
      verification: i.verification,
      verifiedBy: reviewed ? (i.verifiedBy ?? null) : null,
      verifiedAt: reviewed ? (i.verifiedAt ?? new Date(i.at.getTime() + 3 * 60 * 60 * 1000)) : null,
      rowHash,
    })
    dpHead.set(headKey, { id, rowHash })
    return id
  }

  const productFacts = (pk: ProductKey, pcf: number, day: number, evidenceFileId: string | null) => {
    const by = pk === 'hrc' ? U.product : OWNER
    const common = {
      subjectType: 'product' as const,
      subjectId: PR[pk],
      sourceKind: 'calculation' as const,
      verification: 'reviewed' as const,
      at: at(day, 14),
      byUser: by,
      verifiedBy: R,
    }
    dp({ ...common, key: 'carbon.pcf', value: pcf, evidenceFileId })
    dp({ ...common, key: 'carbon.method', value: PCF_METHOD })
    dp({ ...common, key: 'carbon.performance_class', value: performanceClass(pcf) })
  }
  productFacts('hrc', 2.08, 22, pcfReport.id)
  dp({
    subjectType: 'product',
    subjectId: PR.hrc,
    key: 'certificates.epd',
    value: 'EPD-SAMPLE-0001',
    sourceKind: 'manual',
    verification: 'reviewed',
    at: at(22, 15),
    byUser: U.product,
    verifiedBy: R,
  })
  productFacts('hdg', 2.38, 21, null)
  {
    const common = {
      subjectType: 'product' as const,
      subjectId: PR.hdg,
      sourceKind: 'calculation' as const,
      verification: 'reviewed' as const,
      at: at(21, 15),
      byUser: OWNER,
      verifiedBy: R,
    }
    dp({ ...common, key: 'carbon.scope1', value: 1.84 })
    dp({ ...common, key: 'carbon.scope2', value: 0.29 })
    dp({ ...common, key: 'carbon.scope3_upstream', value: 0.25 })
    dp({ ...common, key: 'carbon.primary_data_share', value: 78 })
    dp({
      subjectType: 'product',
      subjectId: PR.hdg,
      key: 'circularity.end_of_life',
      value: 'Fully recyclable through BOF/EAF scrap routes; zinc is recovered from EAF dust.',
      sourceKind: 'manual',
      verification: 'self_declared',
      at: at(21, 16),
      byUser: OWNER,
    })
  }
  productFacts('rebar', 0.68, 5, null)

  // Site-level facts
  const siteFact = (siteId: string, key: string, value: unknown, sourceKind: SourceKind, day: number) =>
    dp({
      subjectType: 'site',
      subjectId: siteId,
      key,
      value,
      sourceKind,
      verification: 'reviewed',
      at: at(day, 10),
      byUser: OWNER,
      verifiedBy: R,
    })
  siteFact(S.bof!, 'cbam.installation_id', INST.main, 'manual', 27)
  siteFact(S.bof!, 'carbon.energy_mix', 11.6, 'erp', 26)
  siteFact(S.hdgLine!, 'cbam.installation_id', INST.harbour, 'manual', 27)
  siteFact(S.eaf!, 'cbam.installation_id', INST.east, 'manual', 27)

  // Party-level declarations
  dp({
    subjectType: 'party',
    subjectId: P.pellet,
    key: 'supply_chain.ore_origin',
    value: 'Western Australia (AU) 62 % · Hebei (CN) 38 %',
    sourceKind: 'supplier',
    verification: 'self_declared',
    at: at(22, 16),
    taskId: pelletQ3Task,
    byUser: U.supplier,
    byParty: P.pellet,
    evidenceFileId: pelletDecl.id,
  })
  dp({
    subjectType: 'party',
    subjectId: P.pellet,
    key: 'supply_chain.supplier_declarations',
    value: { fileId: pelletDecl.id, name: pelletDecl.name },
    sourceKind: 'supplier',
    verification: 'self_declared',
    at: at(22, 16),
    taskId: pelletQ3Task,
    byUser: U.supplier,
    byParty: P.pellet,
    evidenceFileId: pelletDecl.id,
  })
  // Rejected: precursor data relying on default values
  dp({
    subjectType: 'party',
    subjectId: P.alloy,
    key: 'cbam.precursor_see',
    value: 0.42,
    sourceKind: 'supplier',
    verification: 'rejected',
    at: at(10, 11),
    taskId: alloyTask,
    byParty: P.alloy,
    verifiedBy: R,
    verifiedAt: at(8, 14),
  })

  // Heat- and coil-level (HRC)
  for (const [i, h] of heats.entries()) {
    const pending = i === 2 // heat 3: lab MTC submitted, awaiting review
    const labAt = at(h.spec.day - 1, 16)
    const lab = {
      sourceKind: 'lab' as const,
      verification: (pending ? 'unverified' : 'third_party_verified') as Verification,
      taskId: mtcTask[h.spec.code]!,
      byUser: U.lab,
      byParty: P.lab,
      evidenceFileId: mtcFiles[h.spec.code]!.id,
      verifiedBy: pending ? null : R,
      at: labAt,
    }
    const calc = {
      sourceKind: 'calculation' as const,
      verification: 'reviewed' as const,
      taskId: cbamTask[h.spec.code]!,
      byUser: U.product,
      verifiedBy: R,
      at: at(h.spec.day - 1, 11),
    }
    const heatId = h.heat.id
    const onHeat = { subjectType: 'trace_unit' as const, subjectId: heatId }
    dp({
      ...onHeat,
      key: 'identity.heat_number',
      value: h.spec.code,
      sourceKind: 'erp',
      verification: 'reviewed',
      at: at(h.spec.day, 8),
      byUser: U.product,
      verifiedBy: R,
    })
    if (i === 0) {
      // Lineage demo: Mn first keyed as 1.83 (transposed digits), then corrected to 1.38.
      dp({
        ...onHeat,
        key: 'chemistry.mn',
        value: 1.83,
        ...lab,
        verification: 'unverified',
        verifiedBy: null,
        at: at(h.spec.day - 1, 14),
      })
    }
    const chem: [string, number][] = [
      ['chemistry.c', h.spec.chem.c],
      ['chemistry.mn', h.spec.chem.mn],
      ['chemistry.si', h.spec.chem.si],
      ['chemistry.p', h.spec.chem.p],
      ['chemistry.s', h.spec.chem.s],
      ['chemistry.cu', h.spec.chem.cu],
      ['chemistry.cev', h.spec.chem.cev],
    ]
    for (const [key, v] of chem) dp({ ...onHeat, key, value: v, ...lab })
    dp({
      ...onHeat,
      key: 'chemistry.soc',
      value: `None above threshold (Cu ${h.spec.chem.cu} %, Pb < 0.002 %, Sn 0.004 %)`,
      ...lab,
    })
    dp({
      ...onHeat,
      key: 'certificates.mtc',
      value: { fileId: mtcFiles[h.spec.code]!.id, name: mtcFiles[h.spec.code]!.name },
      ...lab,
    })
    for (const c of h.coils) {
      const onCoil = { subjectType: 'trace_unit' as const, subjectId: c.id }
      dp({ ...onCoil, key: 'mechanical.yield', value: c.spec.reh, ...lab })
      dp({ ...onCoil, key: 'mechanical.tensile', value: c.spec.rm, ...lab })
      dp({ ...onCoil, key: 'mechanical.elongation', value: c.spec.a, ...lab })
    }
    dp({ ...onHeat, key: 'circularity.recycled_content', value: h.spec.rc.total, ...calc })
    dp({ ...onHeat, key: 'circularity.pre_consumer', value: h.spec.rc.pre, ...calc })
    dp({ ...onHeat, key: 'circularity.post_consumer', value: h.spec.rc.post, ...calc })
    dp({ ...onHeat, key: 'cbam.direct_see', value: h.spec.cbam.direct, ...calc, evidenceFileId: pcfReport.id })
    dp({ ...onHeat, key: 'cbam.indirect_see', value: h.spec.cbam.indirect, ...calc })
    dp({ ...onHeat, key: 'cbam.precursor_see', value: h.spec.cbam.precursor, ...calc })
    dp({ ...onHeat, key: 'cbam.value_basis', value: 'actual', ...calc })
  }
  // HDG heat + coils
  {
    const lab = {
      sourceKind: 'lab' as const,
      verification: 'third_party_verified' as const,
      taskId: hdgMtcTask,
      byUser: U.lab,
      byParty: P.lab,
      evidenceFileId: hdgMtc.id,
      verifiedBy: R,
      at: at(18, 16),
    }
    const calc = {
      sourceKind: 'calculation' as const,
      verification: 'reviewed' as const,
      byUser: OWNER,
      verifiedBy: R,
      at: at(22, 11),
    }
    const onHeat = { subjectType: 'trace_unit' as const, subjectId: hdgHeat.id }
    dp({
      ...onHeat,
      key: 'identity.heat_number',
      value: hdgHeat.code,
      sourceKind: 'erp',
      verification: 'reviewed',
      at: at(23, 8),
      byUser: OWNER,
      verifiedBy: R,
    })
    for (const [key, v] of [
      ['chemistry.c', 0.05],
      ['chemistry.mn', 0.24],
      ['chemistry.si', 0.02],
      ['chemistry.p', 0.012],
      ['chemistry.s', 0.008],
      ['chemistry.cu', 0.02],
    ] as const) {
      dp({ ...onHeat, key, value: v, ...lab })
    }
    dp({ ...onHeat, key: 'chemistry.soc', value: 'None above threshold (Cu 0.02 %, Pb < 0.002 %, Sn 0.003 %)', ...lab })
    dp({ ...onHeat, key: 'certificates.mtc', value: { fileId: hdgMtc.id, name: hdgMtc.name }, ...lab })
    for (const [i, c] of hdgCoils.entries()) {
      const onCoil = { subjectType: 'trace_unit' as const, subjectId: c.id }
      dp({ ...onCoil, key: 'mechanical.yield', value: [265, 271][i]!, ...lab })
      dp({ ...onCoil, key: 'mechanical.tensile', value: [352, 358][i]!, ...lab })
      dp({ ...onCoil, key: 'mechanical.elongation', value: [31, 30][i]!, ...lab })
    }
    dp({ ...onHeat, key: 'circularity.recycled_content', value: 13, ...calc })
    dp({ ...onHeat, key: 'circularity.pre_consumer', value: 5, ...calc })
    dp({ ...onHeat, key: 'circularity.post_consumer', value: 8, ...calc })
    dp({
      ...onHeat,
      key: 'supply_chain.scrap_origin',
      value:
        'Internal return scrap 7 % · purchased pre-consumer (stamping offcuts) 2 % · post-consumer (HMS, Hebei) 4 % — mass balance Q3 2026',
      ...calc,
    })
    dp({ ...onHeat, key: 'cbam.direct_see', value: 1.88, ...calc })
    dp({ ...onHeat, key: 'cbam.indirect_see', value: 0.24, ...calc })
    dp({ ...onHeat, key: 'cbam.precursor_see', value: 0.22, ...calc })
    dp({ ...onHeat, key: 'cbam.value_basis', value: 'actual', ...calc })
  }
  // Rebar heat (data set 1.0 — substances of concern still pending from the lab)
  dp({
    subjectType: 'trace_unit',
    subjectId: rebarHeat.id,
    key: 'circularity.recycled_content',
    value: 92,
    sourceKind: 'calculation',
    verification: 'reviewed',
    at: at(3, 11),
    byUser: OWNER,
    verifiedBy: R,
  })

  // ── Passports ─────────────────────────────────────────────────────────────
  const h1 = heats[0]!
  const passportDefs: {
    k: 'p1' | 'p2' | 'p3' | 'p4'
    product: ProductKey
    ds: DataSetVersion
    unit: Unit
    heatCode: string
    upiUnit: string
    target: PassportState
    created: Date
    steps: { to: PassportState; at: Date; by: string; note?: string }[]
    publishAt?: Date
  }[] = [
    {
      k: 'p1',
      product: 'hrc',
      ds: '1.5',
      unit: h1.coils[0]!,
      heatCode: h1.spec.code,
      upiUnit: h1.coils[0]!.spec.serial,
      target: 'published',
      created: at(15, 9, 30),
      steps: [
        { to: 'in_review', at: at(15, 11), by: U.product, note: 'All 1.5 attributes complete' },
        { to: 'approved', at: at(14, 10), by: R, note: 'MTC and CBAM figures checked' },
      ],
      publishAt: at(14, 15, 20),
    },
    {
      k: 'p2',
      product: 'hrc',
      ds: '1.5',
      unit: h1.coils[1]!,
      heatCode: h1.spec.code,
      upiUnit: h1.coils[1]!.spec.serial,
      target: 'published',
      created: at(12, 9),
      steps: [
        { to: 'in_review', at: at(12, 10), by: U.product },
        { to: 'approved', at: at(11, 16), by: R },
      ],
      publishAt: at(11, 17, 5),
    },
    {
      k: 'p3',
      product: 'hdg',
      ds: '2.0',
      unit: hdgCoils[0]!,
      heatCode: hdgHeat.code,
      upiUnit: 'G01872',
      target: 'in_review',
      created: at(5, 14),
      steps: [{ to: 'in_review', at: at(3, 10), by: OWNER, note: 'Awaiting ISO 14064-3 verification statement' }],
    },
    {
      k: 'p4',
      product: 'rebar',
      ds: '1.0',
      unit: bundles[0]!,
      heatCode: rebarHeat.code,
      upiUnit: 'B01',
      target: 'draft',
      created: at(1, 15),
      steps: [],
    },
  ]
  // Globally unique UPIs (another tenant with the same 3-letter prefix may hold the base form).
  const baseUpis = passportDefs.map((p) => sampleUpi(tenant.slug, p.heatCode, p.upiUnit))
  const taken = new Set(
    (
      await db
        .select({ upi: passports.upi })
        .from(passports)
        .where(or(inArray(passports.upi, baseUpis), ...baseUpis.map((u) => like(passports.upi, `${u}-S%`))))
    ).map((r) => r.upi),
  )
  const PP = {} as Record<'p1' | 'p2' | 'p3' | 'p4', { id: string; upi: string }>
  const passportRows: Row<typeof passports>[] = []
  const eventRows: Row<typeof passportEvents>[] = []
  passportDefs.forEach((p, idx) => {
    let upi = baseUpis[idx]!
    for (let n = 2; taken.has(upi); n++) upi = `${baseUpis[idx]!}-S${n}`
    taken.add(upi)
    const id = randomUUID()
    PP[p.k] = { id, upi }
    const creator = p.product === 'hrc' ? U.product : OWNER
    passportRows.push({
      ...S0,
      id,
      productId: PR[p.product],
      dataSetVersion: p.ds,
      traceUnitId: p.unit.id,
      heatCode: p.heatCode,
      batchCode: p.unit.code,
      upi,
      state: p.target === 'published' ? 'approved' : p.target,
      currentVersion: 0,
      createdBy: creator,
      createdAt: p.created,
      updatedAt: p.steps.at(-1)?.at ?? p.created,
    })
    eventRows.push({
      ...S0,
      passportId: id,
      fromState: null,
      toState: 'draft',
      actorUserId: creator,
      note: `Data set ${p.ds}`,
      createdAt: p.created,
    })
    let prev: PassportState = 'draft'
    for (const s of p.steps) {
      eventRows.push({
        ...S0,
        passportId: id,
        fromState: prev,
        toState: s.to,
        actorUserId: s.by,
        note: s.note ?? null,
        createdAt: s.at,
      })
      prev = s.to
    }
  })
  // The importer sees the passports it received.
  roleRows.push(
    {
      ...S0,
      userId: U.importer,
      role: 'customer_viewer',
      scopeType: 'passport',
      scopeId: PP.p1.id,
      grantedBy: R,
      createdAt: at(14, 16),
    },
    {
      ...S0,
      userId: U.importer,
      role: 'customer_viewer',
      scopeType: 'passport',
      scopeId: PP.p2.id,
      grantedBy: R,
      createdAt: at(11, 18),
    },
  )
  task({
    productId: PR.hdg,
    passportId: PP.p3.id,
    title: 'Third-party verification statement (ISO 14064-3)',
    titleZh: '第三方核查声明（ISO 14064-3）',
    attributeKeys: ['certificates.verification'],
    assigneeType: 'party',
    assigneePartyId: P.verifier,
    status: 'open',
    dueAt: at(-14, 18),
    createdBy: OWNER,
    createdAt: at(4, 9),
    updatedAt: at(4, 9),
  })

  // ── Scans ─────────────────────────────────────────────────────────────────
  const scanRows: Row<typeof passportScans>[] = []
  for (const [k, count] of [
    ['p1', 46],
    ['p2', 23],
  ] as const) {
    const pub = passportDefs.find((p) => p.k === k)!.publishAt!
    const span = NOW - pub.getTime()
    for (let i = 0; i < count; i++) {
      const t = pub.getTime() + Math.pow(rand(), 0.8) * span
      scanRows.push({
        ...S0,
        passportId: PP[k].id,
        locale: rand() < 0.52 ? 'zh-CN' : 'en',
        audience: rand() < 0.78 ? 'public' : 'customer',
        createdAt: new Date(Math.min(t, NOW - 60_000)),
      })
    }
  }

  // ── Phase 1: one transaction, pipelined bulk inserts ──────────────────────
  const loadedAt = new Date()
  await db.transaction(async (tx) => {
    // Lock the tenant row so two concurrent loads can't both pass the check above.
    const [locked] = await tx
      .select({ sampleDataLoadedAt: tenants.sampleDataLoadedAt })
      .from(tenants)
      .where(eq(tenants.id, T))
      .for('update')
    if (locked?.sampleDataLoadedAt) throw new SampleDataError('already_loaded')
    await tx.insert(users).values(personaRows)
    await Promise.all([
      tx.insert(memberships).values(membershipRows),
      tx.insert(parties).values(partyRows),
      tx.insert(productFamilies).values(familyRows),
      tx.insert(products).values(productRows),
      tx.insert(sites).values(siteRows),
      tx.insert(materials).values(materialRows),
      tx.insert(files).values(fileRows),
      tx.insert(certificates).values(certRows),
      tx.insert(processMaps).values(mapRows),
      tx.insert(processSteps).values(stepRows),
      tx.insert(roleAssignments).values(roleRows),
      tx.insert(traceUnits).values(traceRows),
      tx.insert(tasks).values(taskRows),
      tx.insert(dataPoints).values(dpRows),
      tx.insert(passports).values(passportRows),
      tx.insert(passportEvents).values(eventRows),
      tx.insert(passportScans).values(scanRows),
      tx
        .insert(brandThemes)
        .values({
          tenantId: T,
          logoFileId: logo.id,
          accent: '#2D5BD0',
          preset: 'editorial',
          showPlatformCredit: true,
          tagline: 'Steel traced from ore to coil',
          taglineZh: '从矿石到钢卷，每吨可溯',
          updatedBy: ownerUserId,
        })
        // Keep a workspace's own branding; only re-attach the sample logo when it has none
        // (clearSampleData drops the sample logo file and nulls the reference).
        .onConflictDoUpdate({
          target: brandThemes.tenantId,
          set: { logoFileId: sql`coalesce(${brandThemes.logoFileId}, excluded.logo_file_id)` },
        }),
      tx.update(tenants).set({ sampleDataLoadedAt: loadedAt }).where(eq(tenants.id, T)),
    ])
  })

  // ── Phase 2: sign + publish (parallel; each issue is its own transaction) ──
  const published = await Promise.allSettled(
    passportDefs
      .filter((p) => p.publishAt)
      .map((p) =>
        issuePassportVersion({
          tenantId: T,
          passportId: PP[p.k].id,
          actorUserId: R,
          changeReason: 'Initial issue',
          expectedStates: ['approved'],
          isSample: true,
          issuedAt: p.publishAt,
        }),
      ),
  )
  for (const r of published) {
    if (r.status === 'rejected') console.error('[sample-data] publish failed', r.reason)
  }

  const toPublish = passportDefs.filter((p) => p.publishAt)
  const publishedKeys = new Set(toPublish.filter((_, i) => published[i]?.status === 'fulfilled').map((p) => p.k))
  const counts = {
    users: personaRows.length,
    parties: partyRows.length,
    sites: siteRows.length,
    materials: materialRows.length,
    certificates: certRows.length,
    files: fileRows.length,
    products: productRows.length,
    processSteps: stepRows.length,
    traceUnits: traceRows.length,
    tasks: taskRows.length,
    dataPoints: dpRows.length,
    passports: passportRows.length,
    published: publishedKeys.size,
    scans: scanRows.length,
  }
  const ms = Date.now() - started
  await appendAudit({
    tenantId: T,
    actorUserId: input.actorUserId === undefined ? ownerUserId : input.actorUserId,
    action: 'sample_data.loaded',
    entityType: 'tenant',
    entityId: T,
    data: { counts, upis: passportDefs.map((p) => PP[p.k].upi), ms },
  })
  await recordPlatformEvent({
    tenantId: T,
    actorUserId: input.actorUserId === undefined ? ownerUserId : input.actorUserId,
    type: 'sample_data.loaded',
    summary: `${tenant.name}: sample data loaded (${counts.products} products, ${counts.passports} passports)`,
    data: { counts, ms },
  })

  return {
    ms,
    personas: PERSONA_KEYS.map((k, i) => ({
      key: k,
      userId: U[k],
      email: personaRows[i]!.email,
      name: PERSONA_DEFS[k].name,
    })),
    passports: passportDefs.map((p) => ({
      upi: PP[p.k].upi,
      state: publishedKeys.has(p.k) ? 'published' : p.target === 'published' ? 'approved' : p.target,
    })),
    counts,
  }
}

// ─── Clear / reset ───────────────────────────────────────────────────────────

/** Tables carrying `is_sample`, in a safe delete order (children before parents). */
const SAMPLE_TABLES = [
  'passport_scans',
  'passport_events',
  'passport_versions',
  'passports',
  'data_points',
  'tasks',
  'trace_units',
  'process_steps',
  'process_maps',
  'certificates',
  'materials',
  'sites',
  'products',
  'product_families',
  'parties',
  'files',
  'role_assignments',
  'memberships',
] as const

type Executor = Pick<typeof db, 'execute'>

async function deleteCount(tx: Executor, query: ReturnType<typeof sql>): Promise<number> {
  const res = (await tx.execute(query)) as unknown as { count?: number }
  return typeof res.count === 'number' ? res.count : 0
}

/** Which of `names` exist (tables owned by other features may not be migrated yet). */
async function existingTables(tx: Executor, names: string[]): Promise<Set<string>> {
  const rows = (await tx.execute(
    sql`select table_name from information_schema.tables where table_schema = 'public' and table_name in ${names}`,
  )) as unknown as { table_name: string }[]
  return new Set(rows.map((r) => r.table_name))
}

/**
 * Delete exactly the tenant's `isSample` rows (plus the persona users and rows
 * that only exist because of them), then null `sampleDataLoadedAt`.
 */
export async function clearSampleData(input: {
  tenantId: string
  actorUserId: string | null
}): Promise<{ deleted: Record<string, number>; ms: number }> {
  const started = Date.now()
  const T = input.tenantId
  const deleted: Record<string, number> = {}
  await db.transaction(async (tx) => {
    await tx.select({ id: tenants.id }).from(tenants).where(eq(tenants.id, T)).for('update')
    const personaIds = (
      await tx
        .select({ id: users.id })
        .from(users)
        .innerJoin(memberships, and(eq(memberships.userId, users.id), eq(memberships.tenantId, T)))
        .where(and(eq(users.isSample, true), eq(memberships.isSample, true)))
    ).map((r) => r.id)

    // Rows owned by other features that only exist because of sample rows.
    const present = await existingTables(tx, ['copilot_runs', 'access_review_items', 'access_requests'])
    const [hasCopilot, hasReviewItems, hasRequests] = [
      present.has('copilot_runs'),
      present.has('access_review_items'),
      present.has('access_requests'),
    ]
    if (hasCopilot)
      deleted.copilot_runs = await deleteCount(
        tx,
        sql`delete from copilot_runs where tenant_id = ${T} and product_id in (select id from products where tenant_id = ${T} and is_sample)`,
      )
    if (hasReviewItems)
      deleted.access_review_items = await deleteCount(
        tx,
        sql`delete from access_review_items where tenant_id = ${T} and role_assignment_id in (select id from role_assignments where tenant_id = ${T} and is_sample)`,
      )
    if (hasRequests && personaIds.length)
      deleted.access_requests = await deleteCount(
        tx,
        sql`delete from access_requests where tenant_id = ${T} and requester_user_id in ${personaIds}`,
      )
    // Brand theme keeps its settings but drops references to sample files.
    await tx.execute(
      sql`update brand_themes set
            logo_file_id = case when logo_file_id in (select id from files where tenant_id = ${T} and is_sample) then null else logo_file_id end,
            logo_dark_file_id = case when logo_dark_file_id in (select id from files where tenant_id = ${T} and is_sample) then null else logo_dark_file_id end,
            cover_file_id = case when cover_file_id in (select id from files where tenant_id = ${T} and is_sample) then null else cover_file_id end
          where tenant_id = ${T}`,
    )
    // No foreign keys in this schema, so the deletes can be pipelined in one round trip.
    const counts = await Promise.all(
      SAMPLE_TABLES.map((table) =>
        deleteCount(tx, sql`delete from ${sql.identifier(table)} where tenant_id = ${T} and is_sample = true`),
      ),
    )
    SAMPLE_TABLES.forEach((table, i) => (deleted[table] = counts[i] ?? 0))
    if (personaIds.length) {
      deleted.users = await deleteCount(
        tx,
        sql`delete from users u where u.is_sample = true and u.id in ${personaIds}
              and not exists (select 1 from memberships m where m.user_id = u.id)`,
      )
    }
    await tx.update(tenants).set({ sampleDataLoadedAt: null }).where(eq(tenants.id, T))
    await appendAudit(
      {
        tenantId: T,
        actorUserId: input.actorUserId,
        action: 'sample_data.cleared',
        entityType: 'tenant',
        entityId: T,
        data: { deleted },
      },
      tx,
    )
  })
  return { deleted, ms: Date.now() - started }
}

/** Every tenant-scoped table in the database (discovered, so tables added later are covered too). */
export async function tenantScopedTables(tx: Executor = db): Promise<string[]> {
  const rows = (await tx.execute(
    sql`select distinct table_name from information_schema.columns
        where table_schema = 'public' and column_name = 'tenant_id' order by table_name`,
  )) as unknown as { table_name: string }[]
  return rows.map((r) => r.table_name)
}

/** Platform-level tables that merely *mention* a tenant; never wiped by reset / purge. */
export const PLATFORM_TABLES = new Set(['tenants', 'leads', 'platform_events', 'audit_events'])

/**
 * Sandbox only: wipe the workspace back to an empty state. Keeps the tenant row,
 * the audit chain, every real (non-sample) org owner with their membership and
 * grants, and the acting user. Deletes sample persona users.
 */
export async function resetWorkspace(input: {
  tenantId: string
  actorUserId: string
}): Promise<{ deleted: Record<string, number>; ms: number }> {
  const started = Date.now()
  const T = input.tenantId
  const deleted: Record<string, number> = {}
  await db.transaction(async (tx) => {
    const [t] = await tx.select({ kind: tenants.kind }).from(tenants).where(eq(tenants.id, T)).for('update')
    if (!t) throw new SampleDataError('tenant_not_found')
    if (t.kind !== 'sandbox') throw new SampleDataError('not_sandbox')

    const keepers = new Set<string>([input.actorUserId])
    const owners = await tx
      .select({ userId: roleAssignments.userId })
      .from(roleAssignments)
      .where(
        and(
          eq(roleAssignments.tenantId, T),
          eq(roleAssignments.role, 'org_owner'),
          eq(roleAssignments.scopeType, 'org'),
          eq(roleAssignments.isSample, false),
        ),
      )
    for (const o of owners) keepers.add(o.userId)
    const keep = [...keepers]
    const personaIds = (
      await tx
        .select({ id: users.id })
        .from(users)
        .innerJoin(memberships, and(eq(memberships.userId, users.id), eq(memberships.tenantId, T)))
        .where(eq(users.isSample, true))
    ).map((r) => r.id)

    const tables = (await tenantScopedTables(tx)).filter((table) => !PLATFORM_TABLES.has(table))
    const counts = await Promise.all(
      tables.map((table) =>
        table === 'memberships' || table === 'role_assignments'
          ? deleteCount(
              tx,
              sql`delete from ${sql.identifier(table)} where tenant_id = ${T} and not (user_id in ${keep} and is_sample = false)`,
            )
          : deleteCount(tx, sql`delete from ${sql.identifier(table)} where tenant_id = ${T}`),
      ),
    )
    tables.forEach((table, i) => (deleted[table] = counts[i] ?? 0))
    if (personaIds.length) {
      deleted.users = await deleteCount(
        tx,
        sql`delete from users u where u.is_sample = true and u.id in ${personaIds}
              and not exists (select 1 from memberships m where m.user_id = u.id)`,
      )
    }
    await tx.update(tenants).set({ sampleDataLoadedAt: null }).where(eq(tenants.id, T))
    await appendAudit(
      {
        tenantId: T,
        actorUserId: input.actorUserId,
        action: 'workspace.reset',
        entityType: 'tenant',
        entityId: T,
        data: { deleted },
      },
      tx,
    )
  })
  return { deleted, ms: Date.now() - started }
}

/** Rows flagged `isSample` for a tenant, per table (workspace page + tests). */
export async function countSampleRows(tenantId: string): Promise<Record<string, number>> {
  const parts = SAMPLE_TABLES.map(
    (t) =>
      sql`select ${t}::text as t, count(*)::int as n from ${sql.identifier(t)} where tenant_id = ${tenantId} and is_sample`,
  )
  const rows = (await db.execute(sql.join(parts, sql` union all `))) as unknown as { t: string; n: number }[]
  return Object.fromEntries(rows.map((r) => [r.t, Number(r.n)]))
}
