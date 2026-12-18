/**
 * Server-rendered line chart. The SVG stretches to the container for the
 * strokes; axis labels are HTML positioned in percent so text never
 * distorts. Baseline is zero when every value is non-negative (honest
 * scale), ticks use 1/2/5 steps, and an all-empty series renders an
 * empty state instead of a meaningless axis.
 */

interface Series {
  label: string
  values: (number | null)[]
  color: string
  unit?: string
  formatter?: (v: number) => string
  dashed?: boolean
}

interface Props {
  labels: string[]
  series: Series[]
  height?: number
  ariaLabel?: string
  emptyLabel?: string
}

function niceStep(range: number, ticks: number): number {
  const raw = range / ticks
  const mag = 10 ** Math.floor(Math.log10(raw))
  const norm = raw / mag
  const step = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10
  return step * mag
}

function fmtTick(v: number, step: number): string {
  const decimals = step >= 1 ? 0 : Math.min(3, Math.ceil(-Math.log10(step)))
  const s = v.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
  return s === '-0' ? '0' : s
}

export function LineChart({
  labels,
  series,
  height = 200,
  ariaLabel,
  emptyLabel = 'No data in this period',
}: Props) {
  const W = 1000
  const H = 100
  const values = series.flatMap((s) => s.values.filter((v): v is number => v != null))
  const hasSignal = values.some((v) => v !== 0)

  if (!hasSignal) {
    return (
      <div
        className="grid place-items-center rounded-[var(--radius-md)] border border-dashed border-[var(--surface-border)] text-[13px] text-[var(--fg-subtle)]"
        style={{ height }}
        role="img"
        aria-label={`${ariaLabel ?? 'Chart'}: ${emptyLabel}`}
      >
        {emptyLabel}
      </div>
    )
  }

  const dataMin = Math.min(...values)
  const dataMax = Math.max(...values)
  const lo0 = dataMin >= 0 ? 0 : dataMin
  const step = niceStep(Math.max(dataMax - lo0, Math.abs(dataMax) * 0.1 || 1), 4)
  const lo = Math.floor(lo0 / step) * step
  const hi = Math.ceil(dataMax / step) * step || step
  const ticks: number[] = []
  for (let t = lo; t <= hi + step / 2; t += step) ticks.push(t)

  const n = labels.length
  const xPct = (i: number) => (n > 1 ? (i / (n - 1)) * 100 : 50)
  const yPct = (v: number) => 100 - ((v - lo) / (hi - lo)) * 100

  const every = Math.max(1, Math.ceil(n / 6))
  const xLabelIdx = labels
    .map((_, i) => i)
    .filter((i) => i % every === 0 && n - 1 - i >= every / 2)
  if (n > 0) xLabelIdx.push(n - 1)

  return (
    <div className="flex gap-2" role="img" aria-label={ariaLabel}>
      {/* Y labels */}
      <div className="relative w-10 shrink-0" style={{ height }}>
        {ticks.map((t) => (
          <span
            key={t}
            className="tabular absolute right-0 -translate-y-1/2 text-[11px] text-[var(--fg-subtle)]"
            style={{ top: `${yPct(t)}%` }}
          >
            {fmtTick(t, step)}
          </span>
        ))}
      </div>

      <div className="min-w-0 flex-1">
        <div className="relative" style={{ height }}>
          <svg
            viewBox={`0 0 ${W} ${H}`}
            preserveAspectRatio="none"
            width="100%"
            height="100%"
            className="absolute inset-0 overflow-visible"
            aria-hidden
          >
            {ticks.map((t, i) => (
              <line
                key={t}
                x1={0}
                x2={W}
                y1={(yPct(t) / 100) * H}
                y2={(yPct(t) / 100) * H}
                stroke={i === 0 ? 'var(--surface-border-strong)' : 'var(--surface-divider)'}
                strokeWidth="1"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {series.map((s, si) => {
              const pts = s.values
                .map((v, i) => (v == null ? null : [(xPct(i) / 100) * W, (yPct(v) / 100) * H]))
                .filter((p): p is number[] => p != null)
              if (pts.length === 0) return null
              const line = pts.map((p) => p.join(',')).join(' ')
              const first = pts[0]!
              const last = pts[pts.length - 1]!
              return (
                <g key={si}>
                  {si === 0 && !s.dashed && pts.length > 1 ? (
                    <polygon
                      points={`${first[0]},${H} ${line} ${last[0]},${H}`}
                      fill={s.color}
                      opacity="0.1"
                    />
                  ) : null}
                  <polyline
                    points={line}
                    stroke={s.color}
                    strokeWidth="1.75"
                    fill="none"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    strokeDasharray={s.dashed ? '4 4' : undefined}
                    vectorEffect="non-scaling-stroke"
                  />
                </g>
              )
            })}
          </svg>
          {/* Point markers as HTML so they stay round at any aspect ratio */}
          {series.map((s, si) =>
            s.dashed
              ? null
              : s.values.map((v, i) =>
                  v == null ? null : (
                    <span
                      key={`${si}-${i}`}
                      className="absolute h-[7px] w-[7px] -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-[var(--surface-raised)]"
                      style={{ left: `${xPct(i)}%`, top: `${yPct(v)}%`, background: s.color }}
                      title={`${labels[i] ?? ''} · ${s.formatter ? s.formatter(v) : v.toLocaleString()}${s.unit ? ` ${s.unit}` : ''}`}
                    />
                  ),
                ),
          )}
        </div>
        <div className="relative mt-2 h-4">
          {xLabelIdx.map((i) => (
            <span
              key={i}
              className="tabular absolute -translate-x-1/2 whitespace-nowrap text-[11px] text-[var(--fg-subtle)]"
              style={{ left: `${xPct(i)}%` }}
            >
              {labels[i]}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
