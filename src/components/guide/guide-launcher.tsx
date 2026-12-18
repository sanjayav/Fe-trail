'use client'

import { CircleHelp } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { cn } from '@/lib/cn'
import { GuideHost } from './guide-host'
import { openGuide, useGuide } from './store'

/** Top-bar "?" button that opens the Fe Trail Guide panel. Zero props. */
export function GuideLauncher({ className }: { className?: string }) {
  const t = useTranslations('guide.launcher')
  const open = useGuide((s) => s.panelOpen)
  const touring = useGuide((s) => s.tour !== null)
  return (
    <>
      <button
        type="button"
        data-tour="topbar-help"
        onClick={() => openGuide()}
        aria-label={t('label')}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={t('title')}
        className={cn(
          'relative grid size-8 place-items-center rounded-control text-muted transition-colors hover:bg-surface-2 hover:text-fg',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
          open && 'bg-surface-2 text-fg',
          className,
        )}
      >
        <CircleHelp className="size-[18px]" aria-hidden />
        {touring ? (
          <span className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-accent ring-2 ring-canvas" aria-hidden />
        ) : null}
      </button>
      <GuideHost />
    </>
  )
}
