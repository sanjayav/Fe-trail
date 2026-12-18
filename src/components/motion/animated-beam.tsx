'use client'

import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useId, useState, type RefObject } from 'react'
import { cn } from '@/lib/cn'

export interface AnimatedBeamProps {
  containerRef: RefObject<HTMLElement | null>
  fromRef: RefObject<HTMLElement | null>
  toRef: RefObject<HTMLElement | null>
  /** vertical bow of the curve in px (negative = up) */
  curvature?: number
  /** run right → left */
  reverse?: boolean
  /** seconds per pulse (default 3.2) */
  duration?: number
  delay?: number
  /** anchor offsets from each node centre */
  startXOffset?: number
  endXOffset?: number
  className?: string
}

/**
 * SVG beam that connects two DOM nodes and sends a light pulse along the path
 * (Magic UI "animated beam"). Used for supply-chain flows. Re-measures on resize.
 * Reduced motion: the static track only.
 */
export function AnimatedBeam({
  containerRef,
  fromRef,
  toRef,
  curvature = 0,
  reverse = false,
  duration = 3.2,
  delay = 0,
  startXOffset = 0,
  endXOffset = 0,
  className,
}: AnimatedBeamProps) {
  const id = useId().replace(/:/g, '')
  const reduce = useReducedMotion() ?? false
  const [geo, setGeo] = useState<{ d: string; w: number; h: number } | null>(null)

  useEffect(() => {
    const update = () => {
      const c = containerRef.current
      const a = fromRef.current
      const b = toRef.current
      if (!c || !a || !b) return
      const cr = c.getBoundingClientRect()
      const ar = a.getBoundingClientRect()
      const br = b.getBoundingClientRect()
      const sx = ar.left - cr.left + ar.width / 2 + startXOffset
      const sy = ar.top - cr.top + ar.height / 2
      const ex = br.left - cr.left + br.width / 2 + endXOffset
      const ey = br.top - cr.top + br.height / 2
      const mx = (sx + ex) / 2
      const d = `M ${sx},${sy} Q ${mx},${(sy + ey) / 2 - curvature} ${ex},${ey}`
      setGeo({ d, w: cr.width, h: cr.height })
    }
    update()
    const ro = new ResizeObserver(update)
    if (containerRef.current) ro.observe(containerRef.current)
    return () => ro.disconnect()
  }, [containerRef, fromRef, toRef, curvature, startXOffset, endXOffset])

  if (!geo) return null
  const x = reverse ? ['90%', '-10%'] : ['10%', '110%']
  const x2 = reverse ? ['100%', '0%'] : ['0%', '100%']
  return (
    <svg
      aria-hidden
      fill="none"
      width={geo.w}
      height={geo.h}
      viewBox={`0 0 ${geo.w} ${geo.h}`}
      className={cn('pointer-events-none absolute top-0 left-0 overflow-visible', className)}
    >
      <path d={geo.d} stroke="var(--border-strong)" strokeWidth={1.5} strokeLinecap="round" />
      {reduce ? null : (
        <>
          <path d={geo.d} stroke={`url(#beam-${id})`} strokeWidth={2} strokeLinecap="round" />
          <defs>
            <motion.linearGradient
              id={`beam-${id}`}
              gradientUnits="userSpaceOnUse"
              initial={{ x1: '0%', x2: '0%', y1: '0%', y2: '0%' }}
              animate={{ x1: x, x2: x2, y1: ['0%', '0%'], y2: ['0%', '0%'] }}
              transition={{ delay, duration, ease: [0.16, 1, 0.3, 1], repeat: Infinity, repeatDelay: 0.4 }}
            >
              <stop stopColor="var(--accent)" stopOpacity="0" />
              <stop stopColor="var(--accent)" />
              <stop offset="32.5%" stopColor="var(--ember)" />
              <stop offset="100%" stopColor="var(--ember)" stopOpacity="0" />
            </motion.linearGradient>
          </defs>
        </>
      )}
    </svg>
  )
}
