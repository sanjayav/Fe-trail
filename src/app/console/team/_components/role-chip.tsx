import { cn } from '@/lib/cn'

/** "Product admin · HR coil S355JR" — role label with its scope, rendered as a compact chip. */
export function RoleChip({
  role,
  scope,
  detail,
  expired,
  expiredLabel,
  until,
}: {
  role: string
  scope: string | null
  detail?: string | null
  expired?: boolean
  expiredLabel?: string
  until?: string | null
}) {
  const title = [role, scope, detail, until].filter(Boolean).join(' · ')
  return (
    <span
      title={title}
      className={cn(
        'inline-flex max-w-full items-center gap-1 truncate rounded-md border border-border bg-surface-2 px-2 py-0.5 text-xs',
        expired && 'line-through decoration-muted opacity-60',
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
      {expired && expiredLabel && <span className="sr-only">({expiredLabel})</span>}
    </span>
  )
}
