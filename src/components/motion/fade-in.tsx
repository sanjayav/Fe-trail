'use client'

import { motion, type Variants } from 'motion/react'
import type { ReactNode } from 'react'

const EASE = [0.16, 1, 0.3, 1] as const

export interface FadeInProps {
  children: ReactNode
  /** seconds */
  delay?: number
  /** px to rise from (default 10) */
  y?: number
  /** animate on mount instead of when scrolled into view */
  immediate?: boolean
  className?: string
  as?: 'div' | 'section' | 'li' | 'span'
}

/** Fade + rise once, when the element enters the viewport. MotionConfig handles reduced motion. */
export function FadeIn({ children, delay = 0, y = 10, immediate = false, className, as = 'div' }: FadeInProps) {
  const M = motion[as]
  const target = { opacity: 1, y: 0, filter: 'blur(0px)' }
  return (
    <M
      className={className}
      initial={{ opacity: 0, y, filter: 'blur(4px)' }}
      {...(immediate
        ? { animate: target }
        : { whileInView: target, viewport: { once: true, margin: '0px 0px -60px 0px' } })}
      transition={{ duration: 0.6, delay, ease: EASE }}
    >
      {children}
    </M>
  )
}

const container: Variants = {
  hidden: {},
  show: (stagger: number) => ({ transition: { staggerChildren: stagger, delayChildren: 0.04 } }),
}
const item: Variants = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EASE } },
}

/** Parent that reveals its <StaggerItem> children one after another. */
export function Stagger({
  children,
  stagger = 0.06,
  immediate = false,
  className,
  as = 'div',
}: {
  children: ReactNode
  stagger?: number
  immediate?: boolean
  className?: string
  as?: 'div' | 'ul' | 'ol' | 'section'
}) {
  const M = motion[as]
  return (
    <M
      className={className}
      variants={container}
      custom={stagger}
      initial="hidden"
      {...(immediate
        ? { animate: 'show' }
        : { whileInView: 'show', viewport: { once: true, margin: '0px 0px -40px 0px' } })}
    >
      {children}
    </M>
  )
}

export function StaggerItem({
  children,
  className,
  as = 'div',
}: {
  children: ReactNode
  className?: string
  as?: 'div' | 'li' | 'section' | 'article'
}) {
  const M = motion[as]
  return (
    <M className={className} variants={item}>
      {children}
    </M>
  )
}
