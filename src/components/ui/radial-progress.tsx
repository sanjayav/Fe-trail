import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import type { Tone } from './badge'

const STROKE: Record<Tone, string> = {
  neutral: 'var(--subtle)',
  accent: 'var(--accent)',
  success: 'var(--success)',
  warning: 'var(--warning)',
  danger: 'var(--danger)',
  info: 'var(--info)',
}

export interface RadialProgressProps {
  value: number
  max?: number
  /** px (default 96) */
  size?: number
  /** ring thickness in px (default 8) */
  thickness?: number
  tone?: Tone
  /** centre content; defaults to the percentage */
  children?: ReactNode
  /** accessible name */
  label?: string
  className?: string
}

/**
 * Completion ring (Vanta / Rippling readiness pattern). Server-safe SVG with a
 * CSS draw-in transition; reduced motion shows it static.
 */
export function RadialProgress({
  value,
  max = 100,
  size = 96,
  thickness = 8,
  tone = 'accent',
  children,
  label,
  className,
}: RadialProgressProps) {
  const pct = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0
  const r = (size - thickness) / 2
  const c = 2 * Math.PI * r
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className={cn('relative inline-grid shrink-0 place-items-center', className)}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-2)" strokeWidth={thickness} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={STROKE[tone]}
          strokeWidth={thickness}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          className="[animation:fe-ring_1.1s_var(--ease-fe)_both] motion-reduce:[animation:none]"
          style={{
            ['--ring-c' as string]: `${c}px`,
            filter: `drop-shadow(0 0 6px color-mix(in oklab, ${STROKE[tone]} 35%, transparent))`,
          }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        {children ?? <span className="heading-md text-fg tabular-nums">{Math.round(pct * 100)}%</span>}
      </div>
    </div>
  )
}
