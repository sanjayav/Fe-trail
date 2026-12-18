import { AlertCircle, CheckCircle2, ChevronDown } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import type { ActionResult } from '@/lib/action'
import { cn } from '@/lib/cn'

const control =
  'w-full rounded-control border border-border bg-surface text-[14px] text-fg shadow-[var(--elev-xs)] outline-none ' +
  'placeholder:text-subtle transition-[border-color,box-shadow] duration-150 ' +
  'hover:border-strong focus:border-accent focus:ring-4 focus:ring-accent/12 ' +
  'disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-subtle ' +
  'aria-invalid:border-danger aria-invalid:focus:ring-danger/15'

export function Input({ className, ...rest }: ComponentProps<'input'>) {
  return <input className={cn(control, 'h-9 px-3', className)} {...rest} />
}

export function Textarea({ className, rows = 4, ...rest }: ComponentProps<'textarea'>) {
  return <textarea rows={rows} className={cn(control, 'min-h-20 px-3 py-2 leading-relaxed', className)} {...rest} />
}

/** Native select, styled. Pass <option>s as children. */
export function Select({ className, children, ...rest }: ComponentProps<'select'>) {
  return (
    <div className="relative">
      <select className={cn(control, 'h-9 cursor-pointer appearance-none pr-9 pl-3', className)} {...rest}>
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-subtle"
        aria-hidden
      />
    </div>
  )
}

export interface CheckboxProps extends Omit<ComponentProps<'input'>, 'type'> {
  label?: ReactNode
  description?: ReactNode
}

export function Checkbox({ label, description, className, id, ...rest }: CheckboxProps) {
  const box = (
    <input
      id={id}
      type="checkbox"
      className={cn(
        'mt-0.5 size-4 shrink-0 cursor-pointer rounded-[4px] border-border accent-accent disabled:cursor-not-allowed',
        !label && className,
      )}
      {...rest}
    />
  )
  if (!label) return box
  return (
    <label htmlFor={id} className={cn('flex cursor-pointer items-start gap-2.5 text-sm text-fg', className)}>
      {box}
      <span className="flex flex-col">
        <span>{label}</span>
        {description ? <span className="text-caption text-subtle">{description}</span> : null}
      </span>
    </label>
  )
}

export interface FieldProps {
  label: string
  htmlFor?: string
  hint?: string
  error?: string
  required?: boolean
  className?: string
  /** right-aligned slot next to the label (e.g. "Forgot?") */
  aside?: ReactNode
  children: ReactNode
}

export function Field({ label, htmlFor, hint, error, required, className, aside, children }: FieldProps) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={htmlFor} className="text-[13px] leading-5 font-medium text-fg">
          {label}
          {required ? (
            <span className="ml-0.5 text-danger" aria-hidden>
              *
            </span>
          ) : null}
        </label>
        {aside}
      </div>
      {children}
      {error ? (
        <p
          id={htmlFor ? `${htmlFor}-error` : undefined}
          role="alert"
          className="flex items-center gap-1.5 text-label text-danger"
        >
          <AlertCircle className="size-3.5 shrink-0" aria-hidden />
          {error}
        </p>
      ) : hint ? (
        <p id={htmlFor ? `${htmlFor}-hint` : undefined} className="text-label text-subtle">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

/** Renders the error (or success message) of a server-action result. Renders nothing for a pristine `{ ok: true }`. */
export function FormMessage({
  state,
  className,
}: {
  state: ActionResult<unknown> | undefined | null
  className?: string
}) {
  if (!state) return null
  if (!state.ok) {
    return (
      <div
        role="alert"
        aria-live="assertive"
        className={cn(
          'flex items-start gap-2.5 rounded-control border border-danger/25 bg-danger-soft px-3 py-2.5 text-[13px] text-danger',
          className,
        )}
      >
        <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>{state.error}</span>
      </div>
    )
  }
  if (!state.message) return null
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'flex items-start gap-2.5 rounded-control border border-success/25 bg-success-soft px-3 py-2.5 text-[13px] text-success',
        className,
      )}
    >
      <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>{state.message}</span>
    </div>
  )
}
