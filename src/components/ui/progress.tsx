import { cn } from '@/lib/cn'
import type { Tone } from './badge'

const fill: Record<Tone, string> = {
  neutral: 'bg-muted',
  accent: 'bg-accent',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
  info: 'bg-info',
}

export interface ProgressProps {
  value: number
  max?: number
  tone?: Tone
  /** accessible label (visually hidden) */
  label?: string
  className?: string
}

export function Progress({ value, max = 100, tone = 'accent', label, className }: ProgressProps) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className={cn('h-1.5 w-full overflow-hidden rounded-full bg-surface-2 ring-1 ring-border ring-inset', className)}
    >
      <div
        className={cn(
          'h-full origin-left rounded-full bg-[linear-gradient(90deg,transparent,rgb(255_255_255/0.28))] transition-[width] duration-500 ease-forge',
          '[animation:fe-grow-x_0.9s_var(--ease-fe)_both] motion-reduce:[animation:none]',
          fill[tone],
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  )
}
