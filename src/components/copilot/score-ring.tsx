import { cn } from '@/lib/cn'

/** Readiness ring (0–100). Pure SVG; the caller animates `value`. */
export function ScoreRing({
  value,
  size = 112,
  stroke = 8,
  label,
  className,
  glow = false,
}: {
  value: number
  size?: number
  stroke?: number
  label?: string
  className?: string
  glow?: boolean
}) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const v = Math.max(0, Math.min(100, value))
  const tone = v >= 85 ? 'var(--success)' : v >= 60 ? 'var(--accent)' : 'var(--danger)'
  return (
    <div
      className={cn('relative inline-grid shrink-0 place-items-center', className)}
      style={{ width: size, height: size }}
      role="img"
      aria-label={label ? `${label}: ${Math.round(v)}/100` : `${Math.round(v)}/100`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="color-mix(in oklab, var(--fg) 10%, transparent)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={tone}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v / 100)}
          style={glow ? { filter: `drop-shadow(0 0 6px color-mix(in oklab, ${tone} 70%, transparent))` } : undefined}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center">
        <div className="flex items-baseline gap-0.5 tabular-nums">
          <span className="text-[30px] leading-none font-medium tracking-tight text-fg">{Math.round(v)}</span>
          <span className="text-label text-subtle">/100</span>
        </div>
      </div>
    </div>
  )
}
