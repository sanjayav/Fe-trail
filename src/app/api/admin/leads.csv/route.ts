import { NextResponse, type NextRequest } from 'next/server'
import { getSession } from '@/server/auth/session'
import { leadsCsv } from '@/server/services/admin'
import { APP_TIME_ZONE } from '@/lib/datetime'

export const dynamic = 'force-dynamic'

/**
 * GET /api/admin/leads.csv — lead export for platform staff. Partner staff get
 * their own channel only (scope enforced inside `leadsCsv` → `listLeads`).
 */
export async function GET(req: NextRequest) {
  const user = await getSession()
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  if (user.platformRole !== 'owner' && user.platformRole !== 'partner') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 })
  }

  const sp = req.nextUrl.searchParams
  const get = (k: string) => sp.get(k)?.slice(0, 120) || undefined
  const date = (k: string) => (/^\d{4}-\d{2}-\d{2}$/.test(sp.get(k) ?? '') ? (sp.get(k) ?? undefined) : undefined)

  const csv = await leadsCsv(user, {
    q: get('q'),
    kind: get('kind'),
    status: get('status'),
    partner: get('partner'),
    country: get('country'),
    from: date('from'),
    to: date('to'),
  })
  const stamp = new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIME_ZONE }).format(new Date())
  const name = `fe-trail-leads-${user.platformRole === 'partner' ? 'smartesg-' : ''}${stamp}.csv`

  return new NextResponse(csv, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${name}"`,
      'cache-control': 'no-store',
    },
  })
}
