/**
 * Steel process-route templates. A product's process map starts from one of
 * these and is then customised (add / remove / reorder steps, assign owners).
 */
import type { Route } from '@/server/db/schema'

export interface StepTemplate {
  key: string
  name: string
  nameZh: string
  /** site function this step normally runs at (matches sites.function) */
  siteFunction: string
  /** who usually owns it */
  defaultOwner: 'internal' | 'supplier' | 'lab'
  cadence: 'per_heat' | 'monthly' | 'annual' | 'once'
}

const RAW: StepTemplate = {
  key: 'raw_materials',
  name: 'Raw materials intake',
  nameZh: '原料进厂',
  siteFunction: 'warehouse',
  defaultOwner: 'supplier',
  cadence: 'monthly',
}
const IRON_BF: StepTemplate = {
  key: 'ironmaking',
  name: 'Ironmaking (blast furnace)',
  nameZh: '炼铁（高炉）',
  siteFunction: 'blast_furnace',
  defaultOwner: 'internal',
  cadence: 'per_heat',
}
const IRON_DRI: StepTemplate = {
  key: 'ironmaking',
  name: 'Direct reduction (DRI)',
  nameZh: '直接还原（DRI）',
  siteFunction: 'dri_plant',
  defaultOwner: 'internal',
  cadence: 'per_heat',
}
const BOF: StepTemplate = {
  key: 'steelmaking',
  name: 'Steelmaking (BOF)',
  nameZh: '炼钢（转炉）',
  siteFunction: 'bof_shop',
  defaultOwner: 'internal',
  cadence: 'per_heat',
}
const EAF: StepTemplate = {
  key: 'steelmaking',
  name: 'Steelmaking (EAF)',
  nameZh: '炼钢（电炉）',
  siteFunction: 'eaf_shop',
  defaultOwner: 'internal',
  cadence: 'per_heat',
}
const LADLE: StepTemplate = {
  key: 'secondary_metallurgy',
  name: 'Secondary metallurgy (ladle)',
  nameZh: '精炼（钢包）',
  siteFunction: 'ladle_furnace',
  defaultOwner: 'internal',
  cadence: 'per_heat',
}
const CAST: StepTemplate = {
  key: 'casting',
  name: 'Continuous casting',
  nameZh: '连铸',
  siteFunction: 'caster',
  defaultOwner: 'internal',
  cadence: 'per_heat',
}
const HSM: StepTemplate = {
  key: 'hot_rolling',
  name: 'Hot rolling',
  nameZh: '热轧',
  siteFunction: 'hot_strip_mill',
  defaultOwner: 'internal',
  cadence: 'per_heat',
}
const TEST: StepTemplate = {
  key: 'testing',
  name: 'Testing & inspection (EN 10204 3.1)',
  nameZh: '检验与试验（EN 10204 3.1）',
  siteFunction: 'lab',
  defaultOwner: 'lab',
  cadence: 'per_heat',
}

export const OPTIONAL_STEPS: StepTemplate[] = [
  {
    key: 'pickling',
    name: 'Pickling',
    nameZh: '酸洗',
    siteFunction: 'cold_mill',
    defaultOwner: 'internal',
    cadence: 'per_heat',
  },
  {
    key: 'cold_rolling',
    name: 'Cold rolling & annealing',
    nameZh: '冷轧与退火',
    siteFunction: 'cold_mill',
    defaultOwner: 'internal',
    cadence: 'per_heat',
  },
  {
    key: 'coating',
    name: 'Hot-dip galvanising',
    nameZh: '热镀锌',
    siteFunction: 'coating_line',
    defaultOwner: 'internal',
    cadence: 'per_heat',
  },
  {
    key: 'slitting',
    name: 'Slitting / cut-to-length',
    nameZh: '纵切 / 横切',
    siteFunction: 'warehouse',
    defaultOwner: 'internal',
    cadence: 'per_heat',
  },
  {
    key: 'dispatch',
    name: 'Dispatch',
    nameZh: '发运',
    siteFunction: 'warehouse',
    defaultOwner: 'internal',
    cadence: 'per_heat',
  },
]

export const ROUTE_TEMPLATES: Record<Route, StepTemplate[]> = {
  bf_bof: [RAW, IRON_BF, BOF, LADLE, CAST, HSM, TEST],
  dri_eaf: [RAW, IRON_DRI, EAF, LADLE, CAST, HSM, TEST],
  scrap_eaf: [RAW, EAF, LADLE, CAST, HSM, TEST],
}

export const ROUTE_LABELS: Record<Route, { en: string; zh: string }> = {
  bf_bof: { en: 'BF-BOF', zh: '高炉-转炉' },
  dri_eaf: { en: 'DRI-EAF', zh: '直接还原铁-电炉' },
  scrap_eaf: { en: 'Scrap-EAF', zh: '全废钢电炉' },
}
