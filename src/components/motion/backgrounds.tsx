import { cn } from '@/lib/cn'

type Fade = 'radial' | 'top' | 'bottom' | 'none'
const MASK: Record<Fade, string> = {
  radial: '[mask-image:radial-gradient(ellipse_at_center,#000_20%,transparent_72%)]',
  top: '[mask-image:linear-gradient(to_bottom,#000,transparent_85%)]',
  bottom: '[mask-image:linear-gradient(to_top,#000,transparent_85%)]',
  none: '',
}

/** Hairline grid backdrop. Absolutely positioned; put it inside a `relative` parent. */
export function GridBackground({
  size = 40,
  fade = 'radial',
  className,
}: {
  size?: number
  fade?: Fade
  className?: string
}) {
  return (
    <div
      aria-hidden
      className={cn('pointer-events-none absolute inset-0 bg-grid', MASK[fade], className)}
      style={{ ['--grid-size' as string]: `${size}px` }}
    />
  )
}

/** Dot-matrix backdrop (Vercel-style). */
export function DotBackground({
  size = 18,
  fade = 'radial',
  className,
}: {
  size?: number
  fade?: Fade
  className?: string
}) {
  return (
    <div
      aria-hidden
      className={cn('pointer-events-none absolute inset-0 bg-dots', MASK[fade], className)}
      style={{ ['--grid-size' as string]: `${size}px` }}
    />
  )
}

/**
 * Soft aurora glow. `tone`: accent (Temper Blue), ember (brand moments only) or mixed.
 * Position it with className (e.g. "-top-40 left-1/2 -translate-x-1/2").
 */
export function Glow({ tone = 'accent', className }: { tone?: 'accent' | 'ember' | 'mixed'; className?: string }) {
  const bg =
    tone === 'ember'
      ? 'radial-gradient(closest-side, color-mix(in oklab, var(--ember) 30%, transparent), transparent)'
      : tone === 'mixed'
        ? 'radial-gradient(closest-side at 40% 50%, color-mix(in oklab, var(--accent) 34%, transparent), transparent), radial-gradient(closest-side at 70% 55%, color-mix(in oklab, var(--ember) 14%, transparent), transparent)'
        : 'radial-gradient(closest-side, color-mix(in oklab, var(--accent) 30%, transparent), transparent)'
  return (
    <div
      aria-hidden
      className={cn('pointer-events-none absolute h-[480px] w-[880px] blur-2xl', className)}
      style={{ background: bg }}
    />
  )
}
