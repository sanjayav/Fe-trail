import Link from 'next/link'
import { Loader2 } from 'lucide-react'
import type { AnchorHTMLAttributes, ComponentProps, ReactNode } from 'react'
import { cn } from '@/lib/cn'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
export type ButtonSize = 'sm' | 'md' | 'lg'

const base =
  'relative inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap rounded-control font-medium ' +
  'transition-[background-color,color,border-color,box-shadow,opacity,transform] duration-150 ease-forge ' +
  'active:translate-y-px active:scale-[0.985] ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ' +
  'disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 ' +
  '[&_svg]:size-4 [&_svg]:shrink-0'

/*
 * Primary: Temper Blue with a top-lit gradient, 1px inner highlight and a restrained
 * accent glow that grows on hover (Stripe / Linear pattern). Others stay quiet.
 */
const variants: Record<ButtonVariant, string> = {
  primary:
    'bg-accent bg-[linear-gradient(180deg,var(--accent-hi),var(--accent))] text-accent-fg ' +
    'shadow-[inset_0_1px_0_rgb(255_255_255/0.22),inset_0_-1px_0_rgb(0_0_0/0.12),var(--elev-glow)] ' +
    'hover:bg-[linear-gradient(180deg,var(--accent),var(--accent-hover))] ' +
    'hover:shadow-[inset_0_1px_0_rgb(255_255_255/0.2),0_1px_2px_rgb(0_0_0/0.14),0_8px_24px_-6px_var(--glow)]',
  secondary:
    'border border-border bg-surface text-fg shadow-[var(--highlight),var(--elev-xs)] hover:border-strong hover:bg-surface-2/70',
  ghost: 'text-muted hover:bg-surface-2 hover:text-fg',
  danger:
    'border border-border bg-surface text-danger shadow-[var(--highlight),var(--elev-xs)] hover:border-danger/40 hover:bg-danger-soft',
}

const sizes: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-[13px]',
  md: 'h-9 px-3.5 text-[14px]',
  lg: 'h-11 px-5 text-[15px] rounded-[10px]',
}

/** Class string for anything that should look like a button (links, labels…). */
export function buttonClasses(opts: { variant?: ButtonVariant; size?: ButtonSize; className?: string } = {}): string {
  return cn(base, variants[opts.variant ?? 'primary'], sizes[opts.size ?? 'md'], opts.className)
}

export interface ButtonProps extends ComponentProps<'button'> {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  className,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClasses({ variant, size, className })}
      {...rest}
    >
      {loading ? <Loader2 className="animate-spin" aria-hidden /> : null}
      {children}
    </button>
  )
}

export interface ButtonLinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  href: string
  variant?: ButtonVariant
  size?: ButtonSize
  prefetch?: boolean
  children?: ReactNode
}

export function ButtonLink({ href, variant = 'primary', size = 'md', className, children, ...rest }: ButtonLinkProps) {
  return (
    <Link href={href} className={buttonClasses({ variant, size, className })} {...rest}>
      {children}
    </Link>
  )
}
