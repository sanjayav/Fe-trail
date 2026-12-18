import type { Metadata, Viewport } from 'next'
import './globals.css'

import { fontVariables } from './fonts'

export const metadata: Metadata = {
  title: { default: 'C6 Trail · Vedanta · Hindustan Zinc', template: '%s · C6 Trail' },
  description:
    'C6 Trail — Chem-X-aligned Digital Product Passport platform for Vedanta · Hindustan Zinc. Six EF 3.1 sustainability metrics, CX-0010 BPN identity, did:web verifiable.',
  robots: { index: false, follow: false },
}

export const viewport: Viewport = { themeColor: '#0a0a0f', colorScheme: 'dark' }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="c6trail-obsidian" className={fontVariables}>
      <body>{children}</body>
    </html>
  )
}
