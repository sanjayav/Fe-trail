import { cn } from '@/lib/cn'

/** Shimmering placeholder block. Size it with className (h-4 w-32 …). */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('h-4 w-full skeleton', className)} />
}

/** A few lines of placeholder text; the last line is shorter. */
export function SkeletonText({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div aria-hidden className={cn('flex flex-col gap-2', className)}>
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className={cn('h-3.5 skeleton', i === lines - 1 ? 'w-3/5' : 'w-full')} />
      ))}
    </div>
  )
}

/** Card-shaped placeholder for loading.tsx files. */
export function SkeletonCard({ className, rows = 3 }: { className?: string; rows?: number }) {
  return (
    <div aria-hidden className={cn('card-surface p-5', className)}>
      <div className="mb-4 h-4 w-1/3 skeleton" />
      <SkeletonText lines={rows} />
    </div>
  )
}
