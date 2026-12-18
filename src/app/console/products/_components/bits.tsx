import Link from 'next/link'
import type { ReactNode } from 'react'
import { Avatar } from '@/components/ui'
import { cn } from '@/lib/cn'

/** Overlapping avatars with a "+n" overflow chip. */
export function AvatarStack({
  people,
  max = 3,
  empty,
}: {
  people: { name: string }[]
  max?: number
  empty?: ReactNode
}) {
  if (people.length === 0) return <>{empty ?? null}</>
  const shown = people.slice(0, max)
  const rest = people.length - shown.length
  return (
    <span className="flex items-center" title={people.map((p) => p.name).join(', ')}>
      {shown.map((p, i) => (
        <Avatar
          key={`${p.name}-${i}`}
          name={p.name}
          size="sm"
          className={cn('ring-2 ring-surface', i > 0 && '-ml-1.5')}
        />
      ))}
      {rest > 0 && (
        <span className="-ml-1.5 inline-grid size-6 place-items-center rounded-full border border-border bg-surface-2 text-[10px] font-medium text-muted tabular-nums ring-2 ring-surface">
          +{rest}
        </span>
      )}
    </span>
  )
}

/** Link-based filter chip group (server-rendered; no client JS). */
export function FilterChips({
  label,
  options,
}: {
  label: string
  options: { href: string; label: string; active: boolean; count?: number }[]
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={label}>
      <span className="mr-1 text-xs font-medium text-subtle">{label}</span>
      {options.map((o) => (
        <Link
          key={o.href}
          href={o.href}
          scroll={false}
          aria-current={o.active ? 'true' : undefined}
          className={cn(
            'inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs transition-colors focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:outline-none',
            o.active
              ? 'border-accent/30 bg-accent-soft text-accent'
              : 'hover:border-border-strong border-border bg-surface text-muted hover:text-fg',
          )}
        >
          {o.label}
          {o.count !== undefined && <span className="tabular-nums opacity-70">{o.count}</span>}
        </Link>
      ))}
    </div>
  )
}

/** Segmented link toggle (grid / table, tree / table). */
export function ViewToggle({ items }: { items: { href: string; label: string; icon: ReactNode; active: boolean }[] }) {
  return (
    <div className="inline-flex rounded-md border border-border bg-surface-2 p-0.5">
      {items.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          scroll={false}
          aria-current={i.active ? 'page' : undefined}
          className={cn(
            'inline-flex h-7 items-center gap-1.5 rounded-[6px] px-2.5 text-xs transition-colors focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:outline-none',
            i.active ? 'bg-surface text-fg shadow-xs' : 'text-muted hover:text-fg',
          )}
        >
          {i.icon}
          {i.label}
        </Link>
      ))}
    </div>
  )
}

/** Build an href that keeps the current query params and overrides some. */
export function withParams(
  base: string,
  current: Record<string, string | undefined>,
  patch: Record<string, string | undefined>,
): string {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries({ ...current, ...patch })) if (v) p.set(k, v)
  const q = p.toString()
  return q ? `${base}?${q}` : base
}
