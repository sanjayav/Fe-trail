'use client'

import { Check, Copy } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/cn'

/** Identifier text (BPN, UPI, heat/coil no., hash, USCC) with an optional copy button. */
export function Mono({
  children,
  copy = false,
  className,
}: {
  children: ReactNode
  copy?: boolean
  className?: string
}) {
  const t = useTranslations('common.actions')
  const ref = useRef<HTMLSpanElement>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const id = setTimeout(() => setCopied(false), 1400)
    return () => clearTimeout(id)
  }, [copied])

  const onCopy = async () => {
    const text = ref.current?.textContent ?? ''
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      /* clipboard unavailable (insecure context) — no-op */
    }
  }

  return (
    <span className={cn('inline-flex max-w-full items-center gap-1 align-baseline', className)}>
      <span ref={ref} className="truncate font-mono text-[0.92em] tracking-normal text-fg tabular-nums">
        {children}
      </span>
      {copy ? (
        <button
          type="button"
          onClick={onCopy}
          className="grid size-5 shrink-0 place-items-center rounded-[5px] text-subtle transition-colors hover:bg-surface-2 hover:text-fg"
          aria-label={copied ? t('copied') : t('copy')}
          title={copied ? t('copied') : t('copy')}
        >
          {copied ? <Check className="size-3 text-success" aria-hidden /> : <Copy className="size-3" aria-hidden />}
        </button>
      ) : null}
      {copy ? (
        <span className="sr-only" aria-live="polite">
          {copied ? t('copied') : ''}
        </span>
      ) : null}
    </span>
  )
}
