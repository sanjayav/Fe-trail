import {
  Activity,
  Building2,
  Database,
  Factory,
  FileCheck2,
  History,
  House,
  FlaskConical,
  Inbox,
  KeyRound,
  Landmark,
  Layers,
  LayoutDashboard,
  ListChecks,
  Network,
  Package,
  Palette,
  ShieldCheck,
  Sparkles,
  Truck,
  Users,
  Workflow,
  type LucideIcon,
} from 'lucide-react'

/**
 * Navigation per surface. Labels: `shell.nav.<key>`, groups: `shell.nav.groups.<key>`.
 * Keys must match src/components/shell/nav-access.ts (server-side permission map).
 */
export type ShellVariant = 'console' | 'portal' | 'admin'

export interface NavItem {
  key: string
  href: string
  icon: LucideIcon
  /** custom active matcher; default: exact for the surface root, prefix otherwise */
  match?: (pathname: string) => boolean
  /** small chip after the label (label: `shell.nav.badges.<badge>`) */
  badge?: 'beta'
}
export interface NavGroup {
  key: string
  items: NavItem[]
}

const PROCESS_RE = /^\/console\/products\/[^/]+\/process(\/|$)/

export const NAV: Record<ShellVariant, NavGroup[]> = {
  console: [
    {
      key: 'overview',
      items: [
        { key: 'home', href: '/console', icon: House },
        { key: 'passports', href: '/console/passports', icon: FileCheck2 },
        { key: 'production', href: '/console/production', icon: Factory },
        { key: 'tasks', href: '/console/tasks', icon: ListChecks },
      ],
    },
    {
      key: 'catalogue',
      items: [
        {
          key: 'products',
          href: '/console/products',
          icon: Package,
          match: (p) => (p === '/console/products' || p.startsWith('/console/products/')) && !PROCESS_RE.test(p),
        },
        { key: 'suppliers', href: '/console/suppliers', icon: Truck },
        { key: 'masterData', href: '/console/master-data', icon: Database },
        { key: 'processMaps', href: '/console/products', icon: Workflow, match: (p) => PROCESS_RE.test(p) },
      ],
    },
    {
      key: 'data',
      items: [
        { key: 'registry', href: '/console/registry', icon: Layers },
        {
          key: 'cbam',
          href: '/console/cbam',
          icon: Landmark,
          match: (p) =>
            (p === '/console/cbam' || p.startsWith('/console/cbam/')) && !p.startsWith('/console/cbam/copilot'),
        },
        { key: 'copilot', href: '/console/cbam/copilot', icon: Sparkles, badge: 'beta' },
      ],
    },
    {
      key: 'organisation',
      items: [
        { key: 'organisation', href: '/console/organisation', icon: Building2 },
        { key: 'team', href: '/console/team', icon: Users },
        { key: 'access', href: '/console/access', icon: ShieldCheck },
        { key: 'brand', href: '/console/brand', icon: Palette },
        { key: 'audit', href: '/console/audit', icon: History },
        { key: 'workspace', href: '/console/workspace', icon: FlaskConical },
      ],
    },
  ],
  portal: [
    {
      key: 'workspace',
      items: [
        { key: 'home', href: '/portal', icon: House },
        { key: 'tasks', href: '/portal/tasks', icon: ListChecks },
        { key: 'company', href: '/portal/company', icon: Building2 },
        { key: 'subSuppliers', href: '/portal/sub-suppliers', icon: Network },
        { key: 'team', href: '/portal/team', icon: Users },
        { key: 'requestAccess', href: '/portal/access', icon: KeyRound },
      ],
    },
  ],
  admin: [
    {
      key: 'platform',
      items: [
        { key: 'overview', href: '/admin', icon: LayoutDashboard },
        { key: 'leads', href: '/admin/leads', icon: Inbox },
        { key: 'tenants', href: '/admin/tenants', icon: Building2 },
        { key: 'activity', href: '/admin/activity', icon: Activity },
      ],
    },
  ],
}

export const SURFACE_ROOT: Record<ShellVariant, string> = { console: '/console', portal: '/portal', admin: '/admin' }

export function isActive(item: NavItem, pathname: string, root: string): boolean {
  if (item.match) return item.match(pathname)
  if (item.href === root) return pathname === root
  return pathname === item.href || pathname.startsWith(`${item.href}/`)
}
