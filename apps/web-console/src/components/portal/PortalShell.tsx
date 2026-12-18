'use client'

import type { Route } from 'next'
import {
  BarChart3,
  Beaker,
  FileDown,
  Globe,
  LayoutDashboard,
  Leaf,
  Search,
  ShieldCheck,
  TrendingUp,
  Webhook,
} from 'lucide-react'

import type { SessionUser } from '@/lib/auth'
import { AppShell, type ShellNavSection } from '@/components/shell/AppShell'

const SECTIONS: ShellNavSection[] = [
  {
    items: [
      { href: '/portal' as Route, label: 'Overview', icon: LayoutDashboard, exact: true },
      { href: '/portal/search' as Route, label: 'Find a passport', icon: Search },
      { href: '/portal/scorecard' as Route, label: 'Supplier scorecard', icon: TrendingUp },
    ],
  },
  {
    label: 'Sustainability',
    items: [
      { href: '/portal/carbon' as Route, label: 'Carbon', icon: BarChart3 },
      { href: '/portal/recycled' as Route, label: 'Recycled content', icon: Leaf },
      { href: '/portal/chemistry' as Route, label: 'Chemistry & MTC', icon: Beaker },
    ],
  },
  {
    label: 'Compliance',
    items: [
      { href: '/portal/compliance' as Route, label: 'Compliance', icon: ShieldCheck },
      { href: '/portal/cbam' as Route, label: 'CBAM declaration', icon: Globe },
      { href: '/portal/exports' as Route, label: 'Audit exports', icon: FileDown },
      { href: '/portal/webhooks' as Route, label: 'Webhooks', icon: Webhook },
    ],
  },
]

export function PortalShell({ user, children }: { user: SessionUser; children: React.ReactNode }) {
  return (
    <AppShell
      surface="Customer portal"
      homeHref={'/portal' as Route}
      sections={SECTIONS}
      user={{
        name: user.displayName,
        detail: 'Verified buyer · Hindustan Zinc',
      }}
    >
      {children}
    </AppShell>
  )
}
