'use client'

import Link from 'next/link'
import type { Route } from 'next'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { ChevronRight, LogOut, Menu, X } from 'lucide-react'

import { BrandMark } from './BrandMark'

export { BrandMark }

/**
 * AppShell — one sidebar + topbar for every authenticated surface
 * (console, portal, verifier). Flat, hairline-separated, Linear/Stripe
 * reference set. Surfaces differ only in their nav and the label under
 * the wordmark.
 */

export interface ShellNavItem {
  href: Route
  label: string
  icon: React.ComponentType<{ className?: string }>
  /** Exact match only (for index routes like /portal). */
  exact?: boolean
}

export interface ShellNavSection {
  label?: string
  items: ShellNavItem[]
}

export interface AppShellProps {
  surface: string
  homeHref: Route
  sections: ShellNavSection[]
  user: { name: string; detail: string }
  /** Rendered at the right of the topbar (search, bell…). */
  topbarActions?: React.ReactNode
  /** Rendered between the brand and the nav (e.g. search trigger). */
  sidebarTop?: React.ReactNode
  children: React.ReactNode
}

function isActive(pathname: string | null, item: ShellNavItem): boolean {
  if (!pathname) return false
  if (item.exact) return pathname === item.href
  return pathname === item.href || pathname.startsWith(item.href + '/')
}

