'use client'

import type { Route } from 'next'
import { ClipboardList, FileSignature, History, KeyRound, Layers } from 'lucide-react'

import { AppShell, type ShellNavSection } from '@/components/shell/AppShell'

const SECTIONS: ShellNavSection[] = [
  {
    items: [
      { href: '/verifier' as Route, label: 'Overview', icon: KeyRound, exact: true },
      { href: '/verifier/issue' as Route, label: 'Issue credential', icon: FileSignature },
      { href: '/verifier/credentials' as Route, label: 'My credentials', icon: Layers },
    ],
  },
  {
    label: 'Assurance',
    items: [
      { href: '/verifier/audit' as Route, label: 'Audit trail', icon: History },
      { href: '/verifier/audits' as Route, label: 'Audits & samples', icon: ClipboardList },
    ],
  },
]

export function VerifierShell({
  verifier,
  children,
}: {
  verifier: { name: string; did: string; org: string }
  children: React.ReactNode
}) {
  return (
    <AppShell
      surface="Verifier"
      homeHref={'/verifier' as Route}
      sections={SECTIONS}
      user={{ name: verifier.name, detail: verifier.org }}
      topbarActions={
        <span className="ident hidden max-w-[360px] truncate text-[12px] md:inline" title={verifier.did}>
          {verifier.did}
        </span>
      }
    >
      {children}
    </AppShell>
  )
}
