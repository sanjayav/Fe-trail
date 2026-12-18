'use client'

import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { cn } from '../cn'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'destructive'
export type ButtonSize = 'sm' | 'md' | 'lg'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  leadingIcon?: ReactNode
  trailingIcon?: ReactNode
  loading?: boolean
}

// VolTrail button set, tokenised for obsidian: accent fill for the one
// primary action, hairline surfaces for the rest, destructive as a danger
// tint (never white-on-red on a dark canvas). Fallbacks resolve to tokens
// every theme defines.
const FOCUS = 'focus-visible:outline-none focus-visible:[box-shadow:var(--shadow-focus)]'

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'border border-transparent bg-[var(--color-accent)] text-[var(--fg-on-accent)] font-semibold ' +
    'shadow-[var(--elev-1),inset_0_1px_0_color-mix(in_srgb,white_18%,transparent)] ' +
    'hover:bg-[var(--color-accent-hover,var(--color-accent))] ' +
    FOCUS,
  secondary:
    'border border-[var(--surface-border)] bg-[var(--surface-raised)] text-[var(--fg-default)] ' +
    'shadow-[var(--elev-1)] ' +
    'hover:border-[var(--surface-border-strong,var(--surface-border))] hover:bg-[var(--surface-hover)] ' +
    FOCUS,
  ghost:
    'border border-transparent bg-transparent text-[var(--fg-muted)] ' +
    'hover:bg-[var(--surface-hover)] hover:text-[var(--fg-default)] ' +
    FOCUS,
  destructive:
    'border border-[color-mix(in_srgb,var(--status-danger-fg,var(--color-red))_28%,transparent)] ' +
    'bg-[var(--status-danger-bg,var(--surface-hover))] text-[var(--status-danger-fg,var(--color-red))] ' +
    'hover:bg-[color-mix(in_srgb,var(--status-danger-fg,var(--color-red))_20%,transparent)] ' +
    FOCUS,
}

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-[13px] gap-1.5 rounded-[var(--radius-md)]',
  md: 'h-9 px-3.5 text-[13px] gap-2 rounded-[var(--radius-md)]',
  lg: 'h-11 px-5 text-[14px] gap-2 rounded-[10px]',
}

function Spinner() {
  return (
    <svg
      viewBox="0 0 16 16"
      className="h-3.5 w-3.5 animate-spin"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden
    >
      <circle cx="8" cy="8" r="6" strokeOpacity="0.25" />
      <path d="M14 8a6 6 0 0 0-6-6" strokeLinecap="round" />
    </svg>
  )
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    leadingIcon,
    trailingIcon,
    loading = false,
    disabled,
    className,
    children,
    ...rest
  },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        'inline-flex select-none items-center justify-center whitespace-nowrap font-medium',
        'transition-[background-color,color,border-color,box-shadow,transform] duration-[var(--motion-fast)] ease-[var(--ease-standard)]',
        'enabled:active:scale-[0.98]',
        'disabled:cursor-not-allowed disabled:opacity-50',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      )}
      {...rest}
    >
      {loading ? (
        <span className="inline-flex shrink-0">
          <Spinner />
        </span>
      ) : leadingIcon ? (
        <span className="inline-flex shrink-0">{leadingIcon}</span>
      ) : null}
      <span className={loading ? 'opacity-70' : ''}>{children}</span>
      {trailingIcon && <span className="inline-flex shrink-0">{trailingIcon}</span>}
    </button>
  )
})
