import type { ReactNode } from 'react'
import type { ProductForm } from '@/server/db/schema'
import { cn } from '@/lib/cn'

/**
 * Line illustrations for each steel product form. Pure SVG, `currentColor`
 * strokes so they inherit token colours; a soft tinted fill gives depth.
 */
export function FormIcon({ form, className, title }: { form: ProductForm; className?: string; title?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn('size-12', className)}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
    >
      {title ? <title>{title}</title> : null}
      {SHAPES[form]}
    </svg>
  )
}

/** A coil seen from its side: wound rings plus the strip tail running off. */
function Coil({ rings, children }: { rings: number[]; children?: ReactNode }) {
  return (
    <>
      <path d="M32 50 L56 50" />
      <path d="M32 14 L50 14 C54 14 56 22 56 32 C56 42 54 50 50 50" opacity={0.45} />
      <circle cx="32" cy="32" r="18" fill="currentColor" fillOpacity={0.07} />
      {rings.map((r) => (
        <circle key={r} cx="32" cy="32" r={r} opacity={r === 18 ? 1 : 0.55} />
      ))}
      <circle cx="32" cy="32" r="5" fill="currentColor" fillOpacity={0.12} />
      {children}
    </>
  )
}

const SHAPES: Record<ProductForm, ReactNode> = {
  hrc: <Coil rings={[18, 14.5, 11, 8]} />,
  crc: (
    <Coil rings={[18, 12, 8]}>
      <path d="M20 20 C23 17 27 15.5 31 15" opacity={0.6} />
    </Coil>
  ),
  hdg: (
    <Coil rings={[18, 13, 8]}>
      <path d="M44 22 l2 -2 m-2 2 l2 2 m-2 -2 l-2 2 m2 -2 l-2 -2" opacity={0.8} />
      <path d="M47 38 l1.5 -1.5 m-1.5 1.5 l1.5 1.5 m-1.5 -1.5 l-1.5 1.5 m1.5 -1.5 l-1.5 -1.5" opacity={0.6} />
    </Coil>
  ),
  plate: (
    <>
      <path d="M8 40 L32 52 L56 40 L32 28 Z" fill="currentColor" fillOpacity={0.07} />
      <path d="M8 40 L8 43 L32 55 L56 43 L56 40" />
      <path d="M8 31 L32 43 L56 31 L32 19 Z" fill="currentColor" fillOpacity={0.05} opacity={0.75} />
      <path d="M8 31 L8 34 L32 46" opacity={0.75} />
      <path d="M56 31 L56 34" opacity={0.75} />
      <path d="M8 22 L32 34 L56 22 L32 10 Z" opacity={0.5} />
      <path d="M8 22 L8 25 L32 37 L56 25 L56 22" opacity={0.5} />
    </>
  ),
  rebar: (
    <>
      {[20, 32, 44].map((y, i) => (
        <g key={y} opacity={i === 1 ? 1 : 0.6}>
          <path d={`M8 ${y - 3} L56 ${y - 3} M8 ${y + 3} L56 ${y + 3}`} />
          <path d={`M8 ${y - 3} A3 3 0 0 0 8 ${y + 3}`} fill="currentColor" fillOpacity={0.1} />
          {[14, 22, 30, 38, 46].map((x) => (
            <path key={x} d={`M${x} ${y + 3} L${x + 4} ${y - 3}`} />
          ))}
        </g>
      ))}
    </>
  ),
  wire_rod: (
    <>
      <ellipse cx="32" cy="40" rx="22" ry="8" fill="currentColor" fillOpacity={0.06} />
      <ellipse cx="32" cy="36" rx="22" ry="8" opacity={0.85} />
      <ellipse cx="32" cy="32" rx="22" ry="8" opacity={0.7} />
      <ellipse cx="32" cy="28" rx="22" ry="8" opacity={0.55} />
      <ellipse cx="32" cy="24" rx="22" ry="8" opacity={0.4} />
      <ellipse cx="32" cy="40" rx="22" ry="8" />
      <ellipse cx="32" cy="32" rx="9" ry="3" opacity={0.35} />
    </>
  ),
  section: (
    <>
      <path d="M14 14 H38 V20 H29 V44 H38 V50 H14 V44 H23 V20 H14 Z" fill="currentColor" fillOpacity={0.08} />
      <path d="M14 14 L26 8 H50 L38 14" opacity={0.6} />
      <path d="M38 14 L50 8 V14 L41 18.5" opacity={0.6} />
      <path d="M38 50 L50 44 V38 L41 42.5" opacity={0.6} />
      <path d="M29 20 L41 14 M29 44 L41 38" opacity={0.4} />
    </>
  ),
}
