import type { ReactNode } from 'react'
import { AppShell } from './app-shell'

export interface ConsoleShellProps {
  user: { name: string; email: string }
  tenant: { name: string; trialDaysLeft: number | null }
  /** nav item keys (from consoleNavAllowed) */
  allowed: string[]
  children: ReactNode
}

/** Producer console chrome. Rendered by src/app/console/layout.tsx. */
export function ConsoleShell({ user, tenant, allowed, children }: ConsoleShellProps) {
  return (
    <AppShell
      variant="console"
      allowed={allowed}
      user={user}
      context={{ name: tenant.name, trialDaysLeft: tenant.trialDaysLeft, upgradeHref: '/console/upgrade' }}
    >
      {children}
    </AppShell>
  )
}
