import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export interface StatProps {
  label: string
  value: ReactNode
  hint?: ReactNode
  trend?: 'up' | 'down' | null
  className?: string
}

export function Stat({ label, value, hint, trend, className }: StatProps) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <p className="text-label font-medium text-subtle">{label}</p>
      <p className="flex items-baseline gap-1.5 kpi text-fg">
        {value}
        {trend === 'up' ? <ArrowUpRight className="size-4 self-center text-success" aria-label="↑" /> : null}
        {trend === 'down' ? <ArrowDownRight className="size-4 self-center text-muted" aria-label="↓" /> : null}
      </p>
      {hint ? <p className="text-caption text-muted">{hint}</p> : null}
    </div>
  )
}
