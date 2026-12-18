import Link from 'next/link'
import { cn } from '@/lib/cn'

export interface TabItem {
  href: string
  label: string
  active?: boolean
  count?: number
}

/** Link-based tabs. Pass `active` from the page (server) — no client state. */
export function Tabs({ items, className, label }: { items: TabItem[]; className?: string; label?: string }) {
  return (
    <nav aria-label={label} className={cn('mb-6 border-b border-border', className)}>
      <ul className="-mb-px flex gap-5 overflow-x-auto">
        {items.map((it) => (
          <li key={it.href}>
            <Link
              href={it.href}
              aria-current={it.active ? 'page' : undefined}
              className={cn(
                'inline-flex h-10 items-center gap-2 border-b-2 text-sm whitespace-nowrap transition-colors',
                it.active
                  ? 'border-accent font-medium text-fg'
                  : 'border-transparent text-muted hover:border-strong hover:text-fg',
              )}
            >
              {it.label}
              {typeof it.count === 'number' ? (
                <span
                  className={cn(
                    'rounded-full px-1.5 text-label tabular-nums',
                    it.active ? 'bg-accent-soft text-accent' : 'bg-surface-2 text-subtle',
                  )}
                >
                  {it.count}
                </span>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
