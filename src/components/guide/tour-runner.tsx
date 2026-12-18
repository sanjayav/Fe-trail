'use client'

import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/misc'
import { TOUR_BY_ID, type TourPlacement } from '@/domain/tours'
import { cn } from '@/lib/cn'
import { isAt, waitForAnchor } from './dom'
import { endTour, gotoStep, useGuide } from './store'
import { resolveStepRoute, type GuideContext } from './use-guide-context'

const CARD_W = 360
const GAP = 14
const PAD = 6
const MARGIN = 12

interface Rect {
  x: number
  y: number
  w: number
  h: number
}

const sameRect = (a: Rect | null, b: Rect | null) =>
  a === b || (!!a && !!b && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h)

/** Spotlight + step card for the active tour. Rendered once by the guide host. */
export function TourRunner({ ctx }: { ctx: GuideContext | null }) {
  const tour = useGuide((s) => s.tour)
  const hydrated = useGuide((s) => s.hydrated)
  const overlayOpen = useGuide((s) => s.paletteOpen || s.panelOpen)
  const router = useRouter()
  const t = useTranslations('guide')
  const reduce = useReducedMotion()

  const [target, setTarget] = useState<HTMLElement | null>(null)
  const [ready, setReady] = useState(false)
  const [rect, setRect] = useState<Rect | null>(null)

  const def = tour ? TOUR_BY_ID[tour.id] : null
  const step = def && tour ? def.steps[tour.step] : undefined
  const total = def?.steps.length ?? 0
  // the tour belongs to the other surface (e.g. resumed after switching perspective)
  const wrongSurface = !!def && !!ctx && def.surface !== ctx.surface

  useEffect(() => {
    if (hydrated && wrongSurface) endTour(false)
  }, [hydrated, wrongSurface])

  // ── Locate the step: navigate if needed, then wait for the anchor ─────────
  useEffect(() => {
    if (!tour || !step || !def || wrongSurface) return
    // wait for the guide context before resolving sample-based routes
    if (!ctx && (step.navKey || step.route?.includes('{'))) return
    const ac = new AbortController()
    setReady(false)
    setTarget(null)

    const route = resolveStepRoute(step, ctx)
    const move = (dir: 1 | -1) => {
      const next = tour.step + dir
      if (next < 0 || next >= def.steps.length) {
        if (next >= def.steps.length) endTour(true)
        else gotoStep(0, 1)
        return
      }
      gotoStep(next, dir)
    }
    if (route === 'skip') {
      move(tour.dir)
      return
    }
    const path = route === 'stay' ? undefined : route
    if (path && !isAt(path)) router.push(path)

    void waitForAnchor(step.anchor, { route: path, signal: ac.signal, timeout: 5000 }).then((el) => {
      if (ac.signal.aborted) return
      if (!el && step.optional) {
        move(tour.dir)
        return
      }
      if (el) el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: reduce ? 'auto' : 'smooth' })
      setTarget(el)
      setReady(true)
    })
    return () => ac.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-run per step, not per router/ctx identity
  }, [tour?.id, tour?.step, ctx === null, wrongSurface])

  // ── Track the anchor's box (scroll, resize, layout shifts) ────────────────
  useEffect(() => {
    if (!target) {
      setRect(null)
      return
    }
    let raf = 0
    let last: Rect | null = null
    const loop = () => {
      if (!target.isConnected) {
        setTarget(null)
        return
      }
      const r = target.getBoundingClientRect()
      const next = { x: r.left, y: r.top, w: r.width, h: r.height }
      if (!sameRect(last, next)) {
        last = next
        setRect(next)
      }
      raf = requestAnimationFrame(loop)
    }
    loop()
    return () => cancelAnimationFrame(raf)
  }, [target])

  const next = useCallback(() => {
    if (!tour) return
    if (tour.step + 1 >= total) {
      endTour(true)
      toast.success(t('tour.finished'))
    } else gotoStep(tour.step + 1, 1)
  }, [tour, total, t])
  const back = useCallback(() => {
    if (tour && tour.step > 0) gotoStep(tour.step - 1, -1)
  }, [tour])
  const skip = useCallback(() => endTour(false), [])

  // ── Keyboard: ← → Esc ─────────────────────────────────────────────────────
  useEffect(() => {
    if (!tour || !ready || overlayOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        next()
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        back()
      } else if (e.key === 'Escape') {
        e.preventDefault()
        skip()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [tour, ready, overlayOpen, next, back, skip])

  if (typeof document === 'undefined' || !tour || !def || !step || wrongSurface) return null

  const key = `tours.${def.id}.${step.id}`
  return createPortal(
    <div className="fixed inset-0 z-[70]" data-guide-tour="">
      <Spotlight rect={ready ? rect : null} visible={ready} />
      <AnimatePresence>
        {ready ? (
          <StepCard
            key={`${def.id}-${tour.step}`}
            rect={rect}
            placement={rect ? (step.placement ?? 'bottom') : 'center'}
            eyebrow={t('tour.eyebrow', { tour: t(`tours.${def.id}.title`), step: tour.step + 1, total })}
            title={t(`${key}.title`)}
            body={t(`${key}.body`)}
            index={tour.step}
            total={total}
            onNext={next}
            onBack={back}
            onSkip={skip}
            labels={{
              next: t('tour.next'),
              back: t('tour.back'),
              finish: t('tour.finish'),
              skip: t('tour.skip'),
              keys: t('tour.keys'),
            }}
          />
        ) : null}
      </AnimatePresence>
      {!ready ? (
        <div className="absolute inset-x-0 bottom-8 flex justify-center" aria-live="polite">
          <span className="flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 text-label text-muted shadow-md">
            <span className="size-1.5 animate-pulse rounded-full bg-accent" aria-hidden />
            {t('tour.loading')}
          </span>
        </div>
      ) : null}
    </div>,
    document.body,
  )
}

function Spotlight({ rect, visible }: { rect: Rect | null; visible: boolean }) {
  const maskId = `ft-spot-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const hole = rect
    ? { x: rect.x - PAD, y: rect.y - PAD, w: rect.w + PAD * 2, h: rect.h + PAD * 2 }
    : { x: 0, y: 0, w: 0, h: 0 }
  const spring = { type: 'spring', stiffness: 380, damping: 36 } as const
  return (
    <>
      <motion.svg
        className="absolute inset-0 size-full"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.2 }}
        aria-hidden
      >
        <defs>
          <mask id={maskId}>
            <rect width="100%" height="100%" fill="white" />
            {rect ? (
              <motion.rect
                initial={false}
                animate={{ x: hole.x, y: hole.y, width: hole.w, height: hole.h }}
                transition={spring}
                rx={10}
                fill="black"
              />
            ) : null}
          </mask>
        </defs>
        <rect width="100%" height="100%" mask={`url(#${maskId})`} style={{ fill: 'var(--overlay)' }} />
        {/* second pass: a deeper dim so the cut-out reads as a spotlight in both themes */}
        <rect width="100%" height="100%" mask={`url(#${maskId})`} style={{ fill: 'var(--overlay)' }} />
      </motion.svg>
      {rect && visible ? (
        <motion.div
          aria-hidden
          className="pointer-events-none absolute rounded-[10px] ring-2 ring-accent"
          style={{ boxShadow: '0 0 0 6px var(--accent-soft), 0 0 32px 4px var(--accent-soft)' }}
          initial={false}
          animate={{ left: hole.x, top: hole.y, width: hole.w, height: hole.h }}
          transition={spring}
        />
      ) : null}
    </>
  )
}

function StepCard({
  rect,
  placement,
  eyebrow,
  title,
  body,
  index,
  total,
  onNext,
  onBack,
  onSkip,
  labels,
}: {
  rect: Rect | null
  placement: TourPlacement
  eyebrow: string
  title: string
  body: string
  index: number
  total: number
  onNext: () => void
  onBack: () => void
  onSkip: () => void
  labels: { next: string; back: string; finish: string; skip: string; keys: string }
}) {
  const ref = useRef<HTMLDivElement>(null)
  const nextRef = useRef<HTMLButtonElement>(null)
  const titleId = useId()
  const bodyId = useId()
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)
  const last = index + 1 >= total

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const vw = window.innerWidth
    const vh = window.innerHeight
    const w = Math.min(CARD_W, vw - MARGIN * 2)
    const h = el.offsetHeight
    const clampX = (x: number) => Math.min(Math.max(MARGIN, x), vw - w - MARGIN)
    const clampY = (y: number) => Math.min(Math.max(MARGIN, y), vh - h - MARGIN)
    if (!rect || placement === 'center') {
      setPos({ left: (vw - w) / 2, top: Math.max(MARGIN, (vh - h) / 2) })
      return
    }
    const r = { left: rect.x - PAD, top: rect.y - PAD, right: rect.x + rect.w + PAD, bottom: rect.y + rect.h + PAD }
    const fits = {
      bottom: r.bottom + GAP + h <= vh - MARGIN,
      top: r.top - GAP - h >= MARGIN,
      right: r.right + GAP + w <= vw - MARGIN,
      left: r.left - GAP - w >= MARGIN,
    }
    const opposite = { bottom: 'top', top: 'bottom', right: 'left', left: 'right' } as const
    let p: 'top' | 'bottom' | 'left' | 'right' = placement
    if (!fits[p])
      p = fits[opposite[p]] ? opposite[p] : fits.bottom ? 'bottom' : fits.top ? 'top' : fits.right ? 'right' : 'left'
    const cx = rect.x + rect.w / 2 - w / 2
    const cy = rect.y + rect.h / 2 - h / 2
    const next =
      p === 'bottom'
        ? { left: clampX(cx), top: clampY(r.bottom + GAP) }
        : p === 'top'
          ? { left: clampX(cx), top: clampY(r.top - GAP - h) }
          : p === 'right'
            ? { left: clampX(r.right + GAP), top: clampY(cy) }
            : { left: clampX(r.left - GAP - w), top: clampY(cy) }
    setPos((prev) => (prev && prev.left === next.left && prev.top === next.top ? prev : next))
  }, [rect, placement])

  useEffect(() => {
    const id = requestAnimationFrame(() => nextRef.current?.focus({ preventScroll: true }))
    return () => cancelAnimationFrame(id)
  }, [])

  return (
    <motion.div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={bodyId}
      className="absolute overflow-hidden rounded-[14px] border border-border bg-surface shadow-lg"
      style={{ width: `min(${CARD_W}px, calc(100vw - ${MARGIN * 2}px))`, left: pos?.left ?? -9999, top: pos?.top ?? 0 }}
      initial={{ opacity: 0, scale: 0.97, y: 6 }}
      animate={{ opacity: pos ? 1 : 0, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.12 } }}
      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
    >
      <div className="h-0.5 bg-surface-2">
        <motion.div
          className="h-full bg-accent"
          initial={{ width: `${(index / total) * 100}%` }}
          animate={{ width: `${((index + 1) / total) * 100}%` }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        />
      </div>
      <div className="px-5 pt-4 pb-4">
        <div className="flex items-start justify-between gap-3">
          <p className="text-label font-medium text-accent">{eyebrow}</p>
          <button
            type="button"
            onClick={onSkip}
            aria-label={labels.skip}
            title={labels.skip}
            className="-mt-1 -mr-1.5 grid size-7 shrink-0 place-items-center rounded-control text-subtle transition-colors hover:bg-surface-2 hover:text-fg"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
        <h2 id={titleId} className="mt-1.5 heading-md text-balance text-fg">
          {title}
        </h2>
        <p id={bodyId} className="mt-1.5 text-caption text-pretty text-muted">
          {body}
        </p>

        <div className="mt-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1" aria-hidden>
            {Array.from({ length: total }, (_, i) => (
              <span
                key={i}
                className={cn(
                  'h-1.5 rounded-full transition-all duration-300',
                  i === index ? 'w-4 bg-accent' : i < index ? 'w-1.5 bg-accent/45' : 'w-1.5 bg-strong',
                )}
              />
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            {index > 0 ? (
              <Button variant="ghost" size="sm" onClick={onBack}>
                <ArrowLeft aria-hidden />
                {labels.back}
              </Button>
            ) : null}
            <Button ref={nextRef} size="sm" onClick={onNext}>
              {last ? labels.finish : labels.next}
              {last ? <Check aria-hidden /> : <ArrowRight aria-hidden />}
            </Button>
          </div>
        </div>
      </div>
      <div className="flex items-center gap-1.5 border-t border-border bg-surface-2/60 px-5 py-2 text-label text-subtle">
        <Kbd>←</Kbd>
        <Kbd>→</Kbd>
        <span className="ml-0.5">{labels.keys}</span>
        <span className="ml-auto flex items-center gap-1.5">
          <Kbd>Esc</Kbd>
          {labels.skip}
        </span>
      </div>
    </motion.div>
  )
}
