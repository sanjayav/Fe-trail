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

/** Hosts of the two production origins (from env), e.g. ['fetrail.aeiforo.co.uk', 'passport.aeiforo.co.uk']. */
function productionHosts(): string[] {
  const hosts = new Set<string>()
  for (const u of [process.env.PUBLIC_BASE_URL, process.env.PASSPORT_BASE_URL]) {
    if (!u) continue
    try {
      hosts.add(new URL(u).host)
    } catch {
      /* ignore a malformed value */
    }
  }
  return [...hosts]
}

const isDev = process.env.NODE_ENV !== 'production'

/**
 * Content-Security-Policy. Nothing loads from another origin (the product must work from
 * mainland China), so everything is 'self'. Scripts need 'unsafe-inline' for Next's inline
 * bootstrap / RSC payload scripts and the pre-paint theme script: nonces would force every page
 * (including the static landing page) to render dynamically, and the public passport is served
 * without middleware. 'unsafe-eval' is only added in development (React Refresh).
 * Sign-in / sign-out may end on the platform host when started on the passport host, hence
 * the platform origin in form-action.
 */
function contentSecurityPolicy(): string {
  const platform = process.env.PUBLIC_BASE_URL?.replace(/\/+$/, '')
  const formAction = ["'self'", ...(platform && /^https:\/\//.test(platform) ? [platform] : [])]
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self'${isDev ? ' ws: wss:' : ''}`,
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "media-src 'self'",
    "frame-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    `form-action ${formAction.join(' ')}`,
    "object-src 'none'",
  ].join('; ')
}

const nextConfig: NextConfig = {
  // Portable build: runs on Vercel today, in a container (Alibaba / Tencent Cloud) later.
  output: 'standalone',
  poweredByHeader: false,
  experimental: {
    serverActions: {
      // Evidence files and brand logos go through server actions (files.ts caps uploads at 8 MB).
      bodySizeLimit: '10mb',
      // Next already rejects a server action whose Origin differs from the (x-forwarded-)host.
      // Listing the two production hosts keeps that check exact behind any proxy that rewrites Host.
      allowedOrigins: productionHosts(),
    },
  },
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
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
          ...(isDev ? [] : [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' }]),
        ],
      },
      {
        // Uploaded files set their own, stricter sandbox CSP (see services/files.ts).
        source: '/((?!api/files/|api/brand-asset/).*)',
        headers: [{ key: 'Content-Security-Policy', value: contentSecurityPolicy() }],
      },
    ]
  },
}

export default withNextIntl(nextConfig)
