import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export interface PageHeaderProps {
  eyebrow?: string
  title: string
  description?: string
  actions?: ReactNode
  back?: { href: string; label: string }
  /** extra content under the description (badges, meta row) */
  meta?: ReactNode
  className?: string
  /** data-tour anchor for guided tours (GUIDE) */
  tourId?: string
  /** big serif display title (dashboard greeting, hero pages) instead of the sans page title */
  display?: boolean
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  back,
  meta,
  className,
  tourId,
  display = false,
}: PageHeaderProps) {
  return (
    <header className={cn('mb-8 flex flex-col gap-4', className)} data-tour={tourId}>
      {back ? (
        <Link
          href={back.href}
          className="inline-flex w-fit items-center gap-1.5 rounded-control text-caption text-muted transition-colors hover:text-fg"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          {back.label}
        </Link>
      ) : null}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="max-w-3xl min-w-0">
          {eyebrow ? <p className="mb-2.5 eyebrow">{eyebrow}</p> : null}
          <h1 className={cn('text-balance text-fg', display ? 'display-md sm:display-lg' : 'page-title')}>{title}</h1>
          {description ? (
            <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-pretty text-muted">{description}</p>
          ) : null}
          {meta ? <div className="mt-3 flex flex-wrap items-center gap-2">{meta}</div> : null}
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </header>
  )
}
