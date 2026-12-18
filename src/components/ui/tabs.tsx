'use client'

import { LayoutGroup, motion } from 'motion/react'
import Link from 'next/link'
import { useId, useState } from 'react'
import { cn } from '@/lib/cn'

export interface TabItem {
  href: string
  label: string
  active?: boolean
  count?: number
}

/**
 * Link-based tabs. Pass `active` from the page (server). A hover pill glides between
 * tabs and the active underline is a shared layout element (Vercel pattern).
 */
export function Tabs({ items, className, label }: { items: TabItem[]; className?: string; label?: string }) {
  const group = useId()
  const [hover, setHover] = useState<string | null>(null)
  return (
    <nav aria-label={label} className={cn('mb-6 border-b border-border', className)}>
      <LayoutGroup id={group}>
        <ul className="-mb-px flex gap-1 overflow-x-auto" onPointerLeave={() => setHover(null)}>
          {items.map((it) => (
            <li key={it.href} className="relative">
              <Link
                href={it.href}
                aria-current={it.active ? 'page' : undefined}
                onPointerEnter={() => setHover(it.href)}
                onFocus={() => setHover(it.href)}
                className={cn(
                  'relative inline-flex h-10 items-center gap-2 px-2.5 text-[14px] whitespace-nowrap transition-colors',
                  it.active ? 'font-medium text-fg' : 'text-muted hover:text-fg',
                )}
              >
                {hover === it.href ? (
                  <motion.span
                    layoutId="tab-hover"
                    aria-hidden
                    className="absolute inset-x-0 inset-y-1.5 -z-0 rounded-[7px] bg-surface-2"
                    transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                  />
                ) : null}
                <span className="relative">{it.label}</span>
                {typeof it.count === 'number' ? (
                  <span
                    className={cn(
                      'relative rounded-full px-1.5 text-label tabular-nums',
                      it.active ? 'bg-accent-soft text-accent' : 'bg-surface-2 text-subtle',
                    )}
                  >
                    {it.count}
                  </span>
                ) : null}
                {it.active ? (
                  <motion.span
                    layoutId="tab-underline"
                    aria-hidden
                    className="absolute inset-x-1 -bottom-px h-0.5 rounded-full bg-accent shadow-[0_0_8px_var(--glow)]"
                    transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                  />
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      </LayoutGroup>
    </nav>
  )
}
