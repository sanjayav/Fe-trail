import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { Clock, Database, FlaskConical } from 'lucide-react'
import { cn } from '@/lib/cn'
import { getSession } from '@/server/auth/session'

const DAY = 24 * 60 * 60 * 1000

export interface SandboxBannerProps {
  tenant: {
    kind: 'sandbox' | 'pilot' | 'customer' | string
    expiresAt: Date | string | null
    sampleDataLoadedAt: Date | string | null
  }
  className?: string
}

/**
 * Slim strip under the top bar of a self-serve demo workspace:
 * "Demo workspace · 23 days left · Sample data loaded — Clear | Workspace settings".
 * Renders nothing for pilots and customers. Server component (paints without JS).
 */
export async function SandboxBanner({ tenant, className }: SandboxBannerProps) {
  if (tenant.kind !== 'sandbox') return null
  const [t, session] = await Promise.all([getTranslations('sandbox.banner'), getSession()])
  const expiresAt = tenant.expiresAt ? new Date(tenant.expiresAt) : null
  const daysLeft = expiresAt ? Math.max(0, Math.ceil((expiresAt.getTime() - Date.now()) / DAY)) : null
  const expired = daysLeft === 0
  const hasSample = Boolean(tenant.sampleDataLoadedAt)
  // A persona ("view as") can't open the workspace settings; the perspective bar handles exit.
  const showActions = !session?.actingAs

  return (
    <div
      role="region"
      aria-label={t('label')}
      className={cn(
        'border-b text-label',
        expired ? 'border-warning/25 bg-warning-soft/70' : 'border-accent/15 bg-accent-soft/50',
        className,
      )}
    >
      <div className="mx-auto flex w-full max-w-[1280px] flex-wrap items-center gap-x-3 gap-y-1 px-4 py-1.5 sm:px-6 lg:px-10">
        <span className={cn('inline-flex items-center gap-1.5 font-medium', expired ? 'text-warning' : 'text-accent')}>
          <FlaskConical className="size-3.5" aria-hidden />
          {t('title')}
        </span>
        {daysLeft !== null ? (
          <span className="inline-flex items-center gap-1.5 text-muted tabular-nums">
            <span className="text-subtle" aria-hidden>
              ·
            </span>
            <Clock className="size-3.5 text-subtle" aria-hidden />
            {expired ? t('expired') : t('daysLeft', { days: daysLeft })}
          </span>
        ) : null}
        <span className="inline-flex items-center gap-1.5 text-muted">
          <span className="text-subtle" aria-hidden>
            ·
          </span>
          <Database className="size-3.5 text-subtle" aria-hidden />
          {hasSample ? t('sampleLoaded') : t('noSample')}
        </span>
        {showActions ? (
          <span className="ml-auto inline-flex items-center gap-2">
            <Link
              href="/console/workspace#sample-data"
              className="font-medium text-fg underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {expired ? t('upgradeOrDelete') : hasSample ? t('clear') : t('load')}
            </Link>
            <span className="h-3 w-px bg-border" aria-hidden />
            <Link
              href="/console/workspace"
              className="text-muted underline-offset-4 hover:text-fg hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {t('settings')}
            </Link>
          </span>
        ) : null}
      </div>
    </div>
  )
}
