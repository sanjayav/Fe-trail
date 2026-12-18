import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export interface EmptyStateProps {
  icon?: LucideIcon
  title: string
  description?: string
  action?: ReactNode
  /** custom illustration (SVG) replacing the default icon emblem */
  illustration?: ReactNode
  /** compact: smaller padding, no backdrop (inside cards) */
  compact?: boolean
  className?: string
}

/**
 * Empty state (Linear / Vercel pattern): a quiet emblem on a dot field, one line
 * of guidance and the next action. Default emblem: icon tile floating over two
 * ghost cards, joined by a dashed trail.
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  illustration,
  compact,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'relative flex flex-col items-center justify-center overflow-hidden rounded-card text-center',
        compact ? 'px-4 py-8' : 'border border-dashed border-strong bg-surface/60 px-6 py-14',
        className,
      )}
    >
      {!compact ? (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-dots [mask-image:radial-gradient(ellipse_at_center,#000_10%,transparent_65%)] opacity-60"
        />
      ) : null}
      <div className="relative mb-5">{illustration ?? <Emblem icon={Icon} />}</div>
      <h3 className="relative heading-md text-balance text-fg">{title}</h3>
      {description ? <p className="relative mt-1.5 max-w-md text-pretty text-muted">{description}</p> : null}
      {action ? <div className="relative mt-6 flex flex-wrap items-center justify-center gap-2">{action}</div> : null}
    </div>
  )
}

function Emblem({ icon: Icon }: { icon?: LucideIcon }) {
  return (
    <div className="relative h-[72px] w-[132px]" aria-hidden>
      {/* ghost cards */}
      <span className="absolute top-3 left-0 h-12 w-14 -rotate-6 rounded-[10px] border border-border bg-surface shadow-sm" />
      <span className="absolute top-3 right-0 h-12 w-14 rotate-6 rounded-[10px] border border-border bg-surface shadow-sm" />
      <svg viewBox="0 0 132 72" className="absolute inset-0 text-strong" fill="none">
        <path d="M18 54 C 44 64, 88 64, 114 54" stroke="currentColor" strokeDasharray="2 4" strokeLinecap="round" />
      </svg>
      {/* front tile */}
      <span className="absolute top-0 left-1/2 grid size-14 -translate-x-1/2 place-items-center rounded-[14px] border border-border bg-surface shadow-md">
        <span className="absolute inset-0 rounded-[14px] bg-[radial-gradient(circle_at_30%_0%,var(--accent-soft),transparent_70%)]" />
        {Icon ? (
          <Icon className="relative size-6 text-accent" strokeWidth={1.75} />
        ) : (
          <span className="relative size-2 rounded-full bg-accent" />
        )}
      </span>
    </div>
  )
}
