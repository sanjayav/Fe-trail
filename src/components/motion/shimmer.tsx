import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

/**
 * Text with a slow light sweep (Magic UI "animated shiny text"). CSS only.
 * Reduced motion: plain text.
 */
export function Shimmer({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        'animate-shimmer bg-clip-text motion-reduce:animate-none motion-reduce:bg-none',
        'bg-[linear-gradient(110deg,currentColor_35%,color-mix(in_oklab,currentColor_25%,var(--surface))_50%,currentColor_65%)] bg-[length:200%_100%]',
        '[-webkit-text-fill-color:transparent] motion-reduce:[-webkit-text-fill-color:currentColor]',
        className,
      )}
    >
      {children}
    </span>
  )
}
