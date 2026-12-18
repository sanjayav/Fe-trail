import type { ReactNode } from 'react'
import { AppShell } from './app-shell'

export interface PortalShellProps {
  user: { name: string; email: string }
  /** the company the user represents, and the producer that invited them */
  party: { name: string; producerName: string }
  allowed: string[]
  children: ReactNode
}

/** Supplier / lab / verifier / customer portal chrome. Rendered by src/app/portal/layout.tsx. */
export function PortalShell({ user, party, allowed, children }: PortalShellProps) {
  return (
    <AppShell
      variant="portal"
      allowed={allowed}
      user={user}
      context={{ name: party.name, sublabel: party.producerName }}
    >
      {children}
    </AppShell>
  )
}
