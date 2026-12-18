import type { NextConfig } from 'next'
import createNextIntlPlugin from 'next-intl/plugin'

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts')

const nextConfig: NextConfig = {
  // Portable build: runs on Vercel today, in a container (Alibaba / Tencent Cloud) later.
  output: 'standalone',
  poweredByHeader: false,
  // Evidence files and brand logos go through server actions (files.ts caps uploads at 8 MB).
  experimental: { serverActions: { bodySizeLimit: '10mb' } },
  reactStrictMode: true,
  typedRoutes: false,
  serverExternalPackages: ['postgres'],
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
