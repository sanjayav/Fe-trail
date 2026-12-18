'use client'

import { useRef, type HTMLAttributes, type PointerEvent } from 'react'
import { cn } from '@/lib/cn'

export interface SpotlightCardProps extends HTMLAttributes<HTMLDivElement> {
  /** spotlight radius in px (default 320) */
  size?: number
  /** use the card-surface styling (default true); false = bring your own surface */
  surface?: boolean
}

/**
 * Card with a soft radial highlight that follows the pointer (21st.dev "spotlight card").
 * Pure CSS variables — no React state on pointer move. Touch devices simply don't get it.
 */
export function SpotlightCard({ size = 320, surface = true, className, children, style, ...rest }: SpotlightCardProps) {
  const ref = useRef<HTMLDivElement>(null)
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const el = ref.current
    if (!el || e.pointerType === 'touch') return
    const r = el.getBoundingClientRect()
    el.style.setProperty('--mx', `${e.clientX - r.left}px`)
    el.style.setProperty('--my', `${e.clientY - r.top}px`)
  }
  return (
    <div
      ref={ref}
      onPointerMove={onMove}
      className={cn('group/spot relative isolate overflow-hidden', surface && 'card-surface', className)}
      style={{ ['--spot-size' as string]: `${size}px`, ...style }}
      {...rest}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 opacity-0 transition-opacity duration-300 group-hover/spot:opacity-100"
        style={{
          background:
            'radial-gradient(var(--spot-size) circle at var(--mx, 50%) var(--my, 0%), color-mix(in oklab, var(--accent) 9%, transparent), transparent 70%)',
        }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 transition-opacity duration-300 group-hover/spot:opacity-100"
        style={{
          padding: 1,
          background:
            'radial-gradient(calc(var(--spot-size) * 0.8) circle at var(--mx, 50%) var(--my, 0%), color-mix(in oklab, var(--accent) 45%, transparent), transparent 70%)',
          WebkitMask: 'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)',
          WebkitMaskComposite: 'xor',
          maskComposite: 'exclude',
        }}
      />
      {children}
    </div>
  )
}
