'use client'

/** First visible element matching any selector, tried in order. Invalid selectors are ignored. */
export function findAnchor(selectors: readonly string[] | undefined): HTMLElement | null {
  if (!selectors) return null
  for (const sel of selectors) {
    let nodes: NodeListOf<HTMLElement>
    try {
      nodes = document.querySelectorAll<HTMLElement>(sel)
    } catch {
      continue
    }
    for (const el of nodes) {
      if (isVisible(el)) return el
    }
  }
  return null
}

function isVisible(el: HTMLElement): boolean {
  const r = el.getBoundingClientRect()
  if (r.width === 0 && r.height === 0) return false
  const cs = getComputedStyle(el)
  return cs.visibility !== 'hidden' && cs.display !== 'none'
}

/** pathname + search of a route string (relative to the current origin). */
export function splitRoute(route: string): { pathname: string; search: string } {
  const u = new URL(route, window.location.origin)
  return { pathname: u.pathname, search: u.search }
}

export function isAt(route: string): boolean {
  const { pathname, search } = splitRoute(route)
  return window.location.pathname === pathname && (search === '' || window.location.search === search)
}

/**
 * Resolve once the browser is on `route` (when given) and an anchor matches,
 * or with null after `timeout` ms. Cancels with the signal.
 */
export function waitForAnchor(
  selectors: readonly string[] | undefined,
  opts: { route?: string; timeout?: number; signal?: AbortSignal },
): Promise<HTMLElement | null> {
  const timeout = opts.timeout ?? 4500
  const started = performance.now()
  return new Promise((resolve) => {
    let settledFrames = 0
    const tick = () => {
      if (opts.signal?.aborted) return resolve(null)
      const onRoute = !opts.route || isAt(opts.route)
      if (onRoute) {
        // give the new page two frames to paint before matching generic selectors
        settledFrames += 1
        if (settledFrames > 2) {
          if (!selectors?.length) return resolve(null)
          const el = findAnchor(selectors)
          if (el) return resolve(el)
        }
      }
      if (performance.now() - started > timeout) return resolve(null)
      window.setTimeout(tick, 80)
    }
    tick()
  })
}

export const isTypingTarget = (t: EventTarget | null): boolean =>
  t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))
