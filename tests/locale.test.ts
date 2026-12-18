import { describe, expect, it, vi } from 'vitest'

vi.mock('next-intl/server', () => ({ getRequestConfig: (fn: unknown) => fn }))
vi.mock('next/headers', () => ({ cookies: vi.fn(), headers: vi.fn() }))

const { localeFromAcceptLanguage } = await import('@/i18n/request')

describe('localeFromAcceptLanguage', () => {
  it('defaults to Chinese with no header', () => {
    expect(localeFromAcceptLanguage(null)).toBe('zh-CN')
    expect(localeFromAcceptLanguage('')).toBe('zh-CN')
  })
  it('serves Chinese when Chinese is the first choice', () => {
    expect(localeFromAcceptLanguage('zh-CN,zh;q=0.9,en;q=0.8')).toBe('zh-CN')
    expect(localeFromAcceptLanguage('zh-TW')).toBe('zh-CN')
  })
  it('serves English to any other first choice, e.g. EU buyers', () => {
    expect(localeFromAcceptLanguage('de-DE,de;q=0.9,en;q=0.8')).toBe('en')
    expect(localeFromAcceptLanguage('fr-FR')).toBe('en')
    expect(localeFromAcceptLanguage('en-GB,en;q=0.9')).toBe('en')
  })
  it('respects q-weights over order', () => {
    expect(localeFromAcceptLanguage('en;q=0.5,zh-CN;q=0.9')).toBe('zh-CN')
  })
})
