'use client'

import type { Route } from 'next'
import { motion } from 'motion/react'
import {
  Activity,
  Bell,
  ClipboardList,
  Database,
  FileSearch,
  FileSpreadsheet,
  FileText,
  Gauge,
  Globe,
  Inbox,
  Layers,
  LayoutDashboard,
  Link2,
  Plug,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Users,
} from 'lucide-react'

import type { SessionUser } from '@/lib/auth'
import { AppShell, type ShellNavSection } from '@/components/shell/AppShell'
import { useCommandPalette } from './CommandPalette'

type NavSection = 'workspace' | 'manage' | 'data' | 'admin'

interface NavItem {
  href: Route
  label: string
  icon: React.ComponentType<{ className?: string }>
  roles?: SessionUser['role'][]
  section: NavSection
}

const NAV: NavItem[] = [
  // Workspace · what an operator looks at every day
  {
    href: '/console/overview',
    label: 'Overview',
    icon: LayoutDashboard,
    section: 'workspace',
    roles: ['tenant_admin', 'tenant_auditor'],
  },
  { href: '/console/dpps', label: 'Passports', icon: Layers, section: 'workspace' },
  { href: '/console/eu-registry', label: 'EU Registry', icon: Globe, section: 'workspace' },
  {
    href: '/console/create-passport' as Route,
    label: 'Create Passport',
    icon: ClipboardList,
    section: 'workspace',
    roles: ['tenant_admin', 'dpp_operator'],
  },
  {
    href: '/console/my-assignments' as Route,
    label: 'My Assignments',
    icon: Inbox,
    section: 'workspace',
  },
  {
    href: '/console/batch-import',
    label: 'Batch Import',
    icon: FileSpreadsheet,
    section: 'workspace',
    roles: ['tenant_admin', 'dpp_operator'],
  },

  // Manage · tenant admin & supply-chain
  { href: '/console/team', label: 'Team', icon: Users, section: 'manage' },
  { href: '/console/supply-chain', label: 'Supply Chain', icon: Link2, section: 'manage' },
  {
    href: '/console/ownership-transfers',
    label: 'Ownership Transfers',
    icon: RefreshCw,
    section: 'manage',
  },
  {
    href: '/console/compliance-report',
    label: 'Compliance Report',
    icon: FileText,
    section: 'manage',
  },

  // Data · pipeline & sources
  { href: '/console/pipeline', label: 'Data Collection', icon: Activity, section: 'data' },
  {
    href: '/console/sources',
    label: 'Data Sources',
    icon: Database,
    section: 'data',
    roles: ['dpp_operator', 'tenant_admin'],
  },
  {
    href: '/console/plant-monitor',
    label: 'Plant Monitor',
    icon: Gauge,
    section: 'data',
  },
  {
    href: '/console/monitoring',
    label: 'Attribute Monitor',
    icon: Activity,
    section: 'data',
  },
  {
    href: '/console/verifiers',
    label: 'Assurance',
    icon: ShieldCheck,
    section: 'data',
    roles: ['tenant_admin', 'it_administrator'],
  },

  // Admin · guarded
  {
    href: '/console/audit',
    label: 'Audit Trail',
    icon: FileSearch,
    section: 'admin',
    roles: ['tenant_auditor', 'tenant_admin'],
  },
  {
    href: '/console/integrations',
    label: 'Integrations',
    icon: Plug,
    section: 'admin',
    roles: ['tenant_admin', 'it_administrator'],
  },
  {
    href: '/console/settings',
    label: 'Settings',
    icon: Settings,
    section: 'admin',
    roles: ['tenant_admin', 'it_administrator'],
  },
]

const SECTION_LABEL: Record<NavSection, string> = {
  workspace: 'Workspace',
  manage: 'Manage',
  data: 'Data',
  admin: 'Admin',
}

const ROLE_LABEL: Record<SessionUser['role'], string> = {
  platform_admin: 'Platform admin',
  platform_support: 'Platform support',
  tenant_admin: 'Tenant admin',
  dpp_operator: 'DPP operator',
  dpp_reviewer: 'DPP reviewer',
  tenant_auditor: 'Auditor',
  it_administrator: 'IT administrator',
  customer_user: 'Customer',
  customer_admin: 'Customer admin',
  verifier: 'Verifier',
  authority: 'Authority',
}

export function roleLabel(role: SessionUser['role']): string {
  return ROLE_LABEL[role] ?? role.replace(/_/g, ' ')
}

export function ConsoleShell({ user, children }: { user: SessionUser; children: React.ReactNode }) {
  const palette = useCommandPalette()
  const visible = NAV.filter((item) => !item.roles || item.roles.includes(user.role))
  const sections: ShellNavSection[] = (['workspace', 'manage', 'data', 'admin'] as const)
    .map((s) => ({
      label: SECTION_LABEL[s],
      items: visible
        .filter((n) => n.section === s)
        .map(({ href, label, icon }) => ({ href, label, icon })),
    }))
    .filter((s) => s.items.length > 0)

  return (
    <AppShell
      surface={user.tenantId === 0 ? 'Platform' : 'Hindustan Zinc'}
      homeHref="/console/dpps"
      sections={sections}
      user={{ name: user.displayName, detail: roleLabel(user.role) }}
      topbarActions={
        <>
          <motion.button
            type="button"
            onClick={palette.open}
            whileTap={{ scale: 0.98 }}
            className="cs-search"
          >
            <Search className="h-3.5 w-3.5" />
            <span className="cs-search-text">Search passports, casts, BPNs…</span>
            <kbd>⌘K</kbd>
          </motion.button>
          <button type="button" className="cs-bell" aria-label="Notifications">
            <Bell className="h-4 w-4" />
            <span className="cs-bell-dot" aria-hidden />
          </button>
          <style>{CS_CSS}</style>
        </>
      }
    >
      {children}
    </AppShell>
  )
}

const CS_CSS = `
.cs-search {
  display: inline-flex; align-items: center; gap: 8px;
  height: 32px; min-width: 260px; padding: 0 8px 0 10px;
  border-radius: 8px;
  border: 1px solid var(--surface-border);
  background: var(--surface-raised);
  font-size: 13px; color: var(--fg-subtle);
  transition: border-color var(--motion-fast) var(--ease-standard);
}
.cs-search:hover { border-color: var(--surface-border-strong); color: var(--fg-muted); }
.cs-search kbd {
  margin-left: auto;
  height: 20px; padding: 0 5px;
  display: inline-flex; align-items: center;
  border-radius: 5px;
  border: 1px solid var(--surface-border);
  background: var(--surface-recessed);
  font-family: var(--font-body); font-size: 11px; font-weight: 500;
  color: var(--fg-subtle);
}
.cs-bell {
  position: relative;
  display: grid; place-items: center;
  width: 32px; height: 32px;
  border-radius: 8px;
  color: var(--fg-subtle);
}
.cs-bell:hover { background: var(--surface-hover); color: var(--fg-default); }
.cs-bell-dot {
  position: absolute; top: 7px; right: 8px;
  width: 7px; height: 7px; border-radius: 9999px;
  background: var(--color-trail-amber);
  box-shadow: 0 0 0 2px var(--surface-page);
}
@media (max-width: 1023px) {
  .cs-search { min-width: 0; }
  .cs-search-text, .cs-search kbd { display: none; }
}
`
