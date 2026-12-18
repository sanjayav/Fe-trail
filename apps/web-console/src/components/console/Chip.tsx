import type { BadgeTone } from '@dpp/ui'

/**
 * Status chip backed by the `.chip` utilities in globals.css (dot + label,
 * tokenised status palette). Same tone vocabulary as `@dpp/ui` Badge so
 * call-sites can swap freely; renders without depending on the UI
 * package's arbitrary-value classes being picked up by Tailwind.
 */
const TONE_CLASS: Record<BadgeTone, string> = {
  neutral: 'chip-neutral',
  info: 'chip-info',
  success: 'chip-success',
  warning: 'chip-warn',
  critical: 'chip-danger',
  accent: 'chip-success',
}

export function Chip({
  tone = 'neutral',
  plain,
  className,
  children,
}: {
  tone?: BadgeTone
  /** Hide the leading dot (for counts or non-status labels). */
  plain?: boolean
  className?: string
  children: React.ReactNode
}) {
  return (
    <span className={`chip ${TONE_CLASS[tone]}${plain ? ' chip-plain' : ''}${className ? ` ${className}` : ''}`}>
      {children}
    </span>
  )
}
