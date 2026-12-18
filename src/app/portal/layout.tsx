import { and, eq } from 'drizzle-orm'
import { getLocale } from 'next-intl/server'
import type { ReactNode } from 'react'
import { SandboxBanner } from '@/components/sandbox'
import { portalNavAllowed, sandboxFields } from '@/components/shell/nav-access'
import { PortalShell } from '@/components/shell/portal-shell'
import { pick } from '@/lib/i18n-text'
import { requirePortal } from '@/server/auth/session'
import { db } from '@/server/db/client'
import { parties } from '@/server/db/schema'

export default async function PortalLayout({ children }: { children: ReactNode }) {
  const ctx = await requirePortal()
  const locale = await getLocale()
  const producerName = pick(locale, ctx.tenant.name, ctx.tenant.nameZh)

  let partyName = producerName
  if (ctx.membership.partyId) {
    const [party] = await db
      .select({ name: parties.name, nameZh: parties.nameZh })
      .from(parties)
      .where(and(eq(parties.id, ctx.membership.partyId), eq(parties.tenantId, ctx.tenantId)))
      .limit(1)
    if (party) partyName = pick(locale, party.name, party.nameZh)
  }

  return (
    <PortalShell
      user={{ name: ctx.name, email: ctx.email }}
      party={{ name: partyName, producerName }}
      allowed={portalNavAllowed(ctx)}
      banner={<SandboxBanner tenant={sandboxFields(ctx.tenant)} />}
    >
      {children}
    </PortalShell>
  )
}
