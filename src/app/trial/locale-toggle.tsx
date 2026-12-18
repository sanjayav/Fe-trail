'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { setLocaleAction } from '@/server/auth/actions'
import { cn } from '@/lib/cn'

const OPTIONS = [
  { value: 'en', label: 'EN' },
  { value: 'zh-CN', label: '中文' },
] as const

/** EN | 中文 segmented switch for the public trial page. */
export function LocaleToggle({ className }: { className?: string }) {
  const t = useTranslations('trial.locale')
  const locale = useLocale()
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  return (
    <div
      role="group"
      aria-label={t('label')}
      aria-busy={pending || undefined}
      className={cn('inline-flex rounded-full border border-border bg-surface/70 p-0.5 text-label', className)}
    >
      {OPTIONS.map((o) => (
        <button
          key={o.value}
          type="button"
          lang={o.value}
          aria-pressed={locale === o.value}
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              await setLocaleAction(o.value)
              router.refresh()
            })
          }
          className={cn(
            'h-6 rounded-full px-2.5 font-medium transition-colors duration-150',
            locale === o.value ? 'bg-fg text-canvas' : 'text-muted hover:text-fg',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
