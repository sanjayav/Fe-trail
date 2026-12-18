/**
 * Public addresses of the product. Pure (no `next/*`): used by server code, the seed and tests.
 *
 *  - PUBLIC_BASE_URL    the platform: landing, sign-in, console, portal, admin, invitations
 *                       (e.g. https://fetrail.aeiforo.co.uk)
 *  - PASSPORT_BASE_URL  optional separate host for public passports, their QR codes and the
 *                       issuer did:web (e.g. https://passport.aeiforo.co.uk). Falls back to PUBLIC_BASE_URL.
 *  - COOKIE_DOMAIN      optional parent domain (e.g. `.aeiforo.co.uk`) so a sign-in on the platform
 *                       also counts on the passport host (customer / authority views).
 */

const LOCAL = 'http://localhost:3100'
const strip = (u: string) => u.trim().replace(/\/+$/, '')

export function platformBaseUrl(fallbackOrigin?: string): string {
  return strip(process.env.PUBLIC_BASE_URL || fallbackOrigin || LOCAL)
}

export function passportBaseUrl(fallbackOrigin?: string): string {
  return strip(process.env.PASSPORT_BASE_URL || process.env.PUBLIC_BASE_URL || fallbackOrigin || LOCAL)
}

function hostOf(url: string): string | null {
  try {
    return new URL(url).host.toLowerCase()
  } catch {
    return null
  }
}

/** True when passports are served from their own host, distinct from the platform. */
export function hasSeparatePassportHost(): boolean {
  const passport = process.env.PASSPORT_BASE_URL
  const platform = process.env.PUBLIC_BASE_URL
  if (!passport || !platform) return false
  const a = hostOf(passport)
  const b = hostOf(platform)
  return a !== null && b !== null && a !== b
}

/**
 * The cookie `domain` to use for a request to `host`, or undefined for a host-only cookie.
 * Only returned when the request host is the configured domain or one of its subdomains,
 * so other hosts (preview deployments, localhost) keep working with host-only cookies.
 */
export function cookieDomainForHost(
  host: string | null | undefined,
  configured: string | undefined = process.env.COOKIE_DOMAIN,
): string | undefined {
  const bare = configured?.trim().replace(/^\./, '').toLowerCase()
  if (!bare || !host) return undefined
  const h = host.split(':')[0]?.toLowerCase() ?? ''
  return h === bare || h.endsWith(`.${bare}`) ? `.${bare}` : undefined
}
