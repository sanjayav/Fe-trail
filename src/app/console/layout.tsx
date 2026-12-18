import { getLocale } from 'next-intl/server'
import type { ReactNode } from 'react'
import { ConsoleShell } from '@/components/shell/console-shell'
import { consoleNavAllowed, trialDaysLeft } from '@/components/shell/nav-access'
import { pick } from '@/lib/i18n-text'
import { requireTenant } from '@/server/auth/session'

export default async function ConsoleLayout({ children }: { children: ReactNode }) {
  const ctx = await requireTenant()
  const locale = await getLocale()
  return (
    <ConsoleShell
      user={{ name: ctx.name, email: ctx.email }}
      tenant={{ name: pick(locale, ctx.tenant.name, ctx.tenant.nameZh), trialDaysLeft: trialDaysLeft(ctx.tenant) }}
      allowed={consoleNavAllowed(ctx)}
    >
      {children}
    </ConsoleShell>
  )
}
