import { cn } from '@/lib/cn'

/** "Fe Trail" set in the display serif. Size it with a text-* / display-* class. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span
      lang="en"
      className={cn('font-serif leading-none font-normal tracking-[-0.025em] whitespace-nowrap', className)}
    >
      Fe <span className="italic">Trail</span>
    </span>
  )
}
