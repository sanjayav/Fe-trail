import type { Metadata, Viewport } from 'next'
import './globals.css'

import { fontVariables } from './fonts'

export const metadata: Metadata = {
  title: {
    default: 'C6 Trail · Vedanta · Hindustan Zinc',
    template: '%s · C6 Trail',
  },
  description:
    'C6 Trail issues Chem-X-aligned Digital Product Passports for Vedanta · Hindustan Zinc — six EF 3.1 sustainability metrics, CX-0010 BPN identity, did:web verifiable.',
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_RESOLVER_BASE_URL ?? 'http://localhost:3000',
  ),
  openGraph: {
    type: 'website',
    siteName: 'C6 Trail · Vedanta · Hindustan Zinc',
  },
  robots: { index: true, follow: true },
}

export const viewport: Viewport = {
  themeColor: '#0a0a0f',
  colorScheme: 'dark',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="c6trail-obsidian" className={fontVariables}>
      <body>{children}</body>
    </html>
  )
}
