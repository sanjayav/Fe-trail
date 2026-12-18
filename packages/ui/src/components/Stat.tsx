import type { ReactNode } from 'react'
import { cn } from '../cn'

export interface StatProps {
  label: string
  value: ReactNode
  unit?: string
  context?: string
  trend?: { direction: 'up' | 'down' | 'flat'; label: string }
  className?: string
}

const TREND_GLYPH = { up: '↑', down: '↓', flat: '→' } as const

export function Stat({ label, value, unit, context, trend, className }: StatProps) {
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <div className="text-[12px] font-medium text-[var(--fg-subtle)]">{label}</div>
      <div className="flex items-baseline gap-2">
        <span className="tabular font-[family-name:var(--font-display)] text-[28px] font-semibold leading-none tracking-[-0.025em] text-[var(--fg-default)]">
          {value}
        </span>
        {unit && <span className="text-[13px] font-medium text-[var(--fg-subtle)]">{unit}</span>}
      </div>
      {(context || trend) && (
        <div className="flex items-center gap-2 text-[12px] text-[var(--fg-subtle)]">
          {trend && (
            <span
              className={cn(
                'inline-flex items-center gap-0.5 font-medium',
                trend.direction === 'up' && 'text-[var(--status-success-fg,var(--color-green))]',
                trend.direction === 'down' && 'text-[var(--status-danger-fg,var(--color-red))]',
              )}
            >
              {TREND_GLYPH[trend.direction]} {trend.label}
            </span>
          )}
          {context && <span>{context}</span>}
        </div>
      )}
    </div>
  )
}
