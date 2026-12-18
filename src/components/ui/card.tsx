import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { SpotlightCard } from '@/components/motion/spotlight-card'
import { cn } from '@/lib/cn'

export interface CardProps {
  title?: ReactNode
  description?: ReactNode
  actions?: ReactNode
  footer?: ReactNode
  className?: string
  /** padding on the body (default true); set false for edge-to-edge content like tables */
  padded?: boolean
  /** small icon tile before the title */
  icon?: LucideIcon
  /** hover lift (for cards that are, or contain, one big link) */
  interactive?: boolean
  /** pointer-following highlight (client island; use for feature / hero cards) */
  spotlight?: boolean
  /** header divider (default true) */
  divided?: boolean
  /** data-tour anchor for guided tours */
  tourId?: string
  children?: ReactNode
}

export function Card({
  title,
  description,
  actions,
  footer,
  className,
  padded = true,
  icon: Icon,
  interactive = false,
  spotlight = false,
  divided = true,
  tourId,
  children,
}: CardProps) {
  const hasHeader = Boolean(title || description || actions)
  const inner = (
    <>
      {hasHeader ? (
        <header
          className={cn(
            'flex items-start justify-between gap-4 px-5 pt-4',
            divided ? 'border-b border-border pb-3.5' : 'pb-0',
          )}
        >
          <div className="flex min-w-0 items-start gap-3">
            {Icon ? (
              <span className="mt-px grid size-7 shrink-0 place-items-center rounded-[8px] bg-accent-soft text-accent ring-1 ring-accent/15 ring-inset">
                <Icon className="size-[15px]" strokeWidth={2} aria-hidden />
              </span>
            ) : null}
            <div className="min-w-0">
              {title ? <h2 className="heading-sm text-fg">{title}</h2> : null}
              {description ? <p className="mt-0.5 text-caption text-muted">{description}</p> : null}
            </div>
          </div>
          {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
        </header>
      ) : null}
      <div className={cn('flex-1', padded && 'p-5')}>{children}</div>
      {footer ? <footer className="border-t border-border bg-surface-2/50 px-5 py-3">{footer}</footer> : null}
    </>
  )

  const cls = cn('flex flex-col overflow-hidden card-surface', interactive && 'card-hover', className)
  if (spotlight) {
    return (
      <SpotlightCard className={cls} data-tour={tourId}>
        {inner}
      </SpotlightCard>
    )
  }
  return (
    <section className={cls} data-tour={tourId}>
      {inner}
    </section>
  )
}
