'use client'

import type { ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { cn } from '../cn'

/**
 * Empty-screen treatment: quiet icon tile, title, one line of help and
 * the next action. No perpetual motion — empty is a resting state.
 */
export interface EmptyStateProps {
  icon?: ReactNode
  title: string
  description?: ReactNode
  primaryAction?: ReactNode
  secondaryAction?: ReactNode
  tone?: 'neutral' | 'success' | 'warning' | 'info'
  className?: string
}

// Icon tile tones — status tokens only; the neutral tile sits recessed so it
// reads as an inset on obsidian rather than a white chip.
const TONE_RING: Record<NonNullable<EmptyStateProps['tone']>, string> = {
  neutral: 'bg-[var(--surface-recessed)] text-[var(--fg-subtle)] ring-[var(--surface-border)]',
  success:
    'bg-[var(--status-success-bg,var(--color-accent-soft))] text-[var(--status-success-fg,var(--color-green))] ring-transparent',
  warning:
    'bg-[var(--status-warn-bg,var(--surface-hover))] text-[var(--status-warn-fg,var(--color-amber))] ring-transparent',
  info: 'bg-[var(--status-info-bg,var(--color-accent-soft))] text-[var(--status-info-fg,var(--fg-default))] ring-transparent',
}

export function EmptyState({
  icon,
  title,
  description,
  primaryAction,
  secondaryAction,
  tone = 'neutral',
  className,
}: EmptyStateProps) {
  const reduce = useReducedMotion()
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      className={cn(
        'mx-auto flex max-w-md flex-col items-center gap-3 rounded-[var(--radius-lg)] border border-dashed border-[var(--surface-border-strong,var(--surface-border))] bg-transparent px-8 py-12 text-center',
        className,
      )}
    >
      {icon && (
        <div
          className={cn(
            'grid h-11 w-11 place-items-center rounded-[10px] ring-1 [&_svg]:h-5 [&_svg]:w-5',
            TONE_RING[tone],
          )}
        >
          {icon}
        </div>
      )}
      <div className="flex flex-col gap-1.5">
        <h3 className="font-[family-name:var(--font-display)] text-[16px] font-semibold leading-tight tracking-[-0.01em] text-[var(--fg-default)]">
          {title}
        </h3>
        {description && (
          <p className="text-[13px] leading-relaxed text-[var(--fg-subtle)]">{description}</p>
        )}
      </div>
      {(primaryAction || secondaryAction) && (
        <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
          {primaryAction}
          {secondaryAction}
        </div>
      )}
    </motion.div>
  )
}
