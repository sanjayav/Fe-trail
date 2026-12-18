'use client'

import { Landmark, Network, ScanLine } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useTranslations } from 'next-intl'
import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/misc'
import { useFocusTrap } from '@/components/ui/use-focus-trap'
import { STORAGE, readJson, startTour, useGuide, writeJson } from './store'
import type { GuideContext } from './use-guide-context'

/**
 * First-visit nudge: "Take the 2-minute tour?" — once per user per workspace.
 * Waits until no other modal (e.g. the sample-data prompt) is open.
 */
export function WelcomeModal({ ctx }: { ctx: GuideContext | null }) {
  const t = useTranslations('guide.welcome')
  const tourActive = useGuide((s) => s.tour !== null)
  const hydrated = useGuide((s) => s.hydrated)
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const descId = useId()

  const storageKey = ctx ? STORAGE.welcome(ctx.tenantId, ctx.userId) : null
  const tourId = ctx?.surface === 'portal' ? 'supplierWelcome' : 'welcome'

  useEffect(() => {
    if (!storageKey || !hydrated || tourActive) return
    if (readJson(storageKey)) return
    let tries = 0
    let timer = 0
    const attempt = () => {
      tries += 1
      const busy = document.querySelector('[aria-modal="true"], [data-guide-tour]')
      if (!busy) setOpen(true)
      else if (tries < 40) timer = window.setTimeout(attempt, 1500)
    }
    timer = window.setTimeout(attempt, 900)
    return () => window.clearTimeout(timer)
  }, [storageKey, hydrated, tourActive])

  const dismiss = () => {
    if (storageKey) writeJson(storageKey, { seenAt: Date.now() })
    setOpen(false)
  }
  const start = () => {
    dismiss()
    startTour(tourId)
  }
  useFocusTrap(ref, open, dismiss)

  if (typeof document === 'undefined') return null
  return createPortal(
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-[75] flex items-center justify-center p-4">
          <motion.div
            className="absolute inset-0 bg-overlay backdrop-blur-[3px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={dismiss}
            aria-hidden
          />
          <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={descId}
            tabIndex={-1}
            className="relative w-full max-w-[520px] overflow-hidden rounded-[16px] border border-border bg-surface shadow-lg outline-none"
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 6 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
          >
            <Illustration labels={{ heat: t('illus.heat'), slab: t('illus.slab'), coil: t('illus.coil') }} />
            <div className="px-6 pt-5 pb-2">
              <p className="eyebrow !text-accent">{t('eyebrow')}</p>
              <h2 id={titleId} className="mt-2 heading-lg text-balance text-fg">
                {t('title')}
              </h2>
              <p id={descId} className="mt-2 text-[15px] leading-relaxed text-pretty text-muted">
                {t(ctx?.surface === 'portal' ? 'descriptionPortal' : 'description')}
              </p>
              <ul className="mt-5 grid gap-2.5 sm:grid-cols-3">
                {(ctx?.surface === 'portal'
                  ? ([
                      ['p1', ScanLine],
                      ['p2', Network],
                      ['p3', Landmark],
                    ] as const)
                  : ([
                      ['c1', ScanLine],
                      ['c2', Network],
                      ['c3', Landmark],
                    ] as const)
                ).map(([k, Icon], i) => (
                  <motion.li
                    key={k}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.25 + i * 0.07, duration: 0.3 }}
                    className="flex items-center gap-2.5 rounded-control border border-border bg-surface-2/60 px-3 py-2.5 text-caption text-fg sm:flex-col sm:items-start sm:gap-2"
                  >
                    <span className="grid size-7 shrink-0 place-items-center rounded-[7px] bg-accent-soft text-accent">
                      <Icon className="size-3.5" aria-hidden />
                    </span>
                    {t(`points.${k}`)}
                  </motion.li>
                ))}
              </ul>
            </div>
            <div className="flex flex-col-reverse gap-3 px-6 pt-4 pb-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="flex items-center gap-1.5 text-label text-subtle">
                {t('hintBefore')}
                <Kbd>?</Kbd>
                {t('hintAfter')}
              </p>
              <div className="flex items-center gap-2">
                <Button variant="ghost" onClick={dismiss}>
                  {t('later')}
                </Button>
                <Button onClick={start} data-autofocus>
                  {t('start')}
                </Button>
              </div>
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}

