'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { useTransition } from 'react'
import type { AppLocale } from '@/i18n/config'
import { cn } from '@/lib/cn'
import { setLocaleAction } from '@/server/auth/actions'

const OPTIONS: { value: AppLocale; label: string; lang: string }[] = [
  { value: 'en', label: 'EN', lang: 'en' },
  { value: 'zh-CN', label: '中文', lang: 'zh-CN' },
]

/** EN | 中文 segmented switch. Persists via CORE's setLocaleAction (cookie + users.locale), then refreshes. */
export function LocaleSwitch({ className }: { className?: string }) {
  const t = useTranslations('shell.locale')
  const locale = useLocale()
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  const choose = (value: AppLocale) => {
    if (value === locale || pending) return
    startTransition(async () => {
      await setLocaleAction(value)
      router.refresh()
    })
  }

  return (
    <div
      role="group"
      aria-label={t('label')}
      aria-busy={pending || undefined}
      className={cn(
        'inline-flex h-8 items-center rounded-control border border-border bg-surface-2/70 p-0.5 text-label font-medium',
        pending && 'opacity-70',
        className,
      )}
    >
      {OPTIONS.map((o) => {
        const active = o.value === locale
        return (
          <button
            key={o.value}
            type="button"
            lang={o.lang}
            aria-pressed={active}
            onClick={() => choose(o.value)}
            className={cn(
              'h-full min-w-9 rounded-[6px] px-2 transition-[background-color,color,box-shadow] duration-150',
              active ? 'bg-surface text-fg shadow-sm ring-1 ring-border' : 'text-subtle hover:text-fg',
            )}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
