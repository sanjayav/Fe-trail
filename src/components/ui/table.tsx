import type { HTMLAttributes, ReactNode, TdHTMLAttributes, ThHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

export function Table({ className, children, ...rest }: HTMLAttributes<HTMLTableElement>) {
  return (
    <div className="relative w-full overflow-x-auto">
      <table className={cn('w-full border-collapse text-left text-sm', className)} {...rest}>
        {children}
      </table>
    </div>
  )
}

export function THead({ className, ...rest }: HTMLAttributes<HTMLTableSectionElement>) {
  return <thead className={cn('border-b border-border bg-surface-2/60', className)} {...rest} />
}

export function TBody({ className, ...rest }: HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className={cn('[&>tr:last-child]:border-0', className)} {...rest} />
}

export function TR({ className, ...rest }: HTMLAttributes<HTMLTableRowElement>) {
  return (
    <tr
      className={cn(
        'border-b border-border transition-colors hover:bg-surface-2/50 has-[a:focus-visible]:bg-surface-2/60',
        className,
      )}
      {...rest}
    />
  )
}

export interface THProps extends ThHTMLAttributes<HTMLTableCellElement> {
  numeric?: boolean
}

export function TH({ numeric, className, scope = 'col', ...rest }: THProps) {
  return (
    <th
      scope={scope}
      className={cn(
        'h-10 px-4 text-label font-medium whitespace-nowrap text-subtle first:pl-5 last:pr-5',
        numeric && 'text-right tabular-nums',
        className,
      )}
      {...rest}
    />
  )
}

export interface TDProps extends TdHTMLAttributes<HTMLTableCellElement> {
  numeric?: boolean
}

export function TD({ numeric, className, ...rest }: TDProps) {
  return (
    <td
      className={cn(
        'px-4 py-3 align-middle text-fg first:pl-5 last:pr-5',
        numeric && 'text-right tabular-nums',
        className,
      )}
      {...rest}
    />
  )
}

export interface TableCardProps {
  title?: ReactNode
  description?: ReactNode
  /** filters, search, buttons — rendered in the card header */
  toolbar?: ReactNode
  footer?: ReactNode
  className?: string
  children: ReactNode
}

export function TableCard({ title, description, toolbar, footer, className, children }: TableCardProps) {
  const hasHeader = Boolean(title || description || toolbar)
  return (
    <section className={cn('overflow-hidden card-surface', className)}>
      {hasHeader ? (
        <header className="flex flex-col gap-3 border-b border-border px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            {title ? <h2 className="heading-sm text-fg">{title}</h2> : null}
            {description ? <p className="mt-0.5 text-caption text-muted">{description}</p> : null}
          </div>
          {toolbar ? <div className="flex flex-wrap items-center gap-2">{toolbar}</div> : null}
        </header>
      ) : null}
      {children}
      {footer ? (
        <footer className="border-t border-border bg-surface-2/50 px-5 py-3 text-caption text-muted">{footer}</footer>
      ) : null}
    </section>
  )
}
