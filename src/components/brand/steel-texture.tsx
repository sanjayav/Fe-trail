import { useId } from 'react'

/**
 * Brushed-steel hairline texture + faint periodic-table grid, masked to fade
 * out toward the edges. Pure SVG, currentColor; sits behind brand panels.
 */
export function SteelTexture() {
  const id = useId().replace(/:/g, '')
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 text-fg">
      <div className="absolute inset-0 steel-texture opacity-90" />
      <svg className="absolute inset-0 h-full w-full" preserveAspectRatio="none">
        <defs>
          <pattern id={`hair-${id}`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-24)">
            <line x1="0" y1="0" x2="0" y2="6" stroke="currentColor" strokeOpacity="0.045" strokeWidth="1" />
          </pattern>
          <pattern id={`grid-${id}`} width="96" height="96" patternUnits="userSpaceOnUse">
            <path d="M96 0H0V96" fill="none" stroke="currentColor" strokeOpacity="0.06" strokeWidth="1" />
          </pattern>
          <radialGradient id={`fade-${id}`} cx="75%" cy="20%" r="85%">
            <stop offset="0%" stopColor="white" stopOpacity="1" />
            <stop offset="100%" stopColor="white" stopOpacity="0" />
          </radialGradient>
          <mask id={`mask-${id}`}>
            <rect width="100%" height="100%" fill={`url(#fade-${id})`} />
          </mask>
        </defs>
        <g mask={`url(#mask-${id})`}>
          <rect width="100%" height="100%" fill={`url(#hair-${id})`} />
          <rect width="100%" height="100%" fill={`url(#grid-${id})`} />
        </g>
      </svg>
      <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-canvas to-transparent" />
    </div>
  )
}
