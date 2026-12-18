import type { CSSProperties, ReactNode } from 'react'
import { cn } from '@/lib/cn'

export interface MarqueeProps {
  children: ReactNode
  /** seconds per loop (default 40) */
  duration?: number
  /** gap between items, CSS length (default 2rem) */
  gap?: string
  reverse?: boolean
  pauseOnHover?: boolean
  className?: string
}

/**
 * Infinite horizontal ticker (Magic UI "marquee"). CSS only; the second copy is
 * aria-hidden. Edges fade with a mask. Reduced motion: static row.
 */
export function Marquee({
  children,
  duration = 40,
  gap = '2rem',
  reverse,
  pauseOnHover = true,
  className,
}: MarqueeProps) {
  const style = { '--marquee-duration': `${duration}s`, '--marquee-gap': gap, gap } as CSSProperties
  const track = cn(
    'flex shrink-0 animate-marquee items-center motion-reduce:animate-none',
    reverse && '[animation-direction:reverse]',
    pauseOnHover && 'group-hover/marquee:[animation-play-state:paused]',
  )
  return (
    <div
      className={cn(
        'group/marquee flex overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_8%,#000_92%,transparent)]',
        className,
      )}
      style={style}
    >
      <div className={track} style={{ gap }}>
        {children}
      </div>
      <div className={track} style={{ gap }} aria-hidden>
        {children}
      </div>
    </div>
  )
}
