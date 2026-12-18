import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export interface CardProps {
  title?: ReactNode
  description?: ReactNode
  actions?: ReactNode
  footer?: ReactNode
  className?: string
  /** padding on the body (default true); set false for edge-to-edge content like tables */
  padded?: boolean
  children?: ReactNode
}

export function Card({ title, description, actions, footer, className, padded = true, children }: CardProps) {
  const hasHeader = Boolean(title || description || actions)
  return (
    <section className={cn('flex flex-col overflow-hidden card-surface', className)}>
      {hasHeader ? (
        <header className="flex items-start justify-between gap-4 border-b border-border px-5 py-3.5">
          <div className="min-w-0">
            {title ? <h2 className="heading-sm text-fg">{title}</h2> : null}
            {description ? <p className="mt-0.5 text-caption text-muted">{description}</p> : null}
          </div>
          {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
        </header>
      ) : null}
      <div className={cn('flex-1', padded && 'p-5')}>{children}</div>
      {footer ? <footer className="border-t border-border bg-surface-2/50 px-5 py-3">{footer}</footer> : null}
    </section>
  )
}
