'use client'

import { ChevronRight, FlaskConical, Hourglass, Menu, Search, ShieldCheck, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { BrandTile } from '@/components/brand/brand-tile'
import { AeiforoLogo, SmartEsgLogo } from '@/components/brand/partner-logos'
import { CommandPalette, GuideLauncher, PerspectiveSwitcher } from '@/components/guide'
import { openPalette } from '@/components/guide/store'
import { useFocusTrap } from '@/components/ui/use-focus-trap'
import { cn } from '@/lib/cn'
import { LocaleSwitch } from './locale-switch'
import { NAV, SURFACE_ROOT, isActive, type NavGroup, type NavItem, type ShellVariant } from './nav-config'
import { ThemeToggle } from './theme-toggle'
import { UserMenu } from './user-menu'

export interface ShellContext {
  /** tenant / organisation / platform label shown in the workspace card */
  name: string
  /** secondary line (e.g. "Supplier portal", "SmartESG partner view") */
  sublabel?: string
  /** whole days left on a trial; null/undefined = no trial badge */
  trialDaysLeft?: number | null
  /** where the trial badge links (console only) */
  upgradeHref?: string
  /** tenant kind: sandbox workspaces show their own badge */
  kind?: 'sandbox' | 'pilot' | 'customer' | null
  /** sandbox only: whole days until the workspace expires */
  expiresInDays?: number | null
  /** full-platform tenants get a "Full platform" badge */
  plan?: 'trial' | 'full' | null
}

export interface AppShellProps {
  variant: ShellVariant
  /** nav item keys the user may see (computed server-side); undefined = all */
  allowed?: string[]
  user: { name: string; email: string }
  context: ShellContext
  /** server-rendered strip above the page (e.g. <SandboxBanner />) */
  banner?: ReactNode
  children: ReactNode
}

const spring = { type: 'spring', stiffness: 400, damping: 40 } as const
/* The rail is always Obsidian; --tile-bg keeps the brand-tile nodes punched out of it. */
const RAIL_STYLE = { '--tile-bg': 'var(--obsidian-0)' } as CSSProperties

export function AppShell({ variant, allowed, user, context, banner, children }: AppShellProps) {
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
    <div className="flex min-h-dvh bg-canvas">
      <a
        href="#main"
        className="sr-only z-[60] rounded-control bg-surface px-3 py-2 text-sm shadow-md focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {t('skip')}
      </a>

      {/* Desktop rail: the column stretches with the page; the content sticks at 100dvh. */}
      <aside data-theme="dark" className="relative hidden w-[260px] shrink-0 lg:block" style={RAIL_STYLE}>
        <RailBackdrop />
        <div className="sticky top-0 h-dvh">{sidebar}</div>
      </aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {drawer ? (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div
              className="absolute inset-0 bg-overlay backdrop-blur-[6px]"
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
              data-theme="dark"
              className="absolute inset-y-0 left-0 w-[284px] max-w-[85vw] overflow-hidden shadow-xl outline-none"
              style={RAIL_STYLE}
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={spring}
            >
              <RailBackdrop />
              <button
                type="button"
                onClick={() => setDrawer(false)}
                aria-label={t('menu.close')}
                className="absolute top-5 right-3 z-10 grid size-8 place-items-center rounded-control text-subtle hover:bg-white/[0.06] hover:text-fg"
              >
                <X className="size-4" aria-hidden />
              </button>
              <div className="relative h-full">{sidebar}</div>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-[var(--glass-border)] px-3 glass sm:gap-3 sm:px-6">
          <button
            type="button"
            onClick={() => setDrawer(true)}
            aria-label={t('menu.open')}
            aria-expanded={drawer}
            className="grid size-8 place-items-center rounded-control text-muted hover:bg-surface-2 hover:text-fg lg:hidden"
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
                    className={cn('flex min-w-0 items-center gap-1.5', i === 0 && 'hidden sm:flex')}
                  >
                    {i > 0 ? (
                      <ChevronRight
                        className={cn('size-3.5 shrink-0 text-subtle/60', i === 1 && 'hidden sm:block')}
                        aria-hidden
                      />
                    ) : null}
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
          <SearchTrigger label={t('search.placeholder')} aria={t('search.open')} />
          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            <PerspectiveSwitcher />
            <span data-tour="topbar-help" className="inline-flex">
              <GuideLauncher />
            </span>
            <LocaleSwitch className="hidden sm:inline-flex" />
            <ThemeToggle className="hidden sm:grid" />
            <span className="mx-0.5 hidden h-5 w-px bg-border sm:block" aria-hidden />
            <UserMenu name={user.name} email={user.email} />
          </div>
        </header>

        {banner}

        <main
          id="main"
          tabIndex={-1}
          className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-7 outline-none sm:px-6 lg:px-10 lg:py-10"
        >
          {/* CSS-only entrance: paints without JS, replays per route. */}
          <div key={pathname} className="motion-safe:animate-[fe-page_0.4s_var(--ease-fe)_both]">
            {children}
          </div>
        </main>
      </div>

      <CommandPalette />
    </div>
  )
}

/** Obsidian rail: base, a Temper Blue aurora at the top, a hairline edge and grain. */
function RailBackdrop() {
  return (
    <div aria-hidden className="grain pointer-events-none absolute inset-0 overflow-hidden bg-canvas">
      <div className="absolute -top-40 -left-24 h-[420px] w-[420px] rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklab,var(--temper-blue)_32%,transparent),transparent)] opacity-70" />
      <div className="absolute inset-x-0 bottom-0 h-64 bg-[radial-gradient(80%_100%_at_50%_100%,color-mix(in_oklab,var(--temper-blue)_10%,transparent),transparent)]" />
      <div className="absolute inset-y-0 right-0 w-px bg-[linear-gradient(to_bottom,rgb(255_255_255/0.1),rgb(255_255_255/0.04)_40%,rgb(255_255_255/0.08))]" />
    </div>
  )
}

function SearchTrigger({ label, aria }: { label: string; aria: string }) {
  const [mac, setMac] = useState(true)
  useEffect(() => {
    setMac(/Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent))
  }, [])
  return (
    <button
      type="button"
      onClick={() => openPalette()}
      aria-label={aria}
      aria-keyshortcuts={mac ? 'Meta+K' : 'Control+K'}
      data-tour="topbar-search"
      className={cn(
        'group flex h-8 shrink-0 items-center gap-2 rounded-[9px] text-subtle transition-[background-color,border-color,box-shadow,color] duration-150',
        'w-8 justify-center hover:bg-surface-2 hover:text-fg',
        'md:w-60 md:justify-start md:border md:border-border md:bg-surface/70 md:pr-1.5 md:pl-2.5 md:shadow-[var(--highlight),var(--elev-xs)] md:hover:border-strong md:hover:bg-surface',
      )}
    >
      <Search className="size-4 shrink-0" aria-hidden />
      <span className="hidden flex-1 truncate text-left text-[13px] md:block">{label}</span>
      <kbd className="hidden h-5 items-center gap-0.5 rounded-[5px] border border-border bg-surface-2 px-1.5 font-mono text-[10.5px] text-muted md:inline-flex">
        {mac ? '⌘' : 'Ctrl'}
        <span>K</span>
      </kbd>
    </button>
  )
}

function WorkspaceCard({ context, onNavigate }: { context: ShellContext; onNavigate: () => void }) {
  const t = useTranslations('shell')
  const days = context.trialDaysLeft
  const isSandbox = context.kind === 'sandbox'
  const initial = Array.from(context.name.trim())[0] ?? '·'

  let badge: ReactNode = null
  if (isSandbox) {
    const d = context.expiresInDays
    badge = (
      <span className="inline-flex items-center gap-1 text-warning">
        <FlaskConical className="size-3" aria-hidden />
        {typeof d === 'number' ? t('plan.sandboxDays', { days: d }) : t('plan.sandbox')}
      </span>
    )
  } else if (typeof days === 'number') {
    badge = (
      <span className="inline-flex items-center gap-1 text-accent">
        <Hourglass className="size-3" aria-hidden />
        {days > 0 ? t('trial.badge', { days }) : t('trial.ended')}
      </span>
    )
  } else if (context.plan === 'full') {
    badge = (
      <span className="inline-flex items-center gap-1 text-success">
        <ShieldCheck className="size-3" aria-hidden />
        {t('plan.full')}
      </span>
    )
  }

  const body = (
    <>
      <span className="relative grid size-9 shrink-0 place-items-center overflow-hidden rounded-[9px] bg-[linear-gradient(145deg,var(--temper-blue-hi),var(--temper-blue)_55%,color-mix(in_oklab,var(--temper-blue)_60%,black))] text-[14px] font-semibold text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.3),0_4px_12px_-4px_var(--glow)]">
        {initial}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13.5px] leading-5 font-medium text-fg">{context.name}</span>
        {badge ? (
          <span className="block truncate text-[11.5px] leading-4 font-medium">{badge}</span>
        ) : context.sublabel ? (
          <span className="block truncate text-[11.5px] leading-4 text-subtle">{context.sublabel}</span>
        ) : null}
      </span>
    </>
  )

  const cls =
    'group flex w-full items-center gap-2.5 rounded-[11px] bg-white/[0.035] p-2 ring-1 ring-white/[0.07] ring-inset ' +
    'shadow-[inset_0_1px_0_rgb(255_255_255/0.04)] transition-colors'
  return (
    <div className="px-3 pb-2" data-tour="workspace-switcher">
      {context.upgradeHref && (typeof days === 'number' || isSandbox) ? (
        <Link href={context.upgradeHref} onClick={onNavigate} className={cn(cls, 'hover:bg-white/[0.06]')}>
          {body}
          <ChevronRight
            className="size-3.5 shrink-0 text-subtle transition-transform group-hover:translate-x-0.5"
            aria-hidden
          />
        </Link>
      ) : (
        <div className={cls}>{body}</div>
      )}
      {badge && context.sublabel ? (
        <p className="mt-1.5 truncate px-1 text-[11.5px] text-subtle">{context.sublabel}</p>
      ) : null}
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
  const tb = useTranslations('common.brand')
  return (
    <div className="relative flex h-full flex-col text-fg">
      <div className="px-5 pt-5 pb-3.5">
        <BrandTile variant="compact" href={root} />
      </div>

      <WorkspaceCard context={context} onNavigate={onNavigate} />

      <nav
        aria-label={t(`surface.${variant}`)}
        data-tour="sidebar-nav"
        className="min-h-0 flex-1 [scrollbar-width:thin] overflow-y-auto [mask-image:linear-gradient(to_bottom,black_calc(100%-24px),transparent)] px-3 pt-2 pb-6"
      >
        {groups.map((g) => (
          <div key={g.key} className="mt-4 first:mt-1">
            {groups.length > 1 || variant !== 'console' ? (
              <p className="mb-1.5 px-2.5 text-[10.5px] font-semibold tracking-[0.1em] text-white/35 uppercase">
                {t(`nav.groups.${g.key}`)}
              </p>
            ) : null}
            <ul className="flex flex-col gap-0.5">
              {g.items.map((item) => {
                const active = isActive(item, pathname, root)
                const Icon = item.icon
                return (
                  <li key={item.key} className="relative">
                    {active ? (
                      <motion.span
                        layoutId={`rail-active-${variant}`}
                        aria-hidden
                        className="absolute inset-0 rounded-[9px] bg-[linear-gradient(90deg,rgb(255_255_255/0.09),rgb(255_255_255/0.04))] shadow-[inset_0_1px_0_rgb(255_255_255/0.06),inset_0_0_0_1px_rgb(255_255_255/0.06)]"
                        transition={{ type: 'spring', stiffness: 500, damping: 42 }}
                      >
                        <span className="absolute top-1.5 bottom-1.5 left-0 w-[3px] rounded-r-full bg-accent shadow-[0_0_12px_2px_var(--glow)]" />
                      </motion.span>
                    ) : null}
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? 'page' : undefined}
                      data-tour={`nav-${item.key}`}
                      className={cn(
                        'group relative flex h-8 items-center gap-2.5 rounded-[9px] px-2.5 text-[13.5px] transition-colors duration-150',
                        active ? 'font-medium text-white' : 'text-white/60 hover:bg-white/[0.045] hover:text-white/90',
                      )}
                    >
                      <Icon
                        className={cn(
                          'size-[17px] shrink-0 transition-colors',
                          active
                            ? 'text-accent drop-shadow-[0_0_6px_var(--glow)]'
                            : 'text-white/40 group-hover:text-white/70',
                        )}
                        strokeWidth={active ? 2 : 1.75}
                        aria-hidden
                      />
                      <span className="truncate">{t(`nav.${item.key}`)}</span>
                      {item.badge ? (
                        <span className="ml-auto rounded-full border border-accent/30 bg-accent/10 px-1.5 py-px text-[10px] leading-4 font-semibold tracking-[0.02em] text-accent">
                          {t(`nav.badges.${item.badge}`)}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-white/[0.06] px-5 py-3.5">
        <div className="flex items-center gap-2.5 text-white/45">
          <span className="sr-only">{tb('poweredBy')} </span>
          <AeiforoLogo className="h-3.5" tone="onDark" />
          <span className="h-3 w-px bg-white/15" aria-hidden />
          <span className="sr-only">{tb('inPartnershipWith')} </span>
          <SmartEsgLogo className="h-3.5" tone="onDark" />
        </div>
        <p className="mt-1.5 text-[11px] text-white/30">{t('footer')}</p>
      </div>
    </div>
  )
}
