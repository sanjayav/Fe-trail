import { cn } from '@/lib/cn'

const CJK = /[㐀-鿿豈-﫿]/

export function initials(name: string): string {
  const n = name.trim()
  if (!n) return '?'
  // Chinese names: the given name's first character reads more naturally than the surname alone.
  if (CJK.test(n)) return n.length >= 2 ? n.slice(-2) : n
  const parts = n.split(/[\s@._-]+/).filter(Boolean)
  const first = parts[0]?.[0] ?? '?'
  const second = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : ''
  return (first + second).toUpperCase()
}

export function Avatar({ name, size = 'md', className }: { name: string; size?: 'sm' | 'md'; className?: string }) {
  return (
    <span
      aria-hidden
      title={name}
      className={cn(
        'inline-grid shrink-0 place-items-center rounded-full border border-border bg-surface-2 font-medium text-muted select-none',
        size === 'sm' ? 'size-6 text-[10px]' : 'size-8 text-[12px]',
        className,
      )}
    >
      {initials(name)}
    </span>
  )
}
