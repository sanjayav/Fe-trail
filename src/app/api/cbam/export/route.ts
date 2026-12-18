/**
 * CBAM operator communication — CSV summary of the EU Commission template
 * (installation, CN code, goods, route, quantity, SEE direct / indirect /
 * precursor, actual-or-default, reporting period, verifier).
 * Mapping to the official Excel template v2.1 sheets is the next step.
 */
import { requireTenant } from '@/server/auth/session'
import { can } from '@/server/auth/rbac'
import { appendAudit } from '@/server/services/audit'
import { cbamCsv, cbamOverview } from '@/server/services/cbam'

export const dynamic = 'force-dynamic'

export async function GET() {
  const ctx = await requireTenant()
  if (!can(ctx, 'compliance.view')) return new Response('Forbidden', { status: 403 })

  const { rows } = await cbamOverview(ctx.tenantId)
  const exportRows = rows.filter((r) => r.fromPassports)
  const csv = '﻿' + cbamCsv(exportRows.length ? exportRows : rows)

  await appendAudit({
    tenantId: ctx.tenantId,
    actorUserId: ctx.userId,
    action: 'cbam.export',
    entityType: 'cbam',
    data: { rows: exportRows.length },
  })

  const date = new Date().toISOString().slice(0, 10)
  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="cbam-operator-communication-${ctx.tenant.slug}-${date}.csv"`,
      'Cache-Control': 'no-store',
    },
  })
}
