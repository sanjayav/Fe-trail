import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export type Tone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info'

const tones: Record<Tone, string> = {
  neutral: 'border-border bg-surface-2/80 text-muted',
  accent: 'border-accent/20 bg-accent-soft text-accent',
  success: 'border-success/20 bg-success-soft text-success',
  warning: 'border-warning/25 bg-warning-soft text-warning',
  danger: 'border-danger/20 bg-danger-soft text-danger',
  info: 'border-info/20 bg-info-soft text-info',
}

export interface BadgeProps {
  tone?: Tone
  dot?: boolean
  icon?: LucideIcon
  className?: string
  title?: string
  children: ReactNode
}

export function Badge({ tone = 'neutral', dot, icon: Icon, className, title, children }: BadgeProps) {
  return (
    <span
      title={title}
      className={cn(
        'inline-flex h-[22px] max-w-full shrink-0 items-center gap-1.5 rounded-full border px-2 text-[12px] leading-none font-medium whitespace-nowrap',
        'shadow-[inset_0_1px_0_rgb(255_255_255/0.35)] dark:shadow-none',
        tones[tone],
        className,
      )}
    >
      {Icon ? <Icon className="size-3 shrink-0" strokeWidth={2.25} aria-hidden /> : null}
      {dot && !Icon ? (
        <span className="relative grid size-1.5 shrink-0 place-items-center" aria-hidden>
          <span className="absolute size-1.5 rounded-full bg-current opacity-30 [box-shadow:0_0_0_3px_currentColor]" />
          <span className="size-1.5 rounded-full bg-current" />
        </span>
      ) : null}
      <span className="truncate">{children}</span>
    </span>
  )
}
