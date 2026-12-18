import type { HTMLAttributes, ReactNode, TdHTMLAttributes, ThHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

export interface TableProps extends HTMLAttributes<HTMLTableElement> {
  /** row height: compact 36 · default 44 · comfortable 52 */
  density?: 'compact' | 'default' | 'comfortable'
  /**
   * Header sticks under the top bar while the page scrolls. The wrapper then clips
   * horizontally instead of scrolling, so use it for tables that fit their card.
   */
  stickyHeader?: boolean
}

export function Table({ className, children, density = 'default', stickyHeader = false, ...rest }: TableProps) {
  return (
    <div className={cn('relative w-full', stickyHeader ? 'overflow-x-clip' : 'overflow-x-auto')}>
      <table
        data-density={density}
        data-sticky={stickyHeader || undefined}
        className={cn('group/table w-full border-separate border-spacing-0 text-left text-[14px]', className)}
        {...rest}
      >
        {children}
      </table>
    </div>
  )
}

export function THead({ className, ...rest }: HTMLAttributes<HTMLTableSectionElement>) {
  return (
    <thead
      className={cn(
        '[&_th]:border-b [&_th]:border-border [&_th]:bg-surface-2/70',
        'group-data-[sticky]/table:[&_th]:sticky group-data-[sticky]/table:[&_th]:top-14 group-data-[sticky]/table:[&_th]:z-10 group-data-[sticky]/table:[&_th]:bg-surface-2/90 group-data-[sticky]/table:[&_th]:backdrop-blur',
        className,
      )}
      {...rest}
    />
  )
}

export function TBody({ className, ...rest }: HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className={cn('[&>tr:last-child>td]:border-b-0', className)} {...rest} />
}

export function TR({ className, ...rest }: HTMLAttributes<HTMLTableRowElement>) {
  return (
    <tr
      className={cn(
        'transition-colors duration-100 hover:bg-accent-soft/40 has-[a:focus-visible]:bg-accent-soft/50 [&>td]:border-b [&>td]:border-border',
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
        'h-9 px-4 text-[12px] font-medium tracking-[0.01em] whitespace-nowrap text-subtle first:pl-5 last:pr-5',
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
        'group-data-[density=comfortable]/table:py-4 group-data-[density=compact]/table:py-2',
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
