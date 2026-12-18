import { useId } from 'react'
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

export interface SparklineProps {
  data: number[]
  tone?: Tone
  /** px; the SVG scales to its container width */
  height?: number
  /** area fill under the line (default true) */
  area?: boolean
  /** dot on the last point (default true) */
  endDot?: boolean
  /** accessible summary, e.g. "Scans, last 30 days" — otherwise decorative */
  label?: string
  className?: string
}

/** Smooth path through points (Catmull-Rom → cubic Bézier, tension 0.5). */
function smooth(pts: [number, number][]): string {
  if (pts.length === 0) return ''
  const first = pts[0]
  if (!first) return ''
  let d = `M${first[0].toFixed(2)},${first[1].toFixed(2)}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[i + 2] ?? p2
    if (!p0 || !p1 || !p2 || !p3) continue
    const c1x = p1[0] + (p2[0] - p0[0]) / 6
    const c1y = p1[1] + (p2[1] - p0[1]) / 6
    const c2x = p2[0] - (p3[0] - p1[0]) / 6
    const c2y = p2[1] - (p3[1] - p1[1]) / 6
    d += ` C${c1x.toFixed(2)},${c1y.toFixed(2)} ${c2x.toFixed(2)},${c2y.toFixed(2)} ${p2[0].toFixed(2)},${p2[1].toFixed(2)}`
  }
  return d
}

/**
 * Tiny trend line (Mercury / Stripe KPI pattern). Pure SVG, server-safe, scales
 * to its container. A flat zero series renders as a quiet baseline.
 */
export function Sparkline({
  data,
  tone = 'accent',
  height = 36,
  area = true,
  endDot = true,
  label,
  className,
}: SparklineProps) {
  const id = useId().replace(/:/g, '')
  const W = 120
  const H = height
  const pad = 3
  const series = data.length === 1 ? [data[0] ?? 0, data[0] ?? 0] : data
  const max = Math.max(...series, 0)
  const min = Math.min(...series, 0)
  const span = max - min || 1
  const pts: [number, number][] = series.map((v, i) => [
    (i / Math.max(1, series.length - 1)) * W,
    H - pad - ((v - min) / span) * (H - pad * 2),
  ])
  const line = smooth(pts)
  const last = pts[pts.length - 1]
  const stroke = STROKE[tone]
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      className={cn('block w-full overflow-visible', className)}
      style={{ height: H }}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <defs>
        <linearGradient id={`spark-${id}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.22" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0" />
        </linearGradient>
      </defs>
      {area && line ? <path d={`${line} L${W},${H} L0,${H} Z`} fill={`url(#spark-${id})`} /> : null}
      {line ? (
        <path
          d={line}
          fill="none"
          stroke={stroke}
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      ) : null}
      {endDot && last ? (
        <circle cx={last[0]} cy={last[1]} r={2.5} fill={stroke} vectorEffect="non-scaling-stroke" />
      ) : null}
    </svg>
  )
}
