'use client'

import { motion, type HTMLMotionProps } from 'motion/react'
import type { ReactNode } from 'react'
import { cn } from '../cn'

/**
 * Panel surface. 2026-12 refresh: hairline border, no hover lift — a
 * card that moves under the cursor implies it's clickable. Interactive
 * cards opt into a border-colour hover via `interactive`.
 */
export interface CardProps extends HTMLMotionProps<'div'> {
  children?: ReactNode
  className?: string
  /** Kept for API compatibility; cards no longer lift. */
  static?: boolean
  /** Thin tone strip at the top edge. */
  accent?: 'amber' | 'blue' | 'green' | 'violet' | 'navy'
  /** raised adds a soft shadow for floating contexts; flat removes it. */
  elevation?: 'rest' | 'raised' | 'flat'
  /** Border darkens on hover — for cards wrapped in a link. */
  interactive?: boolean
}

// Tone strips resolve to the data-viz / brand tokens. HZL navy vanishes on
// obsidian, so `navy` and `blue` both map to the steel-blue series colour;
// the fallbacks keep the legacy light themes (which lack --chart-*) intact.
const ACCENT_COLOR: Record<NonNullable<CardProps['accent']>, string> = {
  amber: 'var(--color-trail-amber)',
  blue: 'var(--chart-2, var(--status-info-fg))',
  green: 'var(--color-accent)',
  violet: 'var(--chart-5, var(--color-accent))',
  navy: 'var(--chart-2, var(--color-hzl-navy))',
}

// Layered near-black shadows from tokens.css — light-theme navy shadows
// read as grime on a dark canvas.
const ELEVATION: Record<NonNullable<CardProps['elevation']>, string> = {
  flat: '',
  rest: 'shadow-[var(--shadow-card)]',
  raised: 'shadow-[var(--elev-3)]',
}

export function Card({
  children,
  className,
  static: _isStatic,
  accent,
  elevation = 'rest',
  interactive,
  ...rest
}: CardProps) {
  return (
    <motion.div
      {...rest}
      className={cn(
        'relative overflow-hidden rounded-[var(--radius-lg)] border border-[var(--surface-border)] bg-[var(--surface-raised)]',
        ELEVATION[elevation],
        interactive &&
          'transition-colors duration-[var(--motion-fast)] hover:border-[var(--surface-border-strong,var(--surface-border))]',
        className,
      )}
    >
      {accent && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
          style={{ background: ACCENT_COLOR[accent] }}
        />
      )}
      {children}
    </motion.div>
  )
}
