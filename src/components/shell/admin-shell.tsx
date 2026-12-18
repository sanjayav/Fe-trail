import type { ReactNode } from 'react'
import { AppShell } from './app-shell'

export interface AdminShellProps {
  user: { name: string; email: string }
  /** "Aeiforo" (owner) or "SmartESG partner view" (partner) */
  label: string
  sublabel?: string
  children: ReactNode
}

/** Platform admin chrome (Aeiforo / SmartESG staff). Rendered by src/app/admin/layout.tsx. */
export function AdminShell({ user, label, sublabel, children }: AdminShellProps) {
  return (
    <AppShell variant="admin" user={user} context={{ name: label, sublabel }}>
      {children}
    </AppShell>
  )
}
