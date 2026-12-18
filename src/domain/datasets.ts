/**
 * Versioned steel passport data sets (Fe Trail labels 1.0 / 1.5 / 2.0).
 *
 * Grounded in the draft ESPR steel delegated act (v5.2, NOT adopted — Annex VII
 * mandatory data), the JRC 2026 steel DPP content proposal (heat number as UPI,
 * per-field access tiers), EN 10204 / EN 10168 mill certificates, and the EU
 * CBAM operator communication template. Each version is a strict superset of
 * the previous one. Published data-set versions are immutable: change = new
 * version.
 */
import type { DataSetVersion } from '@/server/db/schema'

export type AccessTier = 'public' | 'legitimate' | 'authority'
export type Necessity = 'mandatory' | 'conditional' | 'optional'
export type AttrType = 'text' | 'number' | 'enum' | 'date' | 'boolean' | 'file' | 'percent'
export type AttrGroup =
  | 'identity'
  | 'product'
  | 'origin'
  | 'carbon'
  | 'circularity'
  | 'chemistry'
  | 'mechanical'
  | 'cbam'
  | 'certificates'
  | 'supply_chain'

export interface AttributeDef {
  key: string
  label: string
  labelZh: string
  group: AttrGroup
  type: AttrType
  tier: AccessTier
  necessity: Necessity
  unit?: string
  options?: { value: string; label: string; labelZh: string }[]
  /** evidence file expected when submitted */
  evidence?: boolean
  /** process-template step key that normally supplies this attribute */
  defaultStep?: string
  /** first data-set version that contains it */
  since: DataSetVersion
}

export const GROUP_LABELS: Record<AttrGroup, { en: string; zh: string }> = {
  identity: { en: 'Identity', zh: '标识' },
  product: { en: 'Product', zh: '产品' },
  origin: { en: 'Origin & route', zh: '产地与工艺路线' },
  carbon: { en: 'Carbon footprint', zh: '碳足迹' },
  circularity: { en: 'Recycled content & circularity', zh: '再生含量与循环性' },
  chemistry: { en: 'Chemical composition', zh: '化学成分' },
  mechanical: { en: 'Mechanical properties', zh: '力学性能' },
  cbam: { en: 'CBAM embedded emissions', zh: 'CBAM 隐含排放' },
  certificates: { en: 'Certificates & declarations', zh: '证书与声明' },
  supply_chain: { en: 'Supply chain', zh: '供应链' },
}

const ROUTE_OPTIONS = [
  { value: 'bf_bof', label: 'BF-BOF', labelZh: '高炉-转炉' },
  { value: 'dri_eaf', label: 'DRI-EAF', labelZh: '直接还原铁-电炉' },
  { value: 'scrap_eaf', label: 'Scrap-EAF', labelZh: '全废钢电炉' },
]
const CLASS_OPTIONS = ['A', 'B', 'C', 'D', 'E'].map((c) => ({ value: c, label: `Class ${c}`, labelZh: `${c} 级` }))

