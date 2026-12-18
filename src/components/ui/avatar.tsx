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

/* Deterministic tint per name — six hues mixed from brand / status tokens. */
const HUES = [
  'var(--temper-blue)',
  'var(--info)',
  'var(--success)',
  'var(--hue-violet)',
  'var(--warning)',
  'var(--hue-rose)',
] as const

function hue(name: string): string {
  let h = 0
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0
  return HUES[h % HUES.length] ?? HUES[0]
}

export function Avatar({
  name,
  size = 'md',
  className,
}: {
  name: string
  size?: 'xs' | 'sm' | 'md' | 'lg'
  className?: string
}) {
  const c = hue(name)
  return (
    <span
      aria-hidden
      title={name}
      className={cn(
        'inline-grid shrink-0 place-items-center rounded-full font-medium select-none',
        size === 'xs' && 'size-5 text-[9px]',
        size === 'sm' && 'size-6 text-[10px]',
        size === 'md' && 'size-8 text-[12px]',
        size === 'lg' && 'size-10 text-[14px]',
        className,
      )}
      style={{
        color: `color-mix(in oklab, ${c} 78%, var(--fg))`,
        background: `linear-gradient(160deg, color-mix(in oklab, ${c} 20%, var(--surface)), color-mix(in oklab, ${c} 9%, var(--surface)))`,
        boxShadow: `inset 0 0 0 1px color-mix(in oklab, ${c} 22%, transparent)`,
      }}
    >
      {initials(name)}
    </span>
  )
}
