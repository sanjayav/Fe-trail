import type { ReactNode } from 'react'
import { cn } from '../cn'

export type BadgeTone = 'neutral' | 'info' | 'success' | 'warning' | 'critical' | 'accent'

export interface BadgeProps {
  tone?: BadgeTone
  children: ReactNode
  className?: string
}

// Status palette comes from tokens.css (--status-*), VolTrail-style: a muted
// tint behind a crisp foreground plus a hairline ring in the same hue, so
// the badge holds its edge on obsidian without a heavy fill. Status is
// always colour + text. Fallbacks resolve to tokens every theme defines
// (--color-green/amber/red/accent) — never to light-only hex.
const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral:
    'bg-[var(--status-neutral-bg,var(--surface-hover))] text-[var(--status-neutral-fg,var(--fg-muted))]',
  info: 'bg-[var(--status-info-bg,var(--color-accent-soft))] text-[var(--status-info-fg,var(--fg-default))]',
  success:
    'bg-[var(--status-success-bg,var(--color-accent-soft))] text-[var(--status-success-fg,var(--color-green))]',
  warning:
    'bg-[var(--status-warn-bg,var(--surface-hover))] text-[var(--status-warn-fg,var(--color-amber))]',
  critical:
    'bg-[var(--status-danger-bg,var(--surface-hover))] text-[var(--status-danger-fg,var(--color-red))]',
  accent: 'bg-[var(--surface-selected)] text-[var(--color-accent)]',
}

export function Badge({ tone = 'neutral', children, className }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-full px-2 text-[12px] font-medium leading-none',
        // Hairline in the tone's own hue (currentColor) — reads as an edge on dark.
        'shadow-[inset_0_0_0_1px_color-mix(in_srgb,currentColor_16%,transparent)]',
        'tabular',
        TONE_CLASSES[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}
