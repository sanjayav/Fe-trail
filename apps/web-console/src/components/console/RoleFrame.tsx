import { LogOut } from 'lucide-react'

import { BrandMark } from '@/components/shell/AppShell'

/**
 * Minimal frame for the single-page surfaces that sit outside the console
 * shell (`/authority`, `/admin`). Same top-bar height, brand lock-up and
 * hairline as the console so switching roles doesn't feel like a different
 * product. Server component; the sign-out stays a plain form POST.
 */
export function RoleFrame({
  surface,
  identity,
  children,
}: {
  /** Short surface name shown next to the brand, e.g. "Authority". */
  surface: string
  /** Who is signed in, shown on the right of the top bar. */
  identity?: string
  children: React.ReactNode
}) {
  return (
    <div className="min-h-screen bg-[var(--surface-page)]">
      {/* Mirrors `.as-top` + `.as-brand` in AppShell: obsidian glass bar,
          hairline bottom edge, Outfit wordmark with the surface underneath. */}
      <header className="sticky top-0 z-20 border-b border-[var(--surface-border)] bg-[color-mix(in_srgb,var(--surface-page)_82%,transparent)] backdrop-blur-[14px] backdrop-saturate-[1.4]">
        <div className="mx-auto flex h-[var(--topbar-height)] max-w-[1400px] items-center justify-between gap-4 px-9 max-sm:px-4">
          <div className="flex min-w-0 items-center gap-[11px]">
            <BrandMark size={30} />
            <span className="flex min-w-0 flex-col leading-[1.1]">
              <span className="font-[family-name:var(--font-display)] text-[18px] font-semibold tracking-[-0.02em] text-[var(--fg-default)]">
                C6 Trail
              </span>
              <span className="mt-0.5 truncate text-[11.5px] text-[var(--fg-subtle)]">
                {surface}
              </span>
            </span>
          </div>
          <div className="flex min-w-0 items-center gap-3">
            {identity ? (
              <span className="truncate text-[13px] text-[var(--fg-subtle)] max-sm:hidden">
                {identity}
              </span>
            ) : null}
            <form action="/api/auth/sign-out" method="post">
              <button type="submit" className="btn-ghost !h-8 !px-3 !text-[13px]">
                <LogOut className="h-3.5 w-3.5" aria-hidden />
                <span className="max-sm:sr-only">Sign out</span>
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="page mx-auto max-sm:!px-4">{children}</main>
    </div>
  )
}
