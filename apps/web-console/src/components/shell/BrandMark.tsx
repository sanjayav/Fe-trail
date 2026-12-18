/** Server-safe: no 'use client', so Server Components (Landing) can render it too. */
/** C6 Trail mark · hexagon (six EF 3.1 categories) with the trail line. */
export function BrandMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden>
      <path
        d="M16 2.5 L27.5 9 L27.5 23 L16 29.5 L4.5 23 L4.5 9 Z"
        fill="var(--color-vedanta-green-soft)"
        stroke="var(--color-accent)"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <path
        d="M8.5 19.5 L13 17 L16 18.5 L19 17 L23.5 19.5"
        stroke="var(--color-trail-amber)"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="16" cy="12.5" r="1.8" fill="var(--color-accent)" />
    </svg>
  )
}
