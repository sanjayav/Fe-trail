import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        'inline-flex h-5 min-w-5 items-center justify-center rounded-[5px] border border-border border-b-strong bg-surface px-1 font-mono text-[11px] text-muted',
        className,
      )}
    >
      {children}
    </kbd>
  )
}

export function Divider({ label, className }: { label?: ReactNode; className?: string }) {
  if (!label) return <hr className={cn('my-6 border-0 border-t border-border', className)} />
  return (
    <div role="separator" className={cn('my-6 flex items-center gap-3 text-label text-subtle', className)}>
      <span className="h-px flex-1 bg-border" aria-hidden />
      {label}
      <span className="h-px flex-1 bg-border" aria-hidden />
    </div>
  )
}