/** heat → slab → coil → passport, drawn in tokens only. */
function Illustration({ labels }: { labels: { heat: string; slab: string; coil: string } }) {
  const reduce = useReducedMotion()
  const draw = { duration: 1.4, ease: [0.16, 1, 0.3, 1] as const }
  return (
    <div className="relative h-[188px] overflow-hidden border-b border-border bg-sunken steel-texture" aria-hidden>
      <svg viewBox="0 0 520 188" className="absolute inset-0 size-full" preserveAspectRatio="xMidYMid slice">
        {/* route line */}
        <motion.path
          d="M78 118 C 130 118, 140 96, 190 96 S 262 118, 300 118 S 372 92, 420 92"
          fill="none"
          className="stroke-accent"
          strokeWidth={1.5}
          strokeDasharray="4 5"
          strokeLinecap="round"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 0.7 }}
          transition={{ ...draw, delay: 0.15 }}
        />

        {/* heat: ladle with molten steel */}
        <motion.g
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05, duration: 0.5 }}
        >
          <path
            d="M50 92 h56 l-7 46 a6 6 0 0 1 -6 5 h-30 a6 6 0 0 1 -6 -5 z"
            className="fill-surface stroke-strong"
            strokeWidth={1.25}
          />
          <ellipse cx="78" cy="92" rx="28" ry="6" className="fill-ember" opacity={0.9} />
          {reduce ? null : (
            <motion.ellipse
              cx="78"
              cy="92"
              rx="22"
              ry="4"
              className="fill-ember"
              animate={{ opacity: [0.35, 0.8, 0.35] }}
              transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
              style={{ filter: 'blur(3px)' }}
            />
          )}
          <text
            x="78"
            y="164"
            textAnchor="middle"
            className="fill-subtle font-mono"
            fontSize="9"
            letterSpacing="0.08em"
          >
            {labels.heat}
          </text>
        </motion.g>

        {/* slab */}
        <motion.g
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2, duration: 0.5 }}
        >
          <path d="M160 104 l34 -12 h40 l-34 12 z" className="fill-surface-2 stroke-strong" strokeWidth={1.25} />
          <path d="M160 104 h40 v14 h-40 z" className="fill-surface stroke-strong" strokeWidth={1.25} />
          <path d="M200 104 l34 -12 v14 l-34 12 z" className="fill-sunken stroke-strong" strokeWidth={1.25} />
          <text
            x="197"
            y="164"
            textAnchor="middle"
            className="fill-subtle font-mono"
            fontSize="9"
            letterSpacing="0.08em"
          >
            {labels.slab}
          </text>
        </motion.g>

        {/* coil */}
        <motion.g
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35, duration: 0.5 }}
        >
          <circle cx="300" cy="112" r="28" className="fill-surface stroke-strong" strokeWidth={1.25} />
          <circle cx="300" cy="112" r="21" fill="none" className="stroke-border" strokeWidth={1} />
          <circle cx="300" cy="112" r="14" fill="none" className="stroke-border" strokeWidth={1} />
          <circle cx="300" cy="112" r="7" className="fill-sunken stroke-strong" strokeWidth={1.25} />
          <text
            x="300"
            y="164"
            textAnchor="middle"
            className="fill-subtle font-mono"
            fontSize="9"
            letterSpacing="0.08em"
          >
            {labels.coil}
          </text>
        </motion.g>

        {/* passport card */}
        <motion.g
          initial={{ opacity: 0, y: 12, rotate: -4 }}
          animate={{ opacity: 1, y: 0, rotate: -4 }}
          transition={{ delay: 0.55, type: 'spring', stiffness: 260, damping: 22 }}
          style={{ transformOrigin: '420px 92px' }}
        >
          <rect
            x="378"
            y="38"
            width="86"
            height="112"
            rx="9"
            className="fill-surface stroke-strong"
            strokeWidth={1.25}
          />
          <rect x="378" y="38" width="86" height="22" rx="9" className="fill-accent" />
          <rect x="378" y="52" width="86" height="8" className="fill-accent" />
          <rect x="388" y="70" width="40" height="4" rx="2" className="fill-strong" />
          <rect x="388" y="80" width="28" height="4" rx="2" className="fill-border" />
          {/* QR */}
          {[0, 1, 2, 3, 4].flatMap((r) =>
            [0, 1, 2, 3, 4].map((c) =>
              (r * 7 + c * 3) % 4 !== 0 ? (
                <rect
                  key={`${r}-${c}`}
                  x={390 + c * 7}
                  y={96 + r * 7}
                  width="5.5"
                  height="5.5"
                  rx="1"
                  className="fill-fg"
                  opacity={0.78}
                />
              ) : null,
            ),
          )}
          <motion.g
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 1.1, type: 'spring', stiffness: 400, damping: 18 }}
            style={{ transformOrigin: '448px 132px' }}
          >
            <circle cx="448" cy="132" r="10" className="fill-success" />
            <path
              d="M443.5 132 l3 3 l5.5 -6"
              fill="none"
              className="stroke-surface"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </motion.g>
        </motion.g>

        {/* travelling spark */}
        {reduce ? null : (
          <motion.circle
            r="3"
            className="fill-accent"
            initial={{ offsetDistance: '0%', opacity: 0 }}
            animate={{ offsetDistance: '100%', opacity: [0, 1, 1, 0] }}
            transition={{ duration: 2.6, delay: 1.2, repeat: Infinity, repeatDelay: 1.4, ease: 'easeInOut' }}
            style={{ offsetPath: "path('M78 118 C 130 118, 140 96, 190 96 S 262 118, 300 118 S 372 92, 420 92')" }}
          />
        )}
      </svg>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-surface/70 to-transparent" />
    </div>
  )
}
