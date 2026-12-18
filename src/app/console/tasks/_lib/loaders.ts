import { and, asc, desc, eq } from 'drizzle-orm'
import { db } from '@/server/db/client'
import { processMaps, processSteps, products } from '@/server/db/schema'
import { assigneeOptions } from '@/server/services/tasks'
import { listTraceUnits } from '@/server/services/production'
import type { RequestSheetData } from '../_components/new-request-sheet'

/** Everything the "New data request" sheet needs, tenant-scoped. */
export async function loadRequestSheetData(
  tenantId: string,
  onlyProductIds?: 'all' | string[],
): Promise<RequestSheetData> {
  const [prodRows, opts, units] = await Promise.all([
    db
      .select({ id: products.id, name: products.name, nameZh: products.nameZh, dataSet: products.defaultDataSet })
      .from(products)
      .where(eq(products.tenantId, tenantId))
      .orderBy(asc(products.name)),
    assigneeOptions(tenantId),
    listTraceUnits(tenantId),
  ])
  const visible =
    !onlyProductIds || onlyProductIds === 'all' ? prodRows : prodRows.filter((p) => onlyProductIds.includes(p.id))
  const out: RequestSheetData['products'] = []
  for (const p of visible) {
    const [map] = await db
      .select({ id: processMaps.id })
      .from(processMaps)
      .where(and(eq(processMaps.tenantId, tenantId), eq(processMaps.productId, p.id)))
      .orderBy(desc(processMaps.version))
      .limit(1)
    const steps = map
      ? await db
          .select({
            id: processSteps.id,
            name: processSteps.name,
            nameZh: processSteps.nameZh,
            attributeKeys: processSteps.attributeKeys,
            ownerType: processSteps.ownerType,
            ownerUserId: processSteps.ownerUserId,
            ownerPartyId: processSteps.ownerPartyId,
          })
          .from(processSteps)
          .where(and(eq(processSteps.tenantId, tenantId), eq(processSteps.mapId, map.id)))
          .orderBy(asc(processSteps.position))
      : []
    out.push({
      ...p,
      steps,
      units: units.filter((u) => u.productId === p.id).map((u) => ({ id: u.id, code: u.code, kind: u.kind })),
    })
  }
  return {
    products: out,
    users: opts.users,
    parties: opts.parties.map((x) => ({ id: x.id, name: x.name, nameZh: x.nameZh, ownerKind: x.ownerKind })),
  }
}
