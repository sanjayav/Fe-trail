'use client'

import Link from 'next/link'
import { animate, motion, useMotionValue, useReducedMotion } from 'motion/react'
import { useTranslations } from 'next-intl'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { FeMark } from './fe-mark'
import { AeiforoLogo, SmartEsgLogo } from './partner-logos'
import { Wordmark } from './wordmark'

/**
 * The animated Fe Trail product tile (plan §5.4).
 *
 *   1. Trail line draws mine → melt → coil → passport (pathLength 0→1, 1.2 s, ease-out).
 *   2. An ember dot travels the trail and settles on the passport node.
 *   3. Credit row fades up: Aeiforo, then SmartESG 120 ms later (4 px rise, 300 ms).
 *
 * Plays once on mount; hover / focus replays. Nothing loops. With
 * prefers-reduced-motion it renders fully drawn with the dot at rest.
 *
 * Node fill follows `--tile-bg` (defaults to --canvas): set it on a parent
 * whose background differs, e.g. style={{ '--tile-bg': 'var(--sunken)' }}.
 */

type Pt = { x: number; y: number }

const GEOMETRY = {
  hero: {
    viewBox: '0 0 400 78',
    pts: [
      { x: 18, y: 42 },
      { x: 139, y: 24 },
      { x: 260, y: 42 },
      { x: 381, y: 24 },
    ] as Pt[],
    r: 4.25,
    labelDy: 20,
  },
  compact: {
    viewBox: '0 0 200 20',
    pts: [
      { x: 4, y: 13 },
      { x: 68, y: 7 },
      { x: 132, y: 13 },
      { x: 196, y: 7 },
    ] as Pt[],
    r: 2.25,
    labelDy: 0,
  },
}

/** Smooth trail through the nodes with horizontal tangents at every node. */
function trailPath(pts: Pt[]): string {
  const first = pts[0]
  if (!first) return ''
  let d = `M${first.x} ${first.y}`
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]
    const b = pts[i]
    if (!a || !b) continue
    const k = (b.x - a.x) * 0.45
    d += ` C${a.x + k} ${a.y} ${b.x - k} ${b.y} ${b.x} ${b.y}`
  }
  return d
}

// When the ease-out line head reaches each node (cubic ease-out over 1.2 s).
const NODE_DELAYS = [0, 0.16, 0.38, 0.9]
const LINE_EASE = [0.33, 1, 0.68, 1] as const
const DOT_DELAY = 0.45
const DOT_DURATION = 1.0
const CREDIT_DELAY = 1.42

export interface BrandTileProps {
  variant?: 'hero' | 'compact'
  /** wrap the tile in a single link (labelled with the full brand line) */
  href?: string
  className?: string
  /**
   * hide the credit row (e.g. when the page footer already carries it).
   * Default: shown on hero, hidden on compact (the shell footer carries the credits).
   */
  hideCredits?: boolean
}

