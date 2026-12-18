import Link from 'next/link'
import type { ReactNode } from 'react'
import { useFormatter, useTranslations } from 'next-intl'
import {
  Activity,
  BadgeCheck,
  Building2,
  Clock,
  Factory,
  Handshake,
  Hourglass,
  Inbox,
  LogIn,
  Mail,
  Package,
  Sparkles,
  type LucideIcon,
} from 'lucide-react'
import { Badge } from '@/components/ui'
import { cn } from '@/lib/cn'
import { pick } from '@/lib/i18n-text'
import type { AdminScope } from '@/server/services/admin'

const DAY = 24 * 60 * 60 * 1000

/** Subtle banner shown to SmartESG partner staff on every admin page. */
export function PartnerBanner({ scope }: { scope: AdminScope }) {
  const t = useTranslations('admin.partner')
  if (!scope.partner) return null
  return (
    <div
      role="note"
      className="mb-6 flex items-center gap-2.5 rounded-control border border-info/20 bg-info-soft px-3.5 py-2 text-caption text-info"
    >
      <Handshake className="size-4 shrink-0" aria-hidden />
      <span className="font-medium">{t('banner')}</span>
      <span className="hidden text-info/80 sm:inline">· {t('hint')}</span>
    </div>
  )
}

/** Plan / days-left badge for a tenant. */
export function TrialBadge({ plan, trialEndsAt, now }: { plan: string; trialEndsAt: Date | null; now: number }) {
  const t = useTranslations('admin')
  if (plan === 'full') {
    return (
      <Badge tone="success" icon={BadgeCheck}>
        {t('plan.full')}
      </Badge>
    )
  }
  if (!trialEndsAt) {
    return (
      <Badge tone="neutral" icon={Hourglass}>
        {t('common.noEnd')}
      </Badge>
    )
  }
  const days = Math.ceil((trialEndsAt.getTime() - now) / DAY)
  if (days <= 0) {
    return (
      <Badge tone="danger" icon={Clock}>
        {t('common.expired')}
      </Badge>
    )
  }
  return (
    <Badge tone={days <= 14 ? 'warning' : 'neutral'} icon={Hourglass}>
      {t('common.daysLeft', { count: days })}
    </Badge>
  )
}

export function PartnerBadge({ partner }: { partner: string | null }) {
  const t = useTranslations('admin.common')
  if (!partner) return <span className="text-caption text-subtle">{t('direct')}</span>
  return (
    <Badge tone="info" icon={Handshake}>
      {partner === 'smartesg' ? 'SmartESG' : partner}
    </Badge>
  )
}

// ─── Activity ────────────────────────────────────────────────────────────────
const EVENT_ICONS: [prefix: string, icon: LucideIcon][] = [
  ['lead', Inbox],
  ['tenant', Building2],
  ['plan', Sparkles],
  ['invitation', Mail],
  ['login', LogIn],
  ['user', LogIn],
  ['passport', BadgeCheck],
  ['supplier', Factory],
  ['product', Package],
]
function eventIcon(type: string): LucideIcon {
  return EVENT_ICONS.find(([p]) => type.startsWith(p))?.[1] ?? Activity
}

function humanize(s: string): string {
  const x = s.replace(/[._-]+/g, ' ').trim()
  return x.charAt(0).toUpperCase() + x.slice(1)
}

/** Translated label for a platform event type (dotted or underscored). */
export function useEventLabel() {
  const t = useTranslations('admin.events')
  return (type: string) => {
    const key = type.replace(/[.]/g, '_')
    return t.has(key) ? t(key) : humanize(type)
  }
}

export interface FeedItem {
  id: number
  type: string
  summary: string
  createdAt: Date
  tenantId?: string | null
  tenantName?: string | null
  tenantNameZh?: string | null
  actorName?: string | null
}

