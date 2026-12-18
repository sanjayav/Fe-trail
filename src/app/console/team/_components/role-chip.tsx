import { Clock } from 'lucide-react'
import { cn } from '@/lib/cn'

/** "Product admin · HR coil S355JR" — role label with its scope, rendered as a compact chip. */
export function RoleChip({
  role,
  scope,
  detail,
  expired,
  expiredLabel,
  until,
  expiring,
}: {
  role: string
  scope: string | null
  detail?: string | null
  expired?: boolean
  expiredLabel?: string
  until?: string | null
  /** amber "expires in 5 days" label when the grant ends soon */
  expiring?: string | null
}) {
  const title = [role, scope, detail, until, expiring].filter(Boolean).join(' · ')
  return (
    <span
      title={title}
      className={cn(
        'inline-flex max-w-full items-center gap-1 truncate rounded-md border border-border bg-surface-2 px-2 py-0.5 text-xs',
        expired && 'line-through decoration-muted opacity-60',
        expiring && !expired && 'border-warning/30 bg-warning-soft',
      )}
    >
      <span className="font-medium text-fg">{role}</span>
      {scope && (
        <>
          <span aria-hidden className="text-muted">
            ·
          </span>
          <span className="truncate text-muted">{scope}</span>
        </>
      )}
      {expiring && !expired && (
        <span className="ml-0.5 inline-flex shrink-0 items-center gap-0.5 font-medium text-warning">
          <Clock className="size-3" aria-hidden />
          {expiring}
        </span>
      )}
      {expired && expiredLabel && <span className="sr-only">({expiredLabel})</span>}
    </span>
  )
}
