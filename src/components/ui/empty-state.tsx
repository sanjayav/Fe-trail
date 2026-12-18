import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export interface EmptyStateProps {
  icon?: LucideIcon
  title: string
  description?: string
  action?: ReactNode
  className?: string
}

export function EmptyState({ icon: Icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'relative flex flex-col items-center justify-center overflow-hidden rounded-card border border-dashed border-strong bg-surface/60 px-6 py-14 text-center',
        className,
      )}
    >
      {Icon ? (
        <div className="relative mb-5 grid size-12 place-items-center rounded-full border border-border bg-surface shadow-sm">
          <span className="absolute inset-[-7px] rounded-full border border-border/70" aria-hidden />
          <Icon className="size-5 text-muted" strokeWidth={1.75} aria-hidden />
        </div>
      ) : null}
      <h3 className="display-sm text-balance text-fg">{title}</h3>
      {description ? <p className="mt-2 max-w-md text-pretty text-muted">{description}</p> : null}
      {action ? <div className="mt-6 flex flex-wrap items-center justify-center gap-2">{action}</div> : null}
    </div>
  )
}
