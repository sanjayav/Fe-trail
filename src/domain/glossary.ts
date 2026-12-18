/**
 * Steel, CBAM and platform glossary — shown in the Guide panel and by `<Term k="…">`.
 *
 * Each entry has a plain-language definition (1–2 sentences) in English and in
 * native Simplified Chinese (written fresh, not translated; see
 * docs/I18N_ZH_STYLE.md). Chinese terms follow the glossary in that guide.
 */

export type GlossaryCategory = 'steel' | 'carbon' | 'cbam' | 'identity' | 'platform'

export interface GlossaryEntry {
  key: string
  category: GlossaryCategory
  term: string
  termZh: string
  /** short form / abbreviation shown as a chip (CBAM, PCF, BPN…) */
  abbr?: string
  def: string
  defZh: string
  /** extra search words (both languages) */
  aliases?: string[]
}

export const GLOSSARY_CATEGORIES: { key: GlossaryCategory; en: string; zh: string }[] = [
  { key: 'steel', en: 'Steelmaking', zh: '钢铁生产' },
  { key: 'carbon', en: 'Carbon & circularity', zh: '碳排放与循环' },
  { key: 'cbam', en: 'CBAM', zh: 'CBAM' },
  { key: 'identity', en: 'Identifiers', zh: '标识编码' },
  { key: 'platform', en: 'Platform', zh: '平台功能' },
]

