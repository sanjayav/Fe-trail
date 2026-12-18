'use client'

import { animate, useInView, useReducedMotion } from 'motion/react'
import { useLocale } from 'next-intl'
import { useEffect, useMemo, useRef } from 'react'
import { cn } from '@/lib/cn'

export interface NumberTickerProps {
  value: number
  /** count from here (default 0) */
  from?: number
  decimals?: number
  /** seconds (default 1.1) */
  duration?: number
  delay?: number
  prefix?: string
  suffix?: string
  className?: string
}

/**
 * Counts up to `value` once, when scrolled into view (Magic UI "number ticker").
 * Locale-aware separators, tabular numerals. Reduced motion → final value, no tween.
 * Screen readers get the final value via aria-label.
 */
export function NumberTicker({
  value,
  from = 0,
  decimals = 0,
  duration = 1.1,
  delay = 0,
  prefix = '',
  suffix = '',
  className,
}: NumberTickerProps) {
  const locale = useLocale()
  const ref = useRef<HTMLSpanElement>(null)
  const inView = useInView(ref, { once: true, margin: '0px 0px -40px 0px' })
  const reduce = useReducedMotion() ?? false
  const fmt = useMemo(
    () => new Intl.NumberFormat(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals }),
    [locale, decimals],
  )
  const text = (n: number) => `${prefix}${fmt.format(n)}${suffix}`

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (reduce) {
      el.textContent = text(value)
      return
    }
    if (!inView) return
    const controls = animate(from, value, {
      duration,
      delay,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => {
        el.textContent = text(v)
      },
    })
    return () => controls.stop()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inView, reduce, value, from, duration, delay, fmt, prefix, suffix])

  return (
    <span ref={ref} aria-label={text(value)} className={cn('inline-block tabular-nums', className)}>
      {text(reduce ? value : from)}
    </span>
  )
}
