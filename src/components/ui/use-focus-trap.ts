'use client'

import { useEffect, useRef, useSyncExternalStore, type RefObject } from 'react'

const FOCUSABLE =
  'a[href],area[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"]),[contenteditable=true]'

/**
 * Traps Tab focus inside `ref` while `active`, closes on Escape, locks body
 * scroll and restores focus to the previously focused element on release.
 */
export function useFocusTrap(ref: RefObject<HTMLElement | null>, active: boolean, onEscape: () => void): void {
  const escRef = useRef(onEscape)
  useEffect(() => {
    escRef.current = onEscape
  }, [onEscape])

  useEffect(() => {
    if (!active) return
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const node = ref.current
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const focusables = (): HTMLElement[] =>
      node ? Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => !el.hasAttribute('inert')) : []

    // Focus the first [autofocus] / [data-autofocus] element, else the panel itself.
    const raf = requestAnimationFrame(() => {
      const preferred = node?.querySelector<HTMLElement>('[autofocus],[data-autofocus]')
      ;(preferred ?? node)?.focus({ preventScroll: true })
    })

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        escRef.current()
        return
      }
      if (e.key !== 'Tab' || !node) return
      const els = focusables()
      const first = els[0]
      const last = els[els.length - 1]
      if (!first || !last) {
        e.preventDefault()
        node.focus()
        return
      }
      const current = document.activeElement
      if (e.shiftKey && (current === first || current === node)) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && current === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      cancelAnimationFrame(raf)
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
      previous?.focus({ preventScroll: true })
    }
  }, [active, ref])
}

const noopSubscribe = () => () => {}

/** true after hydration (safe guard for portals). */
export function useMounted(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  )
}
