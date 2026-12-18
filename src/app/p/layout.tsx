/**
 * Public passport chrome. Server-rendered, no auth, no client components.
 * The page itself owns the branded header (it needs the tenant + locale).
 */
import type { ReactNode } from 'react'
import './passport.css'

export default function PublicPassportLayout({ children }: { children: ReactNode }) {
  return <div className="min-h-dvh bg-canvas text-fg">{children}</div>
}
