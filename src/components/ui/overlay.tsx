'use client'

import { X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useTranslations } from 'next-intl'
import { useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/lib/cn'
import { useFocusTrap, useMounted } from './use-focus-trap'

export interface OverlayProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: ReactNode
  description?: ReactNode
  children?: ReactNode
  footer?: ReactNode
  /** width: sm 400 · md 480 (default) · lg 640 */
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

const spring = { type: 'spring', stiffness: 400, damping: 40 } as const

const sheetWidth = { sm: 'max-w-[400px]', md: 'max-w-[480px]', lg: 'max-w-[640px]' }
const dialogWidth = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl' }

function Panel({
  kind,
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  size = 'md',
  className,
}: OverlayProps & { kind: 'sheet' | 'dialog' }) {
  const t = useTranslations('common.actions')
  const mounted = useMounted()
  const ref = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const descId = useId()
  useFocusTrap(ref, open, () => onOpenChange(false))

  if (!mounted) return null

  const isSheet = kind === 'sheet'
  return createPortal(
    <AnimatePresence>
      {open ? (
        <div className={cn('fixed inset-0 z-50 flex', isSheet ? 'justify-end' : 'items-center justify-center p-4')}>
          <motion.div
            className="absolute inset-0 bg-overlay backdrop-blur-[6px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => onOpenChange(false)}
            aria-hidden
          />
          <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={description ? descId : undefined}
            tabIndex={-1}
            className={cn(
              'relative flex w-full flex-col border-border bg-surface shadow-xl outline-none',
              isSheet
                ? cn('h-full border-l', sheetWidth[size])
                : cn(
                    'max-h-[min(88dvh,760px)] rounded-[14px] border shadow-[var(--highlight),var(--elev-xl)]',
                    dialogWidth[size],
                  ),
              className,
            )}
            initial={isSheet ? { x: '100%' } : { opacity: 0, scale: 0.98, y: 6 }}
            animate={isSheet ? { x: 0 } : { opacity: 1, scale: 1, y: 0 }}
            exit={isSheet ? { x: '100%' } : { opacity: 0, scale: 0.98, y: 6 }}
            transition={spring}
          >
            <header className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
              <div className="min-w-0">
                <h2 id={titleId} className="heading-md text-fg">
                  {title}
                </h2>
                {description ? (
                  <p id={descId} className="mt-1 text-caption text-muted">
                    {description}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="-mr-1.5 grid size-8 shrink-0 place-items-center rounded-control text-subtle transition-colors hover:bg-surface-2 hover:text-fg"
                aria-label={t('close')}
              >
                <X className="size-4" aria-hidden />
              </button>
            </header>
            <div className="flex-1 overflow-y-auto px-5 py-5">{children}</div>
            {footer ? (
              <footer className="flex items-center justify-end gap-2 border-t border-border bg-surface-2/50 px-5 py-3">
                {footer}
              </footer>
            ) : null}
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}

/** Right-side drawer (spring 400/40), focus-trapped, Esc to close. */
export function Sheet(props: OverlayProps) {
  return <Panel kind="sheet" {...props} />
}

/** Centred modal (spring 400/40), focus-trapped, Esc to close. */
export function Dialog(props: OverlayProps) {
  return <Panel kind="dialog" {...props} />
}