export const GLOSSARY: GlossaryEntry[] = [
  // ─── Steelmaking ──────────────────────────────────────────────────────────
  {
    key: 'heat',
    category: 'steel',
    term: 'Heat / heat number',
    termZh: '炉次 / 炉号',
    def: 'One batch of molten steel from a single furnace charge, identified by its heat number. Chemistry and traceability start at the heat.',
    defZh: '一次冶炼得到的一炉钢水，以炉号标识。化学成分和追溯链都从炉次开始。',
    aliases: ['heat number', 'melt', '熔炼'],
  },
  {
    key: 'slab',
    category: 'steel',
    term: 'Slab',
    termZh: '板坯',
    def: 'A semi-finished block cast from a heat on the continuous caster, later rolled into plate or coil. One heat usually yields several slabs.',
    defZh: '连铸机浇铸出的半成品，随后轧制成钢板或钢卷。一个炉次通常可浇铸多块板坯。',
    aliases: ['caster', '连铸'],
  },
  {
    key: 'coil',
    category: 'steel',
    term: 'Coil / coil number',
    termZh: '钢卷 / 卷号',
    def: 'Rolled steel strip wound into a coil, each with its own coil number. It is usually the unit a passport is issued for.',
    defZh: '轧制后卷取成卷的带钢，每卷有唯一卷号。数字护照通常以钢卷为单位签发。',
    aliases: ['HRC', 'hot-rolled coil', '热轧卷'],
  },
  {
    key: 'bfBof',
    category: 'steel',
    term: 'Blast furnace – basic oxygen furnace',
    termZh: '高炉-转炉长流程',
    abbr: 'BF-BOF',
    def: 'Iron ore is reduced to hot metal with coke in a blast furnace, then refined into steel in a converter. It is the most carbon-intensive route.',
    defZh: '在高炉中用焦炭把铁矿石还原成铁水，再进入转炉炼钢。是碳排放强度最高的工艺路线。',
    aliases: ['blast furnace', 'BOF', '高炉', '转炉', '长流程'],
  },
  {
    key: 'eaf',
    category: 'steel',
    term: 'Electric arc furnace',
    termZh: '电炉短流程',
    abbr: 'EAF',
    def: 'Melts scrap and/or DRI with electricity. Its footprint depends mostly on the scrap share and on how clean the power grid is.',
    defZh: '用电能熔化废钢或直接还原铁炼钢。碳排放主要取决于废钢比和电网排放因子。',
    aliases: ['electric arc', '电弧炉', '短流程'],
  },
  {
    key: 'dri',
    category: 'steel',
    term: 'Direct reduced iron',
    termZh: '直接还原铁',
    abbr: 'DRI',
    def: 'Iron ore reduced in the solid state with natural gas or hydrogen, without a blast furnace, then melted in an EAF. Hydrogen-based DRI is the main low-carbon route.',
    defZh: '不经高炉、在固态下用天然气或氢气还原铁矿石得到的金属铁，再送电炉熔炼。氢基直接还原是低碳炼钢的主要方向。',
    aliases: ['sponge iron', 'HBI', '海绵铁', '氢冶金'],
  },
  {
    key: 'en10204',
    category: 'steel',
    term: 'Mill test certificate (EN 10204 3.1)',
    termZh: '质量证明书（EN 10204 3.1）',
    abbr: '3.1',
    def: "Issued by the mill's authorised inspector, independent of production, confirming the test results of the delivered product. Type 3.2 is also countersigned by an independent third party.",
    defZh: '由钢厂授权、独立于生产部门的检验代表签发，确认所交付产品的检验结果。3.2 型还需第三方检验机构会签。',
    aliases: ['MTC', 'inspection certificate', '质保书', '材质证明'],
  },
  {
    key: 'chemistry',
    category: 'steel',
    term: 'Chemical composition / mechanical properties',
    termZh: '化学成分 / 力学性能',
    def: 'The element contents measured per heat (C, Mn, Si…) and the strength and elongation tested on the product. Both appear on the mill certificate.',
    defZh: '按炉次检测的元素含量（碳、锰、硅等）以及对成品测试的强度、伸长率等指标，均列于质量证明书。',
    aliases: ['yield strength', 'tensile', '屈服强度', '抗拉强度'],
  },
  {
    key: 'installation',
    category: 'steel',
    term: 'Installation (CBAM) / site',
    termZh: '装置（CBAM）/ 生产基地',
    def: 'Under CBAM, the place where production processes run, such as one steelworks. Emissions are reported per installation.',
    defZh: 'CBAM 中开展生产活动的固定场所，例如一座钢厂。隐含排放按装置申报。',
    aliases: ['plant', 'facility', 'works', '设施', '工厂'],
  },

  // ─── Carbon & circularity ────────────────────────────────────────────────
  {
    key: 'pcf',
    category: 'carbon',
    term: 'Product carbon footprint',
    termZh: '产品碳足迹',
    abbr: 'PCF',
    def: 'Greenhouse-gas emissions per tonne of product across the life-cycle stages in scope, expressed in t CO₂e/t.',
    defZh: '产品在核算边界内各生命周期阶段的温室气体排放，单位为吨二氧化碳当量/吨。',
    aliases: ['carbon footprint', 'CO2e', '碳足迹'],
  },
  {
    key: 'carbonClass',
    category: 'carbon',
    term: 'Carbon performance class',
    termZh: '碳绩效等级',
    def: 'A grade (A–E) that places a product’s carbon footprint on a reference scale, so buyers can compare low-carbon steel at a glance. The thresholds are still in draft.',
    defZh: '将产品碳足迹对照参考区间划分的等级（A–E），便于采购方快速比较低碳钢材。分级阈值目前仍为草案。',
    aliases: ['performance class', 'class A', '等级'],
  },
  {
    key: 'recycledContent',
    category: 'carbon',
    term: 'Recycled content',
    termZh: '再生料含量',
    def: 'The share of the steel’s metallic input that comes from scrap, reported separately for pre-consumer and post-consumer scrap.',
    defZh: '钢材金属原料中来自废钢的比例，按加工废钢和社会废钢分别填报。',
    aliases: ['scrap share', '废钢比', '再生含量'],
  },
  {
    key: 'scrap',
    category: 'carbon',
    term: 'Pre-consumer / post-consumer scrap',
    termZh: '加工废钢 / 社会废钢',
    def: 'Pre-consumer scrap is offcuts from manufacturing; post-consumer scrap comes from products at end of life, such as cars and buildings.',
    defZh: '加工废钢是制造过程中产生的边角料；社会废钢来自报废汽车、拆除建筑等使用后的产品。',
    aliases: ['scrap', '废钢'],
  },
  {
    key: 'directIndirect',
    category: 'carbon',
    term: 'Direct / indirect emissions',
    termZh: '直接排放 / 间接排放',
    def: 'Direct emissions come from fuels and processes at the installation; indirect emissions come from producing the electricity it uses.',
    defZh: '直接排放来自装置内的燃料燃烧和工艺过程；间接排放来自所耗电力的生产。',
    aliases: ['scope 1', 'scope 2', '范围一', '范围二'],
  },
  {
    key: 'verifier',
    category: 'carbon',
    term: 'Verifier / verification',
    termZh: '核查机构 / 第三方核查',
    def: 'An accredited third party that checks emission data and carbon-footprint claims before customers or authorities rely on them.',
    defZh: '经认可的第三方机构，在客户或监管机构采信之前，对排放数据和碳足迹声明进行核查。',
    aliases: ['accredited', 'assurance', '核查'],
  },

  // ─── CBAM ────────────────────────────────────────────────────────────────
  {
    key: 'cbam',
    category: 'cbam',
    term: 'Carbon Border Adjustment Mechanism',
    termZh: '欧盟碳边境调节机制',
    abbr: 'CBAM',
    def: 'The EU scheme that puts a carbon price on imports such as steel. Since 2026 importers must buy CBAM certificates for the embedded emissions of their goods.',
    defZh: '欧盟对钢铁等进口商品的碳排放计价的机制。自 2026 年起进入正式实施期，进口商需按商品隐含排放购买 CBAM 证书。',
    aliases: ['carbon border', '碳关税', '碳边境'],
  },
  {
    key: 'embeddedEmissions',
    category: 'cbam',
    term: 'Embedded emissions',
    termZh: '隐含排放',
    abbr: 'SEE',
    def: 'Greenhouse gases released to produce the goods, including those of relevant precursors. Reported per tonne as specific embedded emissions.',
    defZh: '生产该商品所产生的温室气体排放，包含相关前体材料的排放。以每吨产品的单位隐含排放申报。',
    aliases: ['specific embedded emissions', 'embedded', '单位隐含排放'],
  },
  {
    key: 'precursor',
    category: 'cbam',
    term: 'Precursor',
    termZh: '前体材料',
    def: 'An input that is itself a CBAM good, such as pig iron, DRI or crude steel. Its emissions are added to those of the final product.',
    defZh: '本身也属于 CBAM 范围的投入品，如生铁、直接还原铁、粗钢等，其排放需计入最终产品。',
    aliases: ['pig iron', '生铁', '粗钢'],
  },
  {
    key: 'defaultActual',
    category: 'cbam',
    term: 'Default vs actual values',
    termZh: '默认值 / 实际值',
    def: 'Actual values come from measured installation data. Default values are published by the EU for when data is missing, and are deliberately high.',
    defZh: '实际值基于装置的实测数据；默认值由欧盟公布，在缺少数据时使用，取值通常偏高。',
    aliases: ['default value', 'actual value', '默认值', '实际值'],
  },
  {
    key: 'cnCode',
    category: 'cbam',
    term: 'CN code',
    termZh: 'CN 编码',
    abbr: 'CN',
    def: 'The 8-digit EU Combined Nomenclature code that classifies goods — for example 7208 for hot-rolled flat products. It decides whether CBAM applies.',
    defZh: '欧盟《组合命名法》8 位商品编码，例如 7208 为热轧板卷。决定商品是否纳入 CBAM。',
    aliases: ['TARIC', 'HS code', '海关编码', '税则号'],
  },
  {
    key: 'operatorTemplate',
    category: 'cbam',
    term: 'Operator communication template',
    termZh: '运营者数据通报模板',
    def: 'The EU template a producer uses to pass installation emissions data to its EU importers. Fe Trail exports it directly from published passports.',
    defZh: '生产商向欧盟进口商传递装置排放数据的欧盟标准模板。Fe Trail 可直接从已发布护照导出。',
    aliases: ['communication template', 'export', '导出'],
  },

  // ─── Identifiers ─────────────────────────────────────────────────────────
  {
    key: 'dpp',
    category: 'identity',
    term: 'Digital product passport',
    termZh: '数字产品护照',
    abbr: 'DPP',
    def: 'A digital record that travels with the product: identity, composition, carbon footprint and compliance data, opened by scanning its QR code.',
    defZh: '随产品流转的数字档案，涵盖身份、成分、碳足迹与合规信息，扫描二维码即可查看。',
    aliases: ['passport', '护照', '数字护照'],
  },
  {
    key: 'upi',
    category: 'identity',
    term: 'Unique product identifier',
    termZh: '产品唯一标识',
    abbr: 'UPI',
    def: 'The ID of one passport. It is encoded in the QR code on the coil tag and never reused.',
    defZh: '每份护照的唯一编号，编入钢卷标签上的二维码，不会重复使用。',
    aliases: ['QR', '二维码'],
  },
  {
    key: 'bpn',
    category: 'identity',
    term: 'Business partner number',
    termZh: '业务伙伴编号',
    abbr: 'BPN',
    def: 'The Catena-X identifier for trading partners: BPNL for a legal entity, BPNS for a site, BPNA for an address. 16 characters with check digits.',
    defZh: 'Catena-X 业务伙伴编号：BPNL 标识法人，BPNS 标识生产基地，BPNA 标识地址，共 16 位并含校验位。',
    aliases: ['BPNL', 'BPNS', 'Catena-X'],
  },
  {
    key: 'uscc',
    category: 'identity',
    term: 'Unified social credit code',
    termZh: '统一社会信用代码',
    abbr: 'USCC',
    def: "China's 18-character legal identifier for a registered organisation (GB 32100). Fe Trail checks its check digit.",
    defZh: '依据 GB 32100 编制的 18 位法人和其他组织身份代码。系统会自动校验其校验位。',
    aliases: ['credit code', '信用代码', '营业执照'],
  },
  {
    key: 'signature',
    category: 'identity',
    term: 'Signature verification',
    termZh: '签名验证',
    def: 'Each published passport version is digitally signed. Anyone can verify that it has not been changed since it was issued.',
    defZh: '每个已发布的护照版本都有数字签名，任何人都可以验证其签发后未被篡改。',
    aliases: ['Ed25519', 'issuer', 'signed', '签发方', '数字签名'],
  },

  // ─── Platform ────────────────────────────────────────────────────────────
  {
    key: 'dataSet',
    category: 'platform',
    term: 'Data set version 1.0 / 1.5 / 2.0',
    termZh: '数据集版本 1.0 / 1.5 / 2.0',
    def: '1.0 is the regulatory minimum per product model; 1.5 adds heat-level traceability, the mill certificate and CBAM; 2.0 adds multi-tier supplier data and third-party verification.',
    defZh: '1.0 为型号级法规最低要求；1.5 增加炉号级追溯、质量证明书和 CBAM 数据；2.0 增加多级供应商数据与第三方核查。',
    aliases: ['data set', '1.0', '1.5', '2.0', '数据集'],
  },
  {
    key: 'accessTiers',
    category: 'platform',
    term: 'Access tiers',
    termZh: '访问层级',
    def: 'Every passport field is public, legitimate-interest (customers, recyclers) or authority-only. A scan shows only what that viewer is entitled to see.',
    defZh: '护照的每个字段分属公开、授权方或监管三个层级。扫码时只展示访问者有权查看的内容。',
    aliases: ['public view', 'legitimate interest', 'authority', '公开视图', '授权方视图', '监管视图'],
  },
  {
    key: 'processMap',
    category: 'platform',
    term: 'Process map / step',
    termZh: '工艺流程图 / 工序',
    def: 'The chain of production steps for a product, e.g. sinter → blast furnace → converter → caster → hot strip mill. Each step collects its own data.',
    defZh: '产品的生产工序链，如烧结 → 高炉 → 转炉 → 连铸 → 热轧，每道工序各自采集数据。',
    aliases: ['process', 'step', '流程', '工序'],
  },
  {
    key: 'stepOwner',
    category: 'platform',
    term: 'Step owner',
    termZh: '工序负责人',
    def: 'The person responsible for the data of one process step. They can fill it in themselves or delegate it to a supplier.',
    defZh: '对某道工序数据负责的人员，可自行填报，也可转派给供应商。',
  },
  {
    key: 'dataTask',
    category: 'platform',
    term: 'Data request (task)',
    termZh: '填报任务',
    def: 'A request for specific data fields, sent to a colleague or a supplier, with a due date and a review step.',
    defZh: '向同事或供应商发起的数据采集请求，含指定字段、截止日期和审核环节。',
    aliases: ['task', 'request', '任务', '数据请求'],
  },
  {
    key: 'delegate',
    category: 'platform',
    term: 'Delegate',
    termZh: '转派',
    def: 'Passing a task on to someone better placed to answer it, such as a sub-supplier. The chain of hand-offs stays visible.',
    defZh: '把任务交给更合适的人填报，例如二级供应商。每一次转派都有记录可查。',
    aliases: ['delegation', 'forward', '委派'],
  },
  {
    key: 'subSupplier',
    category: 'platform',
    term: 'Supplier / sub-supplier (tier N)',
    termZh: '供应商 / 二级供应商',
    def: 'Your direct suppliers are tier 1; the companies supplying them are tier 2 and beyond. Suppliers invite their own sub-suppliers from the portal.',
    defZh: '直接供货方为一级供应商，其上游依次为二级、三级供应商。供应商可在门户中自行邀请自己的二级供应商。',
    aliases: ['tier', 'supply chain', '下级供应商', '一级供应商', '供应链'],
  },
  {
    key: 'evidence',
    category: 'platform',
    term: 'Evidence',
    termZh: '佐证材料',
    def: 'Documents that back up a submitted value — mill certificates, invoices, lab reports. Each file is fingerprinted so it cannot be swapped later.',
    defZh: '支撑所填数据的文件，如质量证明书、发票、检测报告。每个文件都会计算指纹，事后无法替换。',
    aliases: ['attachment', 'upload', '附件', '证明材料'],
  },
  {
    key: 'registry',
    category: 'platform',
    term: 'Data registry / lineage',
    termZh: '数据台账 / 数据溯源',
    def: 'Every accepted value with who supplied it, when, from which task and with which evidence. Corrections add a new version instead of overwriting.',
    defZh: '记录每条已通过数据的提供方、时间、来源任务和佐证材料。修正时追加新版本，不覆盖原值。',
    aliases: ['lineage', 'registry', '台账', '溯源'],
  },
  {
    key: 'roleScope',
    category: 'platform',
    term: 'Role / permission / scope',
    termZh: '角色 / 权限 / 授权范围',
    def: 'A role is a bundle of permissions; the scope limits where it applies — the whole organisation, one product, one process step or one passport.',
    defZh: '角色是一组权限；授权范围限定其生效位置：整个组织、单个产品、某道工序或某份护照。',
    aliases: ['RBAC', 'role', 'permission', '角色', '权限'],
  },
  {
    key: 'sandbox',
    category: 'platform',
    term: 'Demo workspace',
    termZh: '体验空间',
    def: 'A workspace preloaded with sample data for trying the platform. Nothing you do here touches real records, and sample data can be cleared at any time.',
    defZh: '预置示例数据的工作空间，可放心试用，不影响正式数据；示例数据可随时清除。',
    aliases: ['sandbox', 'sample data', 'demo', '示例数据', '演示'],
  },
]

export const GLOSSARY_BY_KEY: Record<string, GlossaryEntry> = Object.fromEntries(GLOSSARY.map((g) => [g.key, g]))

/** Case-insensitive match on term, abbreviation, definition and aliases in both languages. */
export function searchGlossary(query: string): GlossaryEntry[] {
  const q = query.trim().toLowerCase()
  if (!q) return GLOSSARY
  return GLOSSARY.filter((g) =>
    [g.term, g.termZh, g.abbr ?? '', g.def, g.defZh, ...(g.aliases ?? [])].some((s) => s.toLowerCase().includes(q)),
  )
}
