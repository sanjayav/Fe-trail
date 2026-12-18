import { Check } from 'lucide-react'
import { cn } from '@/lib/cn'

export interface StepperStep {
  label: string
  state: 'done' | 'current' | 'todo'
}

export function Stepper({ steps, className, label }: { steps: StepperStep[]; className?: string; label?: string }) {
  return (
    <ol aria-label={label} className={cn('flex w-full items-center gap-2', className)}>
      {steps.map((s, i) => (
        <li
          key={`${s.label}-${i}`}
          aria-current={s.state === 'current' ? 'step' : undefined}
          className={cn('flex min-w-0 items-center gap-2', i < steps.length - 1 && 'flex-1')}
        >
          <span
            className={cn(
              'grid size-6 shrink-0 place-items-center rounded-full border text-label font-medium tabular-nums transition-colors',
              s.state === 'done' && 'border-accent bg-accent text-accent-fg',
              s.state === 'current' && 'border-accent bg-accent-soft text-accent ring-3 ring-accent/10',
              s.state === 'todo' && 'border-border bg-surface text-subtle',
            )}
          >
            {s.state === 'done' ? <Check className="size-3.5" strokeWidth={2.5} aria-hidden /> : i + 1}
          </span>
          <span
            className={cn(
              'truncate text-[13px]',
              s.state === 'todo' ? 'text-subtle' : 'text-fg',
              s.state === 'current' && 'font-medium',
            )}
          >
            {s.label}
          </span>
          {i < steps.length - 1 ? (
            <span className="relative mx-1 h-px min-w-4 flex-1 bg-border" aria-hidden>
              <span
                className={cn(
                  'absolute inset-y-0 left-0 bg-accent transition-[width] duration-300 ease-forge',
                  s.state === 'done' ? 'w-full' : 'w-0',
                )}
              />
            </span>
          ) : null}
        </li>
      ))}
    </ol>
  )
}