export const ATTRIBUTES: AttributeDef[] = [
  // ── 1.0 Regulatory minimum (draft DA Annex VII, model level) ─────────────
  {
    key: 'identity.upi',
    label: 'Unique product identifier (UPI)',
    labelZh: '产品唯一标识 (UPI)',
    group: 'identity',
    type: 'text',
    tier: 'public',
    necessity: 'mandatory',
    since: '1.0',
  },
  {
    key: 'identity.model_id',
    label: 'Model identifier',
    labelZh: '型号标识',
    group: 'identity',
    type: 'text',
    tier: 'public',
    necessity: 'mandatory',
    since: '1.0',
  },
  {
    key: 'identity.cn_code',
    label: 'CN / TARIC code',
    labelZh: 'CN / TARIC 编码',
    group: 'identity',
    type: 'text',
    tier: 'public',
    necessity: 'mandatory',
    since: '1.0',
  },
  {
    key: 'identity.operator_id',
    label: 'Operator identifier (UOI · USCC)',
    labelZh: '经营者标识 (UOI · 统一社会信用代码)',
    group: 'identity',
    type: 'text',
    tier: 'public',
    necessity: 'mandatory',
    since: '1.0',
  },
  {
    key: 'identity.facility_id',
    label: 'Facility identifier (UFI)',
    labelZh: '设施标识 (UFI)',
    group: 'identity',
    type: 'text',
    tier: 'public',
    necessity: 'mandatory',
    since: '1.0',
  },
  {
    key: 'product.grade',
    label: 'Steel grade & designation',
    labelZh: '钢种牌号',
    group: 'product',
    type: 'text',
    tier: 'public',
    necessity: 'mandatory',
    since: '1.0',
  },
  {
    key: 'product.standard',
    label: 'Product standard',
    labelZh: '产品标准',
    group: 'product',
    type: 'text',
    tier: 'public',
    necessity: 'mandatory',
    since: '1.0',
  },
  {
    key: 'product.form',
    label: 'Product form',
    labelZh: '产品形态',
    group: 'product',
    type: 'text',
    tier: 'public',
    necessity: 'mandatory',
    since: '1.0',
  },
  {
    key: 'origin.route',
    label: 'Technology route',
    labelZh: '工艺路线',
    group: 'origin',
    type: 'enum',
    options: ROUTE_OPTIONS,
    tier: 'public',
    necessity: 'mandatory',
    since: '1.0',
    defaultStep: 'steelmaking',
  },
  {
    key: 'origin.country',
    label: 'Country of origin',
    labelZh: '原产国',
    group: 'origin',
    type: 'text',
    tier: 'public',
    necessity: 'mandatory',
    since: '1.0',
  },
  {
    key: 'origin.melt_pour_country',
    label: 'Country of melt & pour',
    labelZh: '熔炼与浇铸国',
    group: 'origin',
    type: 'text',
    tier: 'public',
    necessity: 'mandatory',
    since: '1.0',
    defaultStep: 'steelmaking',
  },
  {
    key: 'origin.manufacturing_date',
    label: 'Manufacturing date',
    labelZh: '生产日期',
    group: 'origin',
    type: 'date',
    tier: 'public',
    necessity: 'mandatory',
    since: '1.0',
    defaultStep: 'hot_rolling',
  },
  {
    key: 'carbon.pcf',
    label: 'Carbon footprint (cradle-to-gate)',
    labelZh: '碳足迹（摇篮到大门）',
    group: 'carbon',
    type: 'number',
    unit: 't CO₂e/t',
    tier: 'public',
    necessity: 'mandatory',
    since: '1.0',
    evidence: true,
  },
  {
    key: 'carbon.performance_class',
    label: 'Carbon performance class',
    labelZh: '碳绩效等级',
    group: 'carbon',
    type: 'enum',
    options: CLASS_OPTIONS,
    tier: 'public',
    necessity: 'mandatory',
    since: '1.0',
  },
  {
    key: 'carbon.method',
    label: 'Calculation method',
    labelZh: '核算方法',
    group: 'carbon',
    type: 'text',
    tier: 'public',
    necessity: 'mandatory',
    since: '1.0',
  },
  {
    key: 'circularity.recycled_content',
    label: 'Recycled content',
    labelZh: '再生含量',
    group: 'circularity',
    type: 'percent',
    unit: '%',
    tier: 'public',
    necessity: 'mandatory',
    since: '1.0',
    defaultStep: 'raw_materials',
  },
  {
    key: 'chemistry.soc',
    label: 'Substances of concern (Cu / Pb / Sn above threshold)',
    labelZh: '关注物质（铜/铅/锡超阈值）',
    group: 'chemistry',
    type: 'text',
    tier: 'public',
    necessity: 'mandatory',
    since: '1.0',
    defaultStep: 'secondary_metallurgy',
  },

  // ── 1.5 Batch & CBAM-ready ────────────────────────────────────────────────
  {
    key: 'identity.heat_number',
    label: 'Heat number',
    labelZh: '炉号',
    group: 'identity',
    type: 'text',
    tier: 'public',
    necessity: 'mandatory',
    since: '1.5',
    defaultStep: 'steelmaking',
  },
  {
    key: 'identity.upstream_dpp',
    label: 'Upstream passport link',
    labelZh: '上游护照链接',
    group: 'identity',
    type: 'text',
    tier: 'legitimate',
    necessity: 'conditional',
    since: '1.5',
  },
  {
    key: 'chemistry.c',
    label: 'Carbon (C)',
    labelZh: '碳 (C)',
    group: 'chemistry',
    type: 'number',
    unit: '%',
    tier: 'legitimate',
    necessity: 'mandatory',
    since: '1.5',
    defaultStep: 'secondary_metallurgy',
    evidence: true,
  },
  {
    key: 'chemistry.mn',
    label: 'Manganese (Mn)',
    labelZh: '锰 (Mn)',
    group: 'chemistry',
    type: 'number',
    unit: '%',
    tier: 'legitimate',
    necessity: 'mandatory',
    since: '1.5',
    defaultStep: 'secondary_metallurgy',
  },
  {
    key: 'chemistry.si',
    label: 'Silicon (Si)',
    labelZh: '硅 (Si)',
    group: 'chemistry',
    type: 'number',
    unit: '%',
    tier: 'legitimate',
    necessity: 'mandatory',
    since: '1.5',
    defaultStep: 'secondary_metallurgy',
  },
  {
    key: 'chemistry.p',
    label: 'Phosphorus (P)',
    labelZh: '磷 (P)',
    group: 'chemistry',
    type: 'number',
    unit: '%',
    tier: 'legitimate',
    necessity: 'mandatory',
    since: '1.5',
    defaultStep: 'secondary_metallurgy',
  },
  {
    key: 'chemistry.s',
    label: 'Sulphur (S)',
    labelZh: '硫 (S)',
    group: 'chemistry',
    type: 'number',
    unit: '%',
    tier: 'legitimate',
    necessity: 'mandatory',
    since: '1.5',
    defaultStep: 'secondary_metallurgy',
  },
  {
    key: 'chemistry.cu',
    label: 'Copper (Cu)',
    labelZh: '铜 (Cu)',
    group: 'chemistry',
    type: 'number',
    unit: '%',
    tier: 'legitimate',
    necessity: 'mandatory',
    since: '1.5',
    defaultStep: 'secondary_metallurgy',
  },
  {
    key: 'chemistry.cev',
    label: 'Carbon equivalent (CEV)',
    labelZh: '碳当量 (CEV)',
    group: 'chemistry',
    type: 'number',
    tier: 'legitimate',
    necessity: 'optional',
    since: '1.5',
  },
  {
    key: 'mechanical.yield',
    label: 'Yield strength (ReH)',
    labelZh: '屈服强度 (ReH)',
    group: 'mechanical',
    type: 'number',
    unit: 'MPa',
    tier: 'legitimate',
    necessity: 'mandatory',
    since: '1.5',
    defaultStep: 'testing',
    evidence: true,
  },
  {
    key: 'mechanical.tensile',
    label: 'Tensile strength (Rm)',
    labelZh: '抗拉强度 (Rm)',
    group: 'mechanical',
    type: 'number',
    unit: 'MPa',
    tier: 'legitimate',
    necessity: 'mandatory',
    since: '1.5',
    defaultStep: 'testing',
  },
  {
    key: 'mechanical.elongation',
    label: 'Elongation (A)',
    labelZh: '断后伸长率 (A)',
    group: 'mechanical',
    type: 'number',
    unit: '%',
    tier: 'legitimate',
    necessity: 'mandatory',
    since: '1.5',
    defaultStep: 'testing',
  },
  {
    key: 'certificates.mtc',
    label: 'Inspection certificate EN 10204 3.1',
    labelZh: '质量证明书 EN 10204 3.1',
    group: 'certificates',
    type: 'file',
    tier: 'legitimate',
    necessity: 'mandatory',
    since: '1.5',
    defaultStep: 'testing',
    evidence: true,
  },
  {
    key: 'circularity.pre_consumer',
    label: 'Pre-consumer scrap share',
    labelZh: '消费前废钢占比',
    group: 'circularity',
    type: 'percent',
    unit: '%',
    tier: 'authority',
    necessity: 'mandatory',
    since: '1.5',
    defaultStep: 'raw_materials',
  },
  {
    key: 'circularity.post_consumer',
    label: 'Post-consumer scrap share',
    labelZh: '消费后废钢占比',
    group: 'circularity',
    type: 'percent',
    unit: '%',
    tier: 'authority',
    necessity: 'mandatory',
    since: '1.5',
    defaultStep: 'raw_materials',
  },
  {
    key: 'cbam.installation_id',
    label: 'CBAM installation ID',
    labelZh: 'CBAM 设施编号',
    group: 'cbam',
    type: 'text',
    tier: 'legitimate',
    necessity: 'conditional',
    since: '1.5',
  },
  {
    key: 'cbam.direct_see',
    label: 'Specific direct embedded emissions',
    labelZh: '直接隐含排放强度',
    group: 'cbam',
    type: 'number',
    unit: 't CO₂e/t',
    tier: 'legitimate',
    necessity: 'conditional',
    since: '1.5',
    defaultStep: 'steelmaking',
    evidence: true,
  },
  {
    key: 'cbam.indirect_see',
    label: 'Specific indirect embedded emissions',
    labelZh: '间接隐含排放强度',
    group: 'cbam',
    type: 'number',
    unit: 't CO₂e/t',
    tier: 'legitimate',
    necessity: 'conditional',
    since: '1.5',
    defaultStep: 'steelmaking',
  },
  {
    key: 'cbam.precursor_see',
    label: 'Precursor embedded emissions',
    labelZh: '前体隐含排放',
    group: 'cbam',
    type: 'number',
    unit: 't CO₂e/t',
    tier: 'legitimate',
    necessity: 'conditional',
    since: '1.5',
    defaultStep: 'ironmaking',
    evidence: true,
  },
  {
    key: 'cbam.value_basis',
    label: 'Actual or default values',
    labelZh: '实际值或默认值',
    group: 'cbam',
    type: 'enum',
    options: [
      { value: 'actual', label: 'Actual', labelZh: '实际值' },
      { value: 'default', label: 'Default', labelZh: '默认值' },
    ],
    tier: 'legitimate',
    necessity: 'conditional',
    since: '1.5',
  },
  {
    key: 'certificates.epd',
    label: 'EPD reference',
    labelZh: 'EPD 编号',
    group: 'certificates',
    type: 'text',
    tier: 'public',
    necessity: 'optional',
    since: '1.5',
  },
  {
    key: 'certificates.reach',
    label: 'REACH declaration',
    labelZh: 'REACH 声明',
    group: 'certificates',
    type: 'file',
    tier: 'legitimate',
    necessity: 'optional',
    since: '1.5',
    evidence: true,
  },
  {
    key: 'carbon.energy_mix',
    label: 'Renewable electricity share',
    labelZh: '可再生电力占比',
    group: 'carbon',
    type: 'percent',
    unit: '%',
    tier: 'public',
    necessity: 'optional',
    since: '1.5',
  },

  // ── 2.0 Multi-tier & verified ────────────────────────────────────────────
  {
    key: 'supply_chain.ore_origin',
    label: 'Iron ore / pellet origin',
    labelZh: '铁矿石 / 球团产地',
    group: 'supply_chain',
    type: 'text',
    tier: 'legitimate',
    necessity: 'mandatory',
    since: '2.0',
    defaultStep: 'raw_materials',
    evidence: true,
  },
  {
    key: 'supply_chain.scrap_origin',
    label: 'Scrap origin & mass balance',
    labelZh: '废钢来源与质量平衡',
    group: 'supply_chain',
    type: 'text',
    tier: 'legitimate',
    necessity: 'mandatory',
    since: '2.0',
    defaultStep: 'raw_materials',
    evidence: true,
  },
  {
    key: 'supply_chain.supplier_declarations',
    label: 'Supplier & sub-supplier declarations',
    labelZh: '供应商及下级供应商声明',
    group: 'supply_chain',
    type: 'file',
    tier: 'legitimate',
    necessity: 'mandatory',
    since: '2.0',
    evidence: true,
  },
  {
    key: 'carbon.scope1',
    label: 'Scope 1 share',
    labelZh: '范围一排放',
    group: 'carbon',
    type: 'number',
    unit: 't CO₂e/t',
    tier: 'legitimate',
    necessity: 'mandatory',
    since: '2.0',
  },
  {
    key: 'carbon.scope2',
    label: 'Scope 2 share',
    labelZh: '范围二排放',
    group: 'carbon',
    type: 'number',
    unit: 't CO₂e/t',
    tier: 'legitimate',
    necessity: 'mandatory',
    since: '2.0',
  },
  {
    key: 'carbon.scope3_upstream',
    label: 'Upstream scope 3 share',
    labelZh: '上游范围三排放',
    group: 'carbon',
    type: 'number',
    unit: 't CO₂e/t',
    tier: 'legitimate',
    necessity: 'mandatory',
    since: '2.0',
  },
  {
    key: 'carbon.primary_data_share',
    label: 'Primary data share',
    labelZh: '一手数据占比',
    group: 'carbon',
    type: 'percent',
    unit: '%',
    tier: 'legitimate',
    necessity: 'optional',
    since: '2.0',
  },
  {
    key: 'certificates.verification',
    label: 'Third-party verification statement (ISO 14064-3)',
    labelZh: '第三方核查声明 (ISO 14064-3)',
    group: 'certificates',
    type: 'file',
    tier: 'legitimate',
    necessity: 'mandatory',
    since: '2.0',
    evidence: true,
  },
  {
    key: 'certificates.low_carbon_label',
    label: 'Low-carbon classification (C2F / ResponsibleSteel / LESS)',
    labelZh: '低碳分级 (C2F / ResponsibleSteel / LESS)',
    group: 'certificates',
    type: 'text',
    tier: 'public',
    necessity: 'optional',
    since: '2.0',
  },
  {
    key: 'circularity.end_of_life',
    label: 'End-of-life & recyclability guidance',
    labelZh: '寿命终期与可回收性说明',
    group: 'circularity',
    type: 'text',
    tier: 'public',
    necessity: 'optional',
    since: '2.0',
  },
]

