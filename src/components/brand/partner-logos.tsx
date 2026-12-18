import Image, { type StaticImageData } from 'next/image'
import { cn } from '@/lib/cn'
import smartEsgOnLight from './assets/smartesg.png'
import smartEsgOnDark from './assets/smartesg-on-dark.png'

/*
 * ─────────────────────────────────────────────────────────────────────────────
 * Partner logos. SmartESG uses its official artwork (./assets). The Aeiforo wordmark is still a
 * PLACEHOLDER: swap in the official file the same way (static import, light + on-dark variants).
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

/**
 * SmartESG logo (official artwork, the Chinese company-name line omitted: it is illegible at
 * these sizes). Full colour on light surfaces; on dark surfaces the green wordmark turns light.
 * `tone="auto"` follows the theme ([data-theme=dark]); pass `onDark` where the surface is always
 * dark (the console sidebar). Height comes from className, e.g. `h-5`.
 */
export function SmartEsgLogo({ className, decorative, tone = 'auto' }: LogoProps & { tone?: 'auto' | 'onDark' }) {
  const alt = decorative ? '' : 'SmartESG'
  const img = (src: StaticImageData, extra?: string) => (
    <Image
      src={src}
      alt={alt}
      aria-hidden={decorative || undefined}
      unoptimized
      draggable={false}
      className={cn('h-5 w-auto shrink-0 select-none', className, extra)}
    />
  )
  if (tone === 'onDark') return img(smartEsgOnDark)
  return (
    <>
      {img(smartEsgOnLight, 'dark:hidden')}
      {img(smartEsgOnDark, 'hidden dark:block')}
    </>
  )
}
