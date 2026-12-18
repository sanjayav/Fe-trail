import type { DataSetVersion } from '@/server/db/schema'

/** next-intl keys can't contain dots: '1.5' → 'v1_5' (use with `common.dataSets.<key>.name`). */
export function dataSetKey(v: DataSetVersion | string): string {
  return `v${v.replace('.', '_')}`
}
