import { cn } from '@/lib/cn'

/**
 * Fe Trail monogram: iron as a periodic-table cell — 26 · Fe · 55.845.
 * Strokes and text use currentColor; the forge-ember tick is the only colour
 * (and the only place `ember` is allowed in the product).
 */
export function FeMark({
  size = 40,
  className,
  title,
}: {
  size?: number
  className?: string
  /** when set, the mark is announced as an image with this name; otherwise decorative */
  title?: string
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      className={cn('shrink-0', className)}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <rect
        x="1"
        y="1"
        width="38"
        height="38"
        rx="7.5"
        className="stroke-current"
        strokeOpacity="0.9"
        strokeWidth="1.25"
      />
      {/* atomic number */}
      <text
        x="6"
        y="10.6"
        className="fill-current"
        fillOpacity="0.7"
        style={{ fontFamily: 'var(--font-mono-stack)', fontSize: '6.4px', letterSpacing: '0.02em' }}
      >
        26
      </text>
      {/* forge ember */}
      <rect x="29.5" y="5.6" width="5" height="5" rx="1.25" className="fill-ember" />
      {/* symbol */}
      <text
        x="20"
        y="27.2"
        textAnchor="middle"
        className="fill-current"
        style={{ fontFamily: 'var(--font-serif-stack)', fontSize: '17.5px', fontWeight: 400, letterSpacing: '-0.02em' }}
      >
        Fe
      </text>
      {/* atomic mass */}
      <text
        x="20"
        y="34.6"
        textAnchor="middle"
        className="fill-current"
        fillOpacity="0.6"
        style={{ fontFamily: 'var(--font-mono-stack)', fontSize: '4.6px', letterSpacing: '0.04em' }}
      >
        55.845
      </text>
    </svg>
  )
}