export const ATTRIBUTE_BY_KEY: Record<string, AttributeDef> = Object.fromEntries(ATTRIBUTES.map((a) => [a.key, a]))

const ORDER: DataSetVersion[] = ['1.0', '1.5', '2.0']

export interface DataSetDef {
  version: DataSetVersion
  name: string
  nameZh: string
  summary: string
  summaryZh: string
  attributes: AttributeDef[]
}

function upTo(v: DataSetVersion): AttributeDef[] {
  const idx = ORDER.indexOf(v)
  return ATTRIBUTES.filter((a) => ORDER.indexOf(a.since) <= idx)
}

export const DATA_SETS: Record<DataSetVersion, DataSetDef> = {
  '1.0': {
    version: '1.0',
    name: 'Regulatory minimum',
    nameZh: '法规最低要求',
    summary:
      'Model-level data required by the draft ESPR steel act: identity, grade, route, origin, carbon footprint and class, recycled content, substances of concern.',
    summaryZh:
      '欧盟 ESPR 钢铁授权法案草案要求的型号级数据：标识、牌号、工艺路线、产地、碳足迹与等级、再生含量、关注物质。',
    attributes: upTo('1.0'),
  },
  '1.5': {
    version: '1.5',
    name: 'Batch & CBAM-ready',
    nameZh: '批次级 · CBAM 就绪',
    summary:
      'Adds heat-level traceability, the EN 10204 3.1 mill certificate (chemistry, mechanical), pre/post-consumer split and CBAM embedded emissions.',
    summaryZh: '增加炉号级追溯、EN 10204 3.1 质量证明书（化学成分、力学性能）、消费前/后废钢占比及 CBAM 隐含排放。',
    attributes: upTo('1.5'),
  },
  '2.0': {
    version: '2.0',
    name: 'Multi-tier & verified',
    nameZh: '多级供应链 · 第三方核查',
    summary:
      'Adds supplier and sub-supplier declarations, raw-material origin, scope split and third-party verification.',
    summaryZh: '增加供应商及下级供应商声明、原材料产地、排放范围拆分及第三方核查。',
    attributes: upTo('2.0'),
  },
}

export const DATA_SET_VERSIONS = ORDER

/** Draft DA performance-class thresholds for hot-rolled flat products (t CO2e/t). Draft — not adopted. */
export const HRC_CLASS_THRESHOLDS: { cls: 'A' | 'B' | 'C' | 'D' | 'E'; max: number }[] = [
  { cls: 'A', max: 0.5 },
  { cls: 'B', max: 1.2 },
  { cls: 'C', max: 2.3 },
  { cls: 'D', max: 3.0 },
  { cls: 'E', max: Number.POSITIVE_INFINITY },
]

export function performanceClass(pcf: number): 'A' | 'B' | 'C' | 'D' | 'E' {
  return (HRC_CLASS_THRESHOLDS.find((t) => pcf < t.max) ?? { cls: 'E' as const }).cls
}
