import { cn } from '@/lib/cn'

/*
 * ─────────────────────────────────────────────────────────────────────────────
 * PLACEHOLDER LOGOS — swap for the official Aeiforo and SmartESG SVGs.
 * Drop the sanitised files in `public/brand/` (aeiforo.svg, aeiforo-dark.svg,
 * smartesg.svg, smartesg-dark.svg) and replace the inline SVG bodies below,
 * keeping the props (height via className, currentColor at rest).
 * ─────────────────────────────────────────────────────────────────────────────
 */

interface LogoProps {
  className?: string
  /** hide from assistive tech when the surrounding element already names it */
  decorative?: boolean
}

/** PLACEHOLDER — Aeiforo wordmark (monochrome, currentColor). */
export function AeiforoLogo({ className, decorative }: LogoProps) {
  return (
    <svg
      viewBox="0 0 84 20"
      fill="none"
      className={cn('h-5 w-auto shrink-0', className)}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : 'Aeiforo'}
      aria-hidden={decorative || undefined}
      data-placeholder="aeiforo"
    >
      <circle cx="9" cy="10" r="7" className="stroke-current" strokeWidth="1.5" />
      <path d="M5.2 12.6c2.6.2 5.6-1.4 6.9-5.6" className="stroke-current" strokeWidth="1.5" strokeLinecap="round" />
      <text
        x="21"
        y="14.2"
        className="fill-current"
        style={{ fontFamily: 'var(--font-sans-stack)', fontSize: '13px', fontWeight: 500, letterSpacing: '-0.01em' }}
      >
        aeiforo
      </text>
    </svg>
  )
}

/** PLACEHOLDER — SmartESG wordmark (monochrome, currentColor). */
export function SmartEsgLogo({ className, decorative }: LogoProps) {
  return (
    <svg
      viewBox="0 0 98 20"
      fill="none"
      className={cn('h-5 w-auto shrink-0', className)}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : 'SmartESG'}
      aria-hidden={decorative || undefined}
      data-placeholder="smartesg"
    >
      <path
        d="M9 2.6 15.4 6.3v7.4L9 17.4 2.6 13.7V6.3L9 2.6Z"
        className="stroke-current"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M9 6.4v7.2M5.9 8.2 9 10l3.1-1.8"
        className="stroke-current"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <text
        x="20.5"
        y="14.2"
        className="fill-current"
        style={{ fontFamily: 'var(--font-sans-stack)', fontSize: '12.5px', fontWeight: 600, letterSpacing: '-0.005em' }}
      >
        SmartESG
      </text>
    </svg>
  )
}
