/** Shapes a completeness report for the client (wizard step 4 and the workspace tab). */
import { ATTRIBUTE_BY_KEY, DATA_SETS, type AttrGroup } from '@/domain/datasets'
import type { AttributeSource, PassportAttribute } from '@/domain/passport-body'
import type { DataSetVersion, Verification } from '@/server/db/schema'
import type { CompletenessReport } from '@/server/services/passport-issue'

export interface PreviewItem {
  key: string
  group: AttrGroup
  necessity: 'mandatory' | 'conditional' | 'optional'
  present: boolean
  derived: boolean
  verification: Verification | null
  source: AttributeSource | null
}

export interface PreviewResult {
  percent: number
  filled: number
  total: number
  mandatoryTotal: number
  mandatoryFilled: number
  missingMandatory: string[]
  unverified: number
  items: PreviewItem[]
}

export function toPreviewResult(
  dataSet: DataSetVersion,
  attributes: Record<string, PassportAttribute>,
  completeness: CompletenessReport,
): PreviewResult {
  const items: PreviewItem[] = DATA_SETS[dataSet].attributes.map((def) => {
    const a = attributes[def.key]
    return {
      key: def.key,
      group: def.group,
      necessity: def.necessity,
      present: !!a,
      derived: a?.source === 'master_data',
      verification: a?.verification ?? null,
      source: a?.source ?? null,
    }
  })
  return {
    percent: completeness.percent,
    filled: completeness.filled,
    total: completeness.total,
    mandatoryTotal: completeness.mandatoryTotal,
    mandatoryFilled: completeness.mandatoryFilled,
    missingMandatory: completeness.missingMandatory.filter((k) => !!ATTRIBUTE_BY_KEY[k]),
    unverified: completeness.unverified.length,
    items,
  }
}
