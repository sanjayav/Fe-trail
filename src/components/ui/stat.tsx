import { ArrowDownRight, ArrowUpRight, Minus, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import type { Tone } from './badge'
import { Sparkline } from './sparkline'

export interface StatProps {
  label: string
  value: ReactNode
  hint?: ReactNode
  trend?: 'up' | 'down' | null
  /** optional series drawn under the value */
  sparkline?: number[]
  sparklineTone?: Tone
  /** change vs the previous period, e.g. 12 (→ "+12%") or a preformatted string */
  delta?: number | string | null
  /** for metrics where down is good (e.g. emissions) */
  deltaInverted?: boolean
  /** small icon tile beside the label */
  icon?: LucideIcon
  className?: string
}

function DeltaPill({ delta, inverted }: { delta: number | string; inverted?: boolean }) {
  const n = typeof delta === 'number' ? delta : Number.parseFloat(delta)
  const dir = !Number.isFinite(n) || n === 0 ? 0 : n > 0 ? 1 : -1
  const good = inverted ? dir < 0 : dir > 0
  const text = typeof delta === 'number' ? `${delta > 0 ? '+' : ''}${delta}%` : delta
  const Icon = dir > 0 ? ArrowUpRight : dir < 0 ? ArrowDownRight : Minus
  return (
    <span
      className={cn(
        'inline-flex h-5 items-center gap-0.5 rounded-full px-1.5 text-[11.5px] font-medium tabular-nums',
        dir === 0 ? 'bg-surface-2 text-subtle' : good ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger',
      )}
    >
      <Icon className="size-3" strokeWidth={2.5} aria-hidden />
      {text}
    </span>
  )
}

export function Stat({
  label,
  value,
  hint,
  trend,
  sparkline,
  sparklineTone = 'accent',
  delta,
  deltaInverted,
  icon: Icon,
  className,
}: StatProps) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <div className="flex items-center justify-between gap-2">
        <p className="flex min-w-0 items-center gap-2 text-label font-medium text-muted">
          {Icon ? (
            <span className="grid size-6 shrink-0 place-items-center rounded-[7px] bg-surface-2 text-subtle ring-1 ring-border ring-inset">
              <Icon className="size-3.5" strokeWidth={2} aria-hidden />
            </span>
          ) : null}
          <span className="truncate">{label}</span>
        </p>
        {delta !== undefined && delta !== null ? <DeltaPill delta={delta} inverted={deltaInverted} /> : null}
      </div>
      <p className="flex items-baseline gap-1.5 kpi text-fg">
        {value}
        {trend === 'up' ? <ArrowUpRight className="size-4 self-center text-success" aria-label="↑" /> : null}
        {trend === 'down' ? <ArrowDownRight className="size-4 self-center text-muted" aria-label="↓" /> : null}
      </p>
      {sparkline && sparkline.length > 1 ? <Sparkline data={sparkline} tone={sparklineTone} className="mt-1" /> : null}
      {hint ? <p className="text-caption text-muted">{hint}</p> : null}
    </div>
  )
}
