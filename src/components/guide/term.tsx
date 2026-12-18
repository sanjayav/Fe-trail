'use client'

import { AnimatePresence, motion } from 'motion/react'
import { useLocale, useTranslations } from 'next-intl'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useMounted } from '@/components/ui/use-focus-trap'
import { GLOSSARY_BY_KEY } from '@/domain/glossary'
import { cn } from '@/lib/cn'
import { openGuide } from './store'

const W = 300

/**
 * Inline glossary term: dotted underline, definition popover on hover or focus.
 *   <Term k="heat">炉次</Term>   ·   <Term k="cbam" />  (renders the localised term)
 * Unknown keys render the children unchanged.
 */
export function Term({ k, children, className }: { k: string; children?: ReactNode; className?: string }) {
  const entry = GLOSSARY_BY_KEY[k]
  const locale = useLocale()
  const t = useTranslations('guide.term')
  const zh = locale === 'zh-CN'
  const mounted = useMounted()
  const id = useId()
  const ref = useRef<HTMLSpanElement>(null)
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ left: number; top: number; above: boolean } | null>(null)
  const hideTimer = useRef<number | null>(null)

  const show = useCallback(() => {
    if (hideTimer.current) window.clearTimeout(hideTimer.current)
    setOpen(true)
  }, [])
  const hide = useCallback((delay = 120) => {
    if (hideTimer.current) window.clearTimeout(hideTimer.current)
    hideTimer.current = window.setTimeout(() => setOpen(false), delay)
  }, [])

  useLayoutEffect(() => {
    if (!open || !ref.current) return
    const r = ref.current.getBoundingClientRect()
    const above = r.top > 200
    const left = Math.min(Math.max(12, r.left + r.width / 2 - W / 2), window.innerWidth - W - 12)
    setPos({ left, top: above ? r.top - 8 : r.bottom + 8, above })
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    const onScroll = () => setOpen(false)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', onScroll, { passive: true, capture: true })
    return () => {
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', onScroll, { capture: true })
    }
  }, [open])

  useEffect(
    () => () => {
      if (hideTimer.current) window.clearTimeout(hideTimer.current)
    },
    [],
  )

  if (!entry) return <>{children}</>
  const label = children ?? (zh ? entry.termZh : entry.term)

  return (
    <>
      <span
        ref={ref}
        tabIndex={0}
        aria-describedby={open ? id : undefined}
        onMouseEnter={show}
        onMouseLeave={() => hide()}
        onFocus={show}
        onBlur={() => hide(0)}
        className={cn(
          'cursor-help rounded-[3px] underline decoration-subtle/70 decoration-dotted decoration-1 underline-offset-[3px] transition-colors',
          'hover:decoration-accent focus-visible:decoration-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
          className,
        )}
      >
        {label}
      </span>
      {mounted
        ? createPortal(
            <AnimatePresence>
              {open && pos ? (
                <motion.div
                  id={id}
                  role="tooltip"
                  onMouseEnter={show}
                  onMouseLeave={() => hide()}
                  initial={{ opacity: 0, y: pos.above ? 4 : -4, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: pos.above ? 4 : -4, scale: 0.98 }}
                  transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                  style={{ left: pos.left, top: pos.top, width: W }}
                  className={cn(
                    'fixed z-[90] rounded-card border border-border bg-surface p-3.5 text-left shadow-lg',
                    pos.above && '-translate-y-full',
                  )}
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="heading-sm text-fg">{zh ? entry.termZh : entry.term}</p>
                    {entry.abbr ? (
                      <span className="rounded-[4px] bg-accent-soft px-1.5 py-px font-mono text-[11px] text-accent">
                        {entry.abbr}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-label text-subtle" lang={zh ? 'en' : 'zh-CN'}>
                    {zh ? entry.term : entry.termZh}
                  </p>
                  <p className="mt-2 text-caption text-muted">{zh ? entry.defZh : entry.def}</p>
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => {
                      setOpen(false)
                      openGuide('glossary', zh ? entry.termZh : entry.term)
                    }}
                    className="mt-2.5 text-label font-medium text-accent hover:underline"
                  >
                    {t('more')}
                  </button>
                </motion.div>
              ) : null}
            </AnimatePresence>,
            document.body,
          )
        : null}
    </>
  )
}
