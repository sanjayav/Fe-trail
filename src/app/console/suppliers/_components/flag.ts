/** ISO 3166-1 alpha-2 → regional-indicator flag emoji (no network, no images). */
export function countryFlag(code: string | null | undefined): string {
  const c = (code ?? '').trim().toUpperCase()
  if (!/^[A-Z]{2}$/.test(c)) return ''
  return String.fromCodePoint(...[...c].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65))
}

/** Countries offered in supplier forms (steel supply chains for a Chinese mill). */
export const SUPPLIER_COUNTRIES = [
  'CN',
  'AU',
  'BR',
  'IN',
  'ZA',
  'CA',
  'UA',
  'RU',
  'KZ',
  'ID',
  'MY',
  'VN',
  'KR',
  'JP',
  'DE',
  'NL',
  'BE',
  'FR',
  'IT',
  'ES',
  'PL',
  'SE',
  'GB',
  'CH',
  'US',
  'TR',
  'AE',
  'SA',
  'SG',
] as const

/** Localised country name via Intl (works offline, no data download). */
export function countryName(code: string, locale: string): string {
  try {
    return new Intl.DisplayNames([locale], { type: 'region' }).of(code) ?? code
  } catch {
    return code
  }
}