export function BrandTile({ variant = 'hero', href, className, hideCredits }: BrandTileProps) {
  const noCredits = hideCredits ?? variant === 'compact'
  const t = useTranslations('common.brand')
  const reduce = useReducedMotion() ?? false
  const [run, setRun] = useState(0)
  const playingUntil = useRef(0)
  const g = GEOMETRY[variant]
  const d = trailPath(g.pts)
  const end = g.pts[g.pts.length - 1] ?? { x: 0, y: 0 }
  const start = g.pts[0] ?? { x: 0, y: 0 }

  const guideRef = useRef<SVGPathElement>(null)
  const cx = useMotionValue(start.x)
  const cy = useMotionValue(start.y)
  const dotOpacity = useMotionValue(0)

  const replay = useCallback(() => {
    if (reduce) return
    const now = Date.now()
    if (now < playingUntil.current) return
    setRun((r) => r + 1)
  }, [reduce])

  // Ember dot follows the true curve via getPointAtLength.
  useEffect(() => {
    const path = guideRef.current
    if (!path) return
    const len = path.getTotalLength()
    if (reduce) {
      cx.set(end.x)
      cy.set(end.y)
      dotOpacity.set(1)
      return
    }
    playingUntil.current = Date.now() + (CREDIT_DELAY + 0.5) * 1000
    cx.set(start.x)
    cy.set(start.y)
    dotOpacity.set(0)
    const controls = animate(0, 1, {
      delay: DOT_DELAY,
      duration: DOT_DURATION,
      ease: [0.65, 0, 0.35, 1],
      onUpdate: (v) => {
        const p = path.getPointAtLength(v * len)
        cx.set(p.x)
        cy.set(p.y)
        dotOpacity.set(Math.min(1, v * 8))
      },
    })
    return () => controls.stop()
  }, [run, reduce, cx, cy, dotOpacity, end.x, end.y, start.x, start.y])

  const labels = [t('trail.mine'), t('trail.melt'), t('trail.coil'), t('trail.passport')]
  const instant = reduce ? false : undefined
  const isHero = variant === 'hero'

  const trail = (
    <svg viewBox={g.viewBox} className="block h-auto w-full overflow-visible" fill="none" aria-hidden>
      <path ref={guideRef} d={d} stroke="none" />
      {/* resting track */}
      <path
        d={d}
        className="stroke-current"
        strokeOpacity={0.14}
        strokeWidth={isHero ? 1.25 : 1}
        strokeDasharray={isHero ? '2 4' : '1.5 3'}
        strokeLinecap="round"
      />
      <g key={run}>
        <motion.path
          d={d}
          className="stroke-accent"
          strokeWidth={isHero ? 1.75 : 1.35}
          strokeLinecap="round"
          initial={instant ?? { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1.2, ease: LINE_EASE }}
        />
        {g.pts.map((p, i) => {
          const last = i === g.pts.length - 1
          return (
            <motion.g
              key={i}
              initial={instant ?? { opacity: 0, scale: 0.4 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: NODE_DELAYS[i] ?? 0, duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
              style={{ transformOrigin: `${p.x}px ${p.y}px`, transformBox: 'view-box' }}
            >
              {last ? (
                <rect
                  x={p.x - g.r * 1.35}
                  y={p.y - g.r * 1.35}
                  width={g.r * 2.7}
                  height={g.r * 2.7}
                  rx={g.r * 0.6}
                  className="stroke-accent"
                  style={{ fill: 'var(--tile-bg, var(--canvas))' }}
                  strokeWidth={isHero ? 1.5 : 1.2}
                />
              ) : (
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={g.r}
                  className="stroke-accent"
                  style={{ fill: 'var(--tile-bg, var(--canvas))' }}
                  strokeWidth={isHero ? 1.5 : 1.2}
                />
              )}
              {isHero ? (
                <text
                  x={p.x}
                  y={p.y + g.labelDy}
                  textAnchor={i === 0 ? 'start' : last ? 'end' : 'middle'}
                  dx={i === 0 ? -g.r : last ? g.r * 1.35 : 0}
                  className="fill-current uppercase"
                  fillOpacity={0.62}
                  style={{
                    fontFamily: 'var(--font-sans-stack)',
                    fontSize: '10px',
                    letterSpacing: '0.08em',
                    fontWeight: 500,
                  }}
                >
                  {labels[i]}
                </text>
              ) : null}
            </motion.g>
          )
        })}
      </g>
      {/* ember dot */}
      <motion.circle cx={cx} cy={cy} r={isHero ? 3.25 : 2} className="fill-ember" style={{ opacity: dotOpacity }} />
      {/* settle ring on arrival */}
      {!reduce ? (
        <motion.circle
          key={`ring-${run}`}
          cx={end.x}
          cy={end.y}
          r={g.r * 2.2}
          className="stroke-ember"
          strokeWidth={1}
          initial={{ opacity: 0, scale: 0.5 }}
          animate={{ opacity: [0, 0.7, 0], scale: [0.5, 1, 1.5] }}
          transition={{ delay: DOT_DELAY + DOT_DURATION - 0.05, duration: 0.7, ease: 'easeOut' }}
          style={{ transformOrigin: `${end.x}px ${end.y}px`, transformBox: 'view-box' }}
        />
      ) : null}
    </svg>
  )

  const fade = (delay: number) => ({
    initial: instant ?? { opacity: 0, y: 4 },
    animate: { opacity: 1, y: 0 },
    transition: { delay, duration: 0.3, ease: [0.16, 1, 0.3, 1] as const },
  })

  const credits = noCredits ? null : isHero ? (
    <div key={`c-${run}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 text-label">
      <motion.span className="inline-flex items-center gap-2" {...fade(CREDIT_DELAY)}>
        <span className="opacity-60">{t('poweredBy')}</span>
        <AeiforoLogo className="h-5 opacity-90" />
      </motion.span>
      <motion.span className="inline-flex" aria-hidden {...fade(CREDIT_DELAY + 0.06)}>
        <span className="h-4 w-px bg-current opacity-20" />
      </motion.span>
      <motion.span className="inline-flex items-center gap-2" {...fade(CREDIT_DELAY + 0.12)}>
        <span className="opacity-60">{t('inPartnershipWith')}</span>
        <SmartEsgLogo className="h-5 opacity-90" />
      </motion.span>
    </div>
  ) : (
    <div key={`c-${run}`} className="flex items-center gap-2.5 text-subtle">
      <motion.span className="inline-flex" {...fade(CREDIT_DELAY)}>
        <span className="sr-only">{t('poweredBy')} </span>
        <AeiforoLogo className="h-3.5" />
      </motion.span>
      <motion.span className="inline-flex" aria-hidden {...fade(CREDIT_DELAY + 0.06)}>
        <span className="h-3 w-px bg-current opacity-30" />
      </motion.span>
      <motion.span className="inline-flex" {...fade(CREDIT_DELAY + 0.12)}>
        <span className="sr-only">{t('inPartnershipWith')} </span>
        <SmartEsgLogo className="h-3.5" />
      </motion.span>
    </div>
  )

  const body: ReactNode = isHero ? (
    <div className="flex flex-col gap-7">
      <div className="flex items-center gap-4">
        <FeMark size={60} />
        <Wordmark className="text-[44px]" />
      </div>
      {trail}
      {credits}
    </div>
  ) : (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2.5">
        <FeMark size={34} />
        <div className="flex min-w-0 flex-col gap-1.5">
          <Wordmark className="text-[21px]" />
          <div className="w-[112px] pl-px">{trail}</div>
        </div>
      </div>
      {credits}
    </div>
  )

  const shared = {
    onMouseEnter: replay,
    onFocus: replay,
    className: cn(
      'block text-fg outline-none',
      href && 'rounded-card focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring',
      className,
    ),
  }

  if (href) {
    return (
      <Link href={href} aria-label={t('tileLabel')} {...shared}>
        {body}
      </Link>
    )
  }
  return (
    <div role="group" aria-label={t('tileLabel')} {...shared}>
      {body}
    </div>
  )
}
