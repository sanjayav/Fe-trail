'use client'

import { useId, type ReactNode } from 'react'
import { cn } from '@/lib/cn'

/** CSS-only tooltip on hover/focus-within; the content is also linked via aria-describedby. */
export function Tooltip({
  content,
  children,
  side = 'top',
  className,
}: {
  content: string
  children: ReactNode
  side?: 'top' | 'bottom'
  className?: string
}) {
  const id = useId()
  return (
    <span className={cn('group/tt relative inline-flex', className)} aria-describedby={id}>
      {children}
      <span
        id={id}
        role="tooltip"
        className={cn(
          'pointer-events-none absolute left-1/2 z-50 w-max max-w-64 -translate-x-1/2 rounded-[6px] bg-fg px-2 py-1 text-label text-canvas opacity-0 shadow-md transition-opacity duration-150',
          'group-focus-within/tt:opacity-100 group-hover/tt:opacity-100',
          side === 'top' ? 'bottom-[calc(100%+6px)]' : 'top-[calc(100%+6px)]',
        )}
      >
        {content}
      </span>
    </span>
  )
}
