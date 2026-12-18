import { afterEach, describe, expect, it, vi } from 'vitest'
import { cookieDomainForHost, hasSeparatePassportHost, passportBaseUrl, platformBaseUrl } from '@/lib/site'

afterEach(() => vi.unstubAllEnvs())

describe('site addresses', () => {
  it('uses the passport host for passports and the platform host for everything else', () => {
    vi.stubEnv('PUBLIC_BASE_URL', 'https://fetrail.aeiforo.co.uk/')
    vi.stubEnv('PASSPORT_BASE_URL', 'https://passport.aeiforo.co.uk')
    expect(platformBaseUrl()).toBe('https://fetrail.aeiforo.co.uk')
    expect(passportBaseUrl()).toBe('https://passport.aeiforo.co.uk')
    expect(hasSeparatePassportHost()).toBe(true)
  })
  it('falls back to the platform host when no passport host is set', () => {
    vi.stubEnv('PUBLIC_BASE_URL', 'https://fetrail.aeiforo.co.uk')
    vi.stubEnv('PASSPORT_BASE_URL', '')
    expect(passportBaseUrl()).toBe('https://fetrail.aeiforo.co.uk')
    expect(hasSeparatePassportHost()).toBe(false)
  })
})

describe('cookieDomainForHost', () => {
  it('shares cookies across subdomains of the configured domain', () => {
    expect(cookieDomainForHost('fetrail.aeiforo.co.uk', '.aeiforo.co.uk')).toBe('.aeiforo.co.uk')
    expect(cookieDomainForHost('passport.aeiforo.co.uk:443', 'aeiforo.co.uk')).toBe('.aeiforo.co.uk')
  })
  it('stays host-only anywhere else', () => {
    expect(cookieDomainForHost('fe-trail-beta.vercel.app', '.aeiforo.co.uk')).toBeUndefined()
    expect(cookieDomainForHost('evilaeiforo.co.uk', '.aeiforo.co.uk')).toBeUndefined()
    expect(cookieDomainForHost('localhost:3100', '.aeiforo.co.uk')).toBeUndefined()
    expect(cookieDomainForHost('fetrail.aeiforo.co.uk', undefined)).toBeUndefined()
  })
})
