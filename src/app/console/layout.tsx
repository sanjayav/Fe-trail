import { getLocale } from 'next-intl/server'
import type { ReactNode } from 'react'
import { SandboxBanner } from '@/components/sandbox'
import { ConsoleShell } from '@/components/shell/console-shell'
import { consoleNavAllowed, sandboxDaysLeft, sandboxFields, trialDaysLeft } from '@/components/shell/nav-access'
import { pick } from '@/lib/i18n-text'
import { requireTenant } from '@/server/auth/session'

export default async function ConsoleLayout({ children }: { children: ReactNode }) {
  const ctx = await requireTenant()
  const locale = await getLocale()
  const sandbox = sandboxFields(ctx.tenant)
  return (
    <ConsoleShell
      user={{ name: ctx.name, email: ctx.email }}
      tenant={{
        name: pick(locale, ctx.tenant.name, ctx.tenant.nameZh),
        trialDaysLeft: trialDaysLeft(ctx.tenant),
        kind: sandbox.kind,
        expiresInDays: sandboxDaysLeft(ctx.tenant),
        plan: ctx.tenant.plan,
      }}
      allowed={consoleNavAllowed(ctx)}
      banner={<SandboxBanner tenant={sandbox} />}
    >
      {children}
    </ConsoleShell>
  )
}
