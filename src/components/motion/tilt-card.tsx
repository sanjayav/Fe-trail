'use client'

import { motion, useMotionTemplate, useMotionValue, useReducedMotion, useSpring } from 'motion/react'
import type { PointerEvent, ReactNode } from 'react'
import { cn } from '@/lib/cn'

export interface TiltCardProps {
  children: ReactNode
  /** max tilt in degrees (default 6) */
  max?: number
  /** add a moving glare highlight */
  glare?: boolean
  className?: string
}

/** 3D tilt toward the pointer with spring return (Framer "tilt card"). Static under reduced motion. */
export function TiltCard({ children, max = 6, glare = true, className }: TiltCardProps) {
  const reduce = useReducedMotion() ?? false
  const rx = useMotionValue(0)
  const ry = useMotionValue(0)
  const gx = useMotionValue(50)
  const gy = useMotionValue(0)
  const srx = useSpring(rx, { stiffness: 180, damping: 22 })
  const sry = useSpring(ry, { stiffness: 180, damping: 22 })
  const glareBg = useMotionTemplate`radial-gradient(600px circle at ${gx}% ${gy}%, rgb(255 255 255 / 0.14), transparent 45%)`

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (reduce || e.pointerType === 'touch') return
    const r = e.currentTarget.getBoundingClientRect()
    const px = (e.clientX - r.left) / r.width
    const py = (e.clientY - r.top) / r.height
    ry.set((px - 0.5) * 2 * max)
    rx.set(-(py - 0.5) * 2 * max)
    gx.set(px * 100)
    gy.set(py * 100)
  }
  const onLeave = () => {
    rx.set(0)
    ry.set(0)
  }

  return (
    <div className={cn('[perspective:1400px]', className)} onPointerMove={onMove} onPointerLeave={onLeave}>
      <motion.div className="relative [transform-style:preserve-3d]" style={{ rotateX: srx, rotateY: sry }}>
        {children}
        {glare && !reduce ? (
          <motion.div
            aria-hidden
            className="pointer-events-none absolute inset-0 rounded-[inherit] mix-blend-soft-light"
            style={{ background: glareBg }}
          />
        ) : null}
      </motion.div>
    </div>
  )
}
