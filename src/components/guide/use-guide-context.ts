'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { NAV, type NavItem } from '@/components/shell/nav-config'
import { fillRoute, type TourStep } from '@/domain/tours'
import type { GuideContext, GuideSurface } from '@/server/services/guide'

export type { GuideContext, GuideSurface }

export function surfaceFromPath(pathname: string | null): GuideSurface | null {
  if (!pathname) return null
  if (pathname === '/console' || pathname.startsWith('/console/')) return 'console'
  if (pathname === '/portal' || pathname.startsWith('/portal/')) return 'portal'
  return null
}

export function useSurface(): GuideSurface | null {
  return surfaceFromPath(usePathname())
}

// One request per surface per page load; shared by every guide component.
const cache = new Map<GuideSurface, Promise<GuideContext | null>>()

function load(surface: GuideSurface): Promise<GuideContext | null> {
  let p = cache.get(surface)
  if (!p) {
    p = fetch(`/api/guide/context?surface=${surface}`, { credentials: 'same-origin', cache: 'no-store' })
      .then(async (r) => (r.ok ? ((await r.json()) as GuideContext) : null))
      .catch(() => null)
    cache.set(surface, p)
    // retry on the next mount if it failed
    void p.then((v) => {
      if (!v) cache.delete(surface)
    })
  }
  return p
}

/** The current surface's guide context (null while loading or outside /console and /portal). */
export function useGuideContext(): GuideContext | null {
  const surface = useSurface()
  const [ctx, setCtx] = useState<{ surface: GuideSurface; value: GuideContext | null } | null>(null)
  useEffect(() => {
    if (!surface) return
    let live = true
    void load(surface).then((value) => {
      if (live) setCtx({ surface, value })
    })
    return () => {
      live = false
    }
  }, [surface])
  return ctx && ctx.surface === surface ? ctx.value : null
}

/** Shell nav items for the surface the user may open, in sidebar order. */
export function allowedNavItems(ctx: GuideContext): { group: string; item: NavItem }[] {
  const out: { group: string; item: NavItem }[] = []
  for (const g of NAV[ctx.surface]) {
    for (const item of g.items) {
      if (ctx.allowed.includes(item.key)) out.push({ group: g.key, item })
    }
  }
  return out
}

export function navHref(surface: GuideSurface, key: string): string | null {
  for (const g of NAV[surface]) {
    const hit = g.items.find((i) => i.key === key)
    if (hit) return hit.href
  }
  return null
}

/** Where a tour step should be shown: a path, 'stay' (current page) or 'skip'. */
export function resolveStepRoute(step: TourStep, ctx: GuideContext | null): string | 'stay' | 'skip' {
  if (step.navKey && ctx) {
    const href = navHref(ctx.surface, step.navKey)
    if (href) {
      if (ctx.allowed.includes(step.navKey)) return href
      if (step.optional) return 'skip'
    } else if (!step.route) {
      return step.optional ? 'skip' : 'stay'
    }
  }
  if (step.route) {
    const filled = ctx ? fillRoute(step.route, ctx.samples) : step.route.includes('{') ? null : step.route
    return filled ?? step.fallbackRoute ?? 'stay'
  }
  return 'stay'
}

const QUICK_ACTION_HREF = {
  console: {
    newPassport: '/console/passports/new',
    inviteSupplier: '/console/suppliers',
    newRequest: '/console/tasks',
    runCopilot: '/console/cbam/copilot',
    inviteMember: '/console/team',
  },
  portal: {
    newPassport: null,
    inviteSupplier: '/portal/sub-suppliers',
    newRequest: null,
    runCopilot: null,
    inviteMember: '/portal/team',
  },
} as const

export function quickActionHref(surface: GuideSurface, key: GuideContext['actions'][number]): string | null {
  if (key === 'runCopilot' && surface === 'console')
    return navHref('console', 'copilot') ?? QUICK_ACTION_HREF.console.runCopilot
  return QUICK_ACTION_HREF[surface][key]
}
