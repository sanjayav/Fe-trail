import type { ReactNode } from 'react'
import { AppShell } from './app-shell'

export interface ConsoleShellProps {
  user: { name: string; email: string }
  tenant: {
    name: string
    trialDaysLeft: number | null
    kind?: 'sandbox' | 'pilot' | 'customer' | null
    /** sandbox only */
    expiresInDays?: number | null
    plan?: 'trial' | 'full' | null
  }
  /** nav item keys (from consoleNavAllowed) */
  allowed: string[]
  /** server-rendered strip above the page (SandboxBanner) */
  banner?: ReactNode
  children: ReactNode
}

/** Producer console chrome. Rendered by src/app/console/layout.tsx. */
export function ConsoleShell({ user, tenant, allowed, banner, children }: ConsoleShellProps) {
  const upgradeHref =
    tenant.kind === 'sandbox' && allowed.includes('workspace') ? '/console/workspace' : '/console/upgrade'
  return (
    <AppShell
      variant="console"
      allowed={allowed}
      user={user}
      banner={banner}
      context={{
        name: tenant.name,
        trialDaysLeft: tenant.trialDaysLeft,
        upgradeHref,
        kind: tenant.kind ?? null,
        expiresInDays: tenant.expiresInDays ?? null,
        plan: tenant.plan ?? null,
      }}
    >
      {children}
    </AppShell>
  )
}