function humanize(segment: string): string {
  const s = segment.replace(/-/g, ' ')
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function AppShell({
  surface,
  homeHref,
  sections,
  user,
  topbarActions,
  sidebarTop,
  children,
}: AppShellProps) {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)

  // Close the mobile drawer on navigation.
  useEffect(() => setOpen(false), [pathname])

  const allItems = sections.flatMap((s) => s.items)
  // Longest matching href wins so /console/dpps/x resolves to "Passports".
  const current = allItems
    .filter((i) => isActive(pathname, i))
    .sort((a, b) => b.href.length - a.href.length)[0]
  const tail = pathname?.split('/').filter(Boolean).pop()
  const crumb = current?.label ?? (tail ? humanize(tail) : surface)
  const deeper = current && pathname !== current.href

  return (
    <div className="as-root">
      <style>{SHELL_CSS}</style>

      <aside className={`as-side${open ? ' is-open' : ''}`} aria-label={`${surface} navigation`}>
        <div className="as-brand-row">
          <Link href={homeHref} className="as-brand" aria-label={`C6 Trail · ${surface}`}>
            <BrandMark />
            <span className="as-brand-text">
              <span className="as-brand-name">C6 Trail</span>
              <span className="as-brand-surface">{surface}</span>
            </span>
          </Link>
          <button
            type="button"
            className="as-icon-btn as-only-mobile"
            onClick={() => setOpen(false)}
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {sidebarTop}

        <nav className="as-nav">
          {sections.map((section, i) => (
            <div key={section.label ?? i} className="as-nav-section">
              {section.label && <p className="as-nav-label">{section.label}</p>}
              <ul>
                {section.items.map((item) => {
                  const active = current?.href === item.href
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        prefetch
                        className={`as-link${active ? ' is-active' : ''}`}
                        aria-current={active ? 'page' : undefined}
                      >
                        <item.icon className="as-link-icon" />
                        <span className="as-link-text">{item.label}</span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="as-user">
          <span className="as-avatar" aria-hidden>
            {user.name.charAt(0).toUpperCase()}
          </span>
          <span className="as-user-text">
            <span className="as-user-name">{user.name}</span>
            <span className="as-user-detail">{user.detail}</span>
          </span>
          <form action="/api/auth/sign-out" method="post">
            <button type="submit" className="as-icon-btn" title="Sign out" aria-label="Sign out">
              <LogOut className="h-[15px] w-[15px]" />
            </button>
          </form>
        </div>
      </aside>

      {open && <div className="as-scrim" onClick={() => setOpen(false)} aria-hidden />}

      <div className="as-main">
        <header className="as-top">
          <div className="as-crumbs">
            <button
              type="button"
              className="as-icon-btn as-only-mobile"
              onClick={() => setOpen(true)}
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <span className="as-crumb-root">{surface}</span>
            <ChevronRight className="as-crumb-sep" aria-hidden />
            {deeper && current ? (
              <>
                <Link href={current.href} className="as-crumb-link">
                  {current.label}
                </Link>
                <ChevronRight className="as-crumb-sep" aria-hidden />
                <span className="as-crumb-current">Detail</span>
              </>
            ) : (
              <span className="as-crumb-current">{crumb}</span>
            )}
          </div>
          <div className="as-top-actions">{topbarActions}</div>
        </header>
        <main className="as-content">{children}</main>
      </div>
    </div>
  )
}

const SHELL_CSS = `
.as-root {
  display: grid;
  grid-template-columns: var(--rail-expanded) minmax(0, 1fr);
  min-height: 100vh;
  background: var(--surface-page);
}

/* Sidebar — VolTrail pattern: obsidian rail, 64px brand row, 38px rows */
.as-side {
  position: sticky;
  top: 0;
  height: 100vh;
  display: flex;
  flex-direction: column;
  border-right: 1px solid var(--surface-border);
  background: var(--surface-page);
  z-index: 30;
}
.as-brand-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: var(--topbar-height);
  padding: 0 12px 0 18px;
  border-bottom: 1px solid var(--surface-border);
}
.as-brand { display: flex; align-items: center; gap: 11px; min-width: 0; border-radius: 8px; }
.as-brand-text { display: flex; flex-direction: column; line-height: 1.1; min-width: 0; }
.as-brand-name {
  font-family: var(--font-display);
  font-size: 18px;
  font-weight: 600;
  letter-spacing: -0.02em;
  color: var(--fg-default);
}
.as-brand-surface {
  margin-top: 2px;
  font-size: 11.5px; color: var(--fg-subtle);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}

.as-nav { flex: 1; overflow-y: auto; padding: 14px 12px 16px; scrollbar-width: thin; }
.as-nav-section + .as-nav-section { margin-top: 20px; }
.as-nav-label {
  padding: 0 12px 8px;
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--fg-subtle);
}
.as-nav ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
.as-link {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  height: 38px;
  padding: 0 12px;
  border-radius: 10px;
  font-size: 13px;
  font-weight: 500;
  color: var(--fg-muted);
  transition: background var(--motion-fast) var(--ease-standard), color var(--motion-fast) var(--ease-standard);
}
.as-link:hover { background: var(--obsidian-2, var(--surface-hover)); color: var(--fg-default); }
.as-link.is-active {
  background: var(--color-accent-soft);
  color: var(--color-accent);
}
.as-link.is-active::before {
  content: '';
  position: absolute;
  left: 0;
  top: 50%;
  width: 3px;
  height: 20px;
  border-radius: 0 3px 3px 0;
  background: var(--color-accent);
  transform: translateY(-50%);
}
.as-link-icon { width: 18px; height: 18px; flex-shrink: 0; color: var(--fg-subtle); transition: color var(--motion-fast) var(--ease-standard); }
.as-link:hover .as-link-icon { color: var(--fg-muted); }
.as-link.is-active .as-link-icon { color: var(--color-accent); }
.as-link-text { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

.as-user {
  display: flex;
  align-items: center;
  gap: 11px;
  margin: 0 12px 12px;
  padding: 10px;
  border: 1px solid var(--surface-border);
  border-radius: 12px;
  background: var(--surface-raised);
}
.as-avatar {
  display: grid; place-items: center;
  width: 32px; height: 32px; flex-shrink: 0;
  border-radius: 10px;
  background: var(--color-accent-soft);
  color: var(--color-accent);
  font-family: var(--font-display);
  font-size: 14px; font-weight: 600;
}
.as-user-text { display: flex; flex-direction: column; min-width: 0; flex: 1; line-height: 1.3; }
.as-user-name {
  font-size: 13px; font-weight: 600; color: var(--fg-default);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.as-user-detail {
  font-size: 11.5px; color: var(--fg-subtle);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.as-icon-btn {
  display: grid; place-items: center;
  width: 32px; height: 32px; flex-shrink: 0;
  border-radius: 8px;
  color: var(--fg-subtle);
  transition: background var(--motion-fast) var(--ease-standard), color var(--motion-fast) var(--ease-standard);
}
.as-icon-btn:hover { background: var(--surface-hover); color: var(--fg-default); }

/* Main */
.as-main { display: flex; flex-direction: column; min-width: 0; }
.as-top {
  position: sticky;
  top: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  height: var(--topbar-height);
  padding: 0 28px 0 36px;
  background: color-mix(in srgb, var(--surface-page) 82%, transparent);
  backdrop-filter: saturate(140%) blur(14px);
  -webkit-backdrop-filter: saturate(140%) blur(14px);
  border-bottom: 1px solid var(--surface-border);
}
.as-crumbs { display: flex; align-items: center; gap: 8px; min-width: 0; font-size: 13px; }
.as-crumb-root { color: var(--fg-subtle); white-space: nowrap; }
.as-crumb-sep { width: 14px; height: 14px; color: var(--fg-faint); flex-shrink: 0; }
.as-crumb-link { color: var(--fg-subtle); white-space: nowrap; }
.as-crumb-link:hover { color: var(--fg-default); }
.as-crumb-current { color: var(--fg-default); font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.as-top-actions { display: flex; align-items: center; gap: 8px; }
.as-content { min-width: 0; flex: 1; }

.as-only-mobile { display: none; }
.as-scrim { display: none; }

@media (max-width: 1023px) {
  .as-root { grid-template-columns: minmax(0, 1fr); }
  .as-side {
    position: fixed;
    inset: 0 auto 0 0;
    width: min(300px, 86vw);
    transform: translateX(-100%);
    transition: transform var(--motion-base) var(--ease-standard);
    box-shadow: var(--elev-4);
  }
  .as-side.is-open { transform: none; }
  .as-scrim { display: block; position: fixed; inset: 0; z-index: 25; background: var(--surface-overlay); }
  .as-only-mobile { display: grid; }
  .as-top { padding: 0 12px; }
  .as-crumb-root, .as-crumb-root + .as-crumb-sep { display: none; }
}
`
