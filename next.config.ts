import type { NextConfig } from 'next'
import createNextIntlPlugin from 'next-intl/plugin'

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts')

/**
 * Two production hosts (set per environment, read at build time):
 *  - PUBLIC_BASE_URL   platform, e.g. https://fetrail.aeiforo.co.uk
 *  - PASSPORT_BASE_URL public passports only, e.g. https://passport.aeiforo.co.uk
 * The passport host serves passports, their APIs, brand assets and the did:web document; any other
 * path goes to the platform. A passport link opened on any other host (old QR codes, the platform)
 * goes to the passport host. Without PASSPORT_BASE_URL (local, previews) nothing is redirected.
 */
function hostRedirects() {
  const passport = process.env.PASSPORT_BASE_URL?.replace(/\/+$/, '')
  const platform = process.env.PUBLIC_BASE_URL?.replace(/\/+$/, '')
  if (!passport || !platform) return []
  const passportHost = new URL(passport).host
  if (passportHost === new URL(platform).host) return []
  const hostPattern = passportHost.replace(/\./g, '\\.')
  const passportOnly =
    '(?!p/|p$|api/passports/|api/brand-asset/|\\.well-known/|_next/|icon\\.svg|favicon\\.ico|robots\\.txt).*'
  return [
    {
      source: '/p/:path*',
      missing: [{ type: 'host' as const, value: hostPattern }],
      destination: `${passport}/p/:path*`,
      permanent: false,
    },
    {
      source: `/:path(${passportOnly})`,
      has: [{ type: 'host' as const, value: hostPattern }],
      destination: `${platform}/:path`,
      permanent: false,
    },
  ]
}

const nextConfig: NextConfig = {
  // Portable build: runs on Vercel today, in a container (Alibaba / Tencent Cloud) later.
  output: 'standalone',
  poweredByHeader: false,
  // Evidence files and brand logos go through server actions (files.ts caps uploads at 8 MB).
  experimental: { serverActions: { bodySizeLimit: '10mb' } },
  reactStrictMode: true,
  typedRoutes: false,
  serverExternalPackages: ['postgres'],
  async redirects() {
    return hostRedirects()
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ]
  },
}

export default withNextIntl(nextConfig)
