'use client'

import { Building2, ChevronRight, Hourglass, Menu, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { BrandTile } from '@/components/brand/brand-tile'
import { useFocusTrap } from '@/components/ui/use-focus-trap'
import { cn } from '@/lib/cn'
import { LocaleSwitch } from './locale-switch'
import { NAV, SURFACE_ROOT, isActive, type NavGroup, type NavItem, type ShellVariant } from './nav-config'
import { ThemeToggle } from './theme-toggle'
import { UserMenu } from './user-menu'

export interface ShellContext {
  /** tenant / organisation / platform label shown under the brand tile */
  name: string
  /** secondary line (e.g. "Supplier portal", "SmartESG partner view") */
  sublabel?: string
  /** whole days left on a trial; null/undefined = no trial badge */
  trialDaysLeft?: number | null
  /** where the trial badge links (console only) */
  upgradeHref?: string
}

export interface AppShellProps {
  variant: ShellVariant
  /** nav item keys the user may see (computed server-side); undefined = all */
  allowed?: string[]
  user: { name: string; email: string }
  context: ShellContext
  children: ReactNode
}

const spring = { type: 'spring', stiffness: 400, damping: 40 } as const

export function AppShell({ variant, allowed, user, context, children }: AppShellProps) {
  const t = useTranslations('shell')
  const pathname = usePathname() ?? ''
  const [drawer, setDrawer] = useState(false)
  const drawerRef = useRef<HTMLDivElement>(null)
  useFocusTrap(drawerRef, drawer, () => setDrawer(false))

  const root = SURFACE_ROOT[variant]
  const groups: NavGroup[] = NAV[variant]
    .map((g) => ({ ...g, items: allowed ? g.items.filter((i) => allowed.includes(i.key)) : g.items }))
    .filter((g) => g.items.length > 0)

  // Breadcrumb: group › item › detail
  let activeGroup: NavGroup | undefined
  let activeItem: NavItem | undefined
  for (const g of groups) {
    const hit = g.items.find((i) => isActive(i, pathname, root))
    if (hit) {
      activeGroup = g
      activeItem = hit
      break
    }
  }
  const crumbs: { label: string; href?: string }[] = []
  if (activeGroup && groups.length > 1) crumbs.push({ label: t(`nav.groups.${activeGroup.key}`) })
  else crumbs.push({ label: t(`surface.${variant}`) })
  if (activeItem) {
    crumbs.push({ label: t(`nav.${activeItem.key}`), href: activeItem.href })
    if (activeItem.href !== root) {
      const rest = pathname.slice(activeItem.href.length).split('/').filter(Boolean)
      const last = rest[rest.length - 1]
      if (last === 'process') crumbs.push({ label: t('crumbs.process') })
      else if (last === 'new') crumbs.push({ label: t('crumbs.new') })
      else if (rest.length > 0) crumbs.push({ label: t('crumbs.detail') })
    }
  }

  const sidebar = (
    <SidebarContent
      variant={variant}
      groups={groups}
      pathname={pathname}
      root={root}
      context={context}
      onNavigate={() => setDrawer(false)}
    />
  )

  return (
    <div className="min-h-dvh bg-canvas">
      <a
        href="#main"
        className="sr-only z-[60] rounded-control bg-surface px-3 py-2 text-sm shadow-md focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {t('skip')}
      </a>

      {/* Desktop sidebar */}
      <aside
        className="fixed inset-y-0 left-0 z-30 hidden w-[248px] border-r border-border bg-sunken lg:block"
        style={{ '--tile-bg': 'var(--sunken)' } as CSSProperties}
      >
        {sidebar}
      </aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {drawer ? (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div
              className="absolute inset-0 bg-overlay backdrop-blur-[2px]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={() => setDrawer(false)}
              aria-hidden
            />
            <motion.div
              ref={drawerRef}
              role="dialog"
              aria-modal="true"
              aria-label={t('menu.title')}
              tabIndex={-1}
              className="absolute inset-y-0 left-0 w-[280px] max-w-[85vw] border-r border-border bg-sunken shadow-lg outline-none"
              style={{ '--tile-bg': 'var(--sunken)' } as CSSProperties}
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={spring}
            >
              <button
                type="button"
                onClick={() => setDrawer(false)}
                aria-label={t('menu.close')}
                className="absolute top-4 right-3 z-10 grid size-8 place-items-center rounded-control text-subtle hover:bg-surface-2 hover:text-fg"
              >
                <X className="size-4" aria-hidden />
              </button>
              {sidebar}
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>

      <div className="lg:pl-[248px]">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-border bg-canvas/85 px-4 backdrop-blur-md sm:px-6">
          <button
            type="button"
            onClick={() => setDrawer(true)}
            aria-label={t('menu.open')}
            aria-expanded={drawer}
            className="-ml-1 grid size-8 place-items-center rounded-control text-muted hover:bg-surface-2 hover:text-fg lg:hidden"
          >
            <Menu className="size-[18px]" aria-hidden />
          </button>
          <nav aria-label={t('breadcrumb')} className="min-w-0 flex-1">
            <ol className="flex min-w-0 items-center gap-1.5 text-[13px]">
              {crumbs.map((c, i) => {
                const last = i === crumbs.length - 1
                return (
                  <li
                    key={`${c.label}-${i}`}
                    className={cn(
                      'flex min-w-0 items-center gap-1.5',
                      i === 0 && crumbs.length > 2 && 'hidden sm:flex',
                    )}
                  >
                    {i > 0 ? <ChevronRight className="size-3.5 shrink-0 text-subtle/70" aria-hidden /> : null}
                    {c.href && !last ? (
                      <Link href={c.href} className="truncate text-muted transition-colors hover:text-fg">
                        {c.label}
                      </Link>
                    ) : (
                      <span
                        className={cn('truncate', last ? 'font-medium text-fg' : 'text-subtle')}
                        aria-current={last ? 'page' : undefined}
                      >
                        {c.label}
                      </span>
                    )}
                  </li>
                )
              })}
            </ol>
          </nav>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <LocaleSwitch />
            <ThemeToggle />
            <span className="mx-0.5 hidden h-5 w-px bg-border sm:block" aria-hidden />
            <UserMenu name={user.name} email={user.email} />
          </div>
        </header>

        <main
          id="main"
          tabIndex={-1}
          className="mx-auto w-full max-w-[1280px] px-4 py-8 outline-none sm:px-6 lg:px-10 lg:py-10"
        >
          {children}
        </main>
      </div>
    </div>
  )
}

function SidebarContent({
  variant,
  groups,
  pathname,
  root,
  context,
  onNavigate,
}: {
  variant: ShellVariant
  groups: NavGroup[]
  pathname: string
  root: string
  context: ShellContext
  onNavigate: () => void
}) {
  const t = useTranslations('shell')
  const days = context.trialDaysLeft
  return (
    <div className="flex h-full flex-col">
      <div className="px-5 pt-5 pb-4">
        <BrandTile variant="compact" href={root} />
      </div>

      <div className="px-3 pb-3">
        <div className="rounded-control border border-border bg-surface px-2.5 py-2 shadow-xs">
          <div className="flex items-center gap-2.5">
            <span className="grid size-7 shrink-0 place-items-center rounded-[6px] bg-surface-2 text-muted ring-1 ring-border">
              <Building2 className="size-3.5" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="truncate text-[13px] leading-5 font-medium text-fg">{context.name}</p>
              {context.sublabel ? <p className="truncate text-label text-subtle">{context.sublabel}</p> : null}
            </div>
          </div>
          {typeof days === 'number' ? (
            context.upgradeHref ? (
              <Link
                href={context.upgradeHref}
                onClick={onNavigate}
                className="mt-2 flex items-center justify-between gap-2 rounded-[6px] bg-accent-soft px-2 py-1 text-label font-medium text-accent transition-colors hover:bg-accent/15"
              >
                <span className="flex items-center gap-1.5">
                  <Hourglass className="size-3" aria-hidden />
                  {days > 0 ? t('trial.badge', { days }) : t('trial.ended')}
                </span>
                <span aria-hidden>→</span>
              </Link>
            ) : (
              <p className="mt-2 flex items-center gap-1.5 rounded-[6px] bg-surface-2 px-2 py-1 text-label text-muted">
                <Hourglass className="size-3" aria-hidden />
                {days > 0 ? t('trial.badge', { days }) : t('trial.ended')}
              </p>
            )
          ) : null}
        </div>
      </div>

      <nav aria-label={t(`surface.${variant}`)} className="flex-1 overflow-y-auto px-3 pb-6">
        {groups.map((g) => (
          <div key={g.key} className="mt-4 first:mt-1">
            {groups.length > 1 || variant !== 'console' ? (
              <p className="mb-1 px-2.5 eyebrow !text-[11px]">{t(`nav.groups.${g.key}`)}</p>
            ) : null}
            <ul className="flex flex-col gap-px">
              {g.items.map((item) => {
                const active = isActive(item, pathname, root)
                const Icon = item.icon
                return (
                  <li key={item.key}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'group flex h-8 items-center gap-2.5 rounded-control px-2.5 text-[13px] transition-[background-color,color,box-shadow] duration-150',
                        active
                          ? 'bg-surface font-medium text-fg shadow-xs ring-1 ring-border'
                          : 'text-muted hover:bg-surface/70 hover:text-fg',
                      )}
                    >
                      <Icon
                        className={cn('size-4 shrink-0', active ? 'text-accent' : 'text-subtle group-hover:text-muted')}
                        strokeWidth={active ? 2 : 1.75}
                        aria-hidden
                      />
                      <span className="truncate">{t(`nav.${item.key}`)}</span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-border px-5 py-3 text-label text-subtle">{t('footer')}</div>
    </div>
  )
}
