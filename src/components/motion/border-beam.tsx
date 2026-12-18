import type { CSSProperties } from 'react'
import { cn } from '@/lib/cn'

export interface BorderBeamProps {
  /** beam length in px (default 120) */
  size?: number
  /** seconds per lap (default 8) */
  duration?: number
  /** seconds; negative values start mid-lap */
  delay?: number
  /** match the parent's border radius in px (default 12) */
  radius?: number
  className?: string
}

/**
 * A short light travelling around the parent's border (Magic UI "border beam").
 * CSS only (offset-path + mask), server-safe. Parent needs `relative` and a radius.
 * Hidden under prefers-reduced-motion.
 */
export function BorderBeam({ size = 120, duration = 8, delay = 0, radius = 12, className }: BorderBeamProps) {
  return (
    <div
      aria-hidden
      className={cn(
        'pointer-events-none absolute inset-0 rounded-[inherit] border border-transparent motion-reduce:hidden',
        '[mask-image:linear-gradient(transparent,transparent),linear-gradient(#000,#000)] [mask-composite:intersect] [mask-clip:padding-box,border-box]',
        className,
      )}
    >
      <div
        className="absolute aspect-square animate-beam bg-gradient-to-l from-ember via-accent to-transparent"
        style={
          {
            width: size,
            offsetPath: `rect(0 auto auto 0 round ${radius}px)`,
            '--beam-duration': `${duration}s`,
            animationDelay: `${delay}s`,
          } as CSSProperties
        }
      />
    </div>
  )
}