export function ActivityFeed({
  items,
  now,
  locale,
  showTenant = true,
  dense = false,
}: {
  items: FeedItem[]
  now: number
  locale: string
  showTenant?: boolean
  dense?: boolean
}) {
  const format = useFormatter()
  const t = useTranslations('admin.activity')
  const label = useEventLabel()
  return (
    <ol className="flex flex-col">
      {items.map((e, i) => {
        const Icon = eventIcon(e.type)
        const tenant = e.tenantName ? pick(locale, e.tenantName, e.tenantNameZh) : null
        return (
          <li
            key={e.id}
            className={cn('relative flex gap-3', dense ? 'pb-3.5' : 'pb-5', i === items.length - 1 && 'pb-0')}
          >
            {i < items.length - 1 ? (
              <span className="absolute top-8 bottom-1 left-[13px] w-px bg-border" aria-hidden />
            ) : null}
            <span className="relative grid size-7 shrink-0 place-items-center rounded-full border border-border bg-surface text-muted">
              <Icon className="size-3.5" strokeWidth={2} aria-hidden />
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5 pt-0.5">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="text-sm font-medium text-fg">{label(e.type)}</span>
                {showTenant && tenant && e.tenantId ? (
                  <Link
                    href={`/admin/tenants/${e.tenantId}`}
                    className="text-caption text-muted hover:text-fg hover:underline"
                  >
                    {tenant}
                  </Link>
                ) : null}
                <time
                  dateTime={e.createdAt.toISOString()}
                  title={format.dateTime(e.createdAt, { dateStyle: 'medium', timeStyle: 'short' })}
                  className="ml-auto shrink-0 text-label text-subtle tabular-nums"
                >
                  {format.relativeTime(e.createdAt, now)}
                </time>
              </div>
              <p className="truncate text-caption text-muted">
                {e.summary}
                {e.actorName ? <span className="text-subtle"> · {t('by', { name: e.actorName })}</span> : null}
              </p>
            </div>
          </li>
        )
      })}
    </ol>
  )
}

// ─── Sparkline (pure SVG, no JS) ─────────────────────────────────────────────
export function LeadSparkline({
  series,
  label,
  startLabel,
  endLabel,
}: {
  series: { day: string; n: number }[]
  label: string
  startLabel: string
  endLabel: string
}) {
  const max = Math.max(1, ...series.map((s) => s.n))
  const W = 300
  const H = 72
  const gap = 2
  const bw = (W - gap * (series.length - 1)) / Math.max(1, series.length)
  return (
    <figure className="flex flex-col gap-2">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={label} className="h-20 w-full">
        <line
          x1="0"
          x2={W}
          y1={H - 0.5}
          y2={H - 0.5}
          className="stroke-border"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />
        {series.map((s, i) => {
          const h = s.n === 0 ? 1.5 : Math.max(4, (s.n / max) * (H - 6))
          const recent = i >= series.length - 7
          return (
            <rect
              key={s.day}
              x={i * (bw + gap)}
              y={H - h}
              width={bw}
              height={h}
              rx={1.5}
              className={cn('fill-current', s.n === 0 ? 'text-border' : recent ? 'text-fg/80' : 'text-subtle/60')}
            >
              <title>{`${s.day}: ${s.n}`}</title>
            </rect>
          )
        })}
      </svg>
      <figcaption className="flex justify-between text-label text-subtle">
        <span>{startLabel}</span>
        <span>{endLabel}</span>
      </figcaption>
    </figure>
  )
}

/** Small key/value list used on detail pages. */
export function DefinitionList({
  items,
  className,
}: {
  items: { label: string; value: ReactNode }[]
  className?: string
}) {
  return (
    <dl className={cn('grid gap-x-6 gap-y-3.5 sm:grid-cols-[minmax(0,160px)_minmax(0,1fr)]', className)}>
      {items.map((it) => (
        <div key={it.label} className="contents">
          <dt className="text-caption text-subtle">{it.label}</dt>
          <dd className="min-w-0 text-sm break-words text-fg">{it.value}</dd>
        </div>
      ))}
    </dl>
  )
}
