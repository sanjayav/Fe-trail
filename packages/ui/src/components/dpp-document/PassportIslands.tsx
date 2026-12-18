'use client'

import { useCallback, useEffect, useState } from 'react'

/**
 * Small client islands for the passport document. Both render real markup on
 * the server (links and a button), so the page paints and navigates without
 * JavaScript; hydration only adds the convenience behaviour.
 */

export interface PassportTab {
  id: string
  label: string
}

/** Opens the <details> chapter a hash points at. */
function openChapter(id: string): HTMLDetailsElement | null {
  const el = document.getElementById(id)
  if (el instanceof HTMLDetailsElement) {
    el.open = true
    return el
  }
  return null
}

/**
 * Category tabs above the chapter list. Without JS they are plain jump links
 * (#identity, #origin, …). With JS, a tab opens its chapter and collapses the
 * others, and "All categories" expands everything.
 */
export function PassportTabs({ tabs }: { tabs: PassportTab[] }) {
  const [active, setActive] = useState<string>('all')

  useEffect(() => {
    const sync = () => {
      const id = window.location.hash.slice(1)
      if (id && tabs.some((t) => t.id === id) && openChapter(id)) setActive(id)
    }
    sync()
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [tabs])

  const onSelect = useCallback(
    (id: string) => {
      setActive(id)
      for (const t of tabs) {
        const el = document.getElementById(t.id)
        if (el instanceof HTMLDetailsElement) el.open = id === 'all' || t.id === id
      }
    },
    [tabs],
  )

  return (
    <nav className="pp-tabs" aria-label="Passport categories">
      <a
        href="#categories"
        className="pp-tab"
        aria-current={active === 'all' ? 'true' : undefined}
        onClick={() => onSelect('all')}
      >
        All categories
      </a>
      {tabs.map((t) => (
        <a
          key={t.id}
          href={`#${t.id}`}
          className="pp-tab"
          aria-current={active === t.id ? 'true' : undefined}
          onClick={() => onSelect(t.id)}
        >
          {t.label}
        </a>
      ))}
    </nav>
  )
}

/** Copy-to-clipboard affordance for hashes and identifiers. */
export function CopyButton({ value, label }: { value: string; label: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')

  useEffect(() => {
    if (state === 'idle') return
    const t = window.setTimeout(() => setState('idle'), 1800)
    return () => window.clearTimeout(t)
  }, [state])

  const copy = () => {
    if (!navigator.clipboard) {
      setState('failed')
      return
    }
    navigator.clipboard.writeText(value).then(
      () => setState('copied'),
      () => setState('failed'),
    )
  }

  return (
    <button type="button" className="pp-copy" onClick={copy} aria-label={`Copy ${label}`}>
      {state === 'copied' ? (
        <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden>
          <path
            d="M20 6 9 17l-5-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden>
          <rect x="8" y="8" width="13" height="13" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <path
            d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      )}
      <span aria-live="polite">
        {state === 'copied' ? 'Copied' : state === 'failed' ? 'Copy failed' : 'Copy'}
      </span>
    </button>
  )
}
