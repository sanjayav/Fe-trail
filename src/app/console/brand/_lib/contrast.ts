/**
 * WCAG 2.x contrast helpers for the tenant accent colour. Pure — shared by the
 * client preview and the server action (which refuses to save a failing accent).
 */

/** Tenant colours are data, not design tokens: these are the reference surfaces the accent is checked against. */
export const WHITE = '#FFFFFF'
export const INK = '#0B0D11'
export const AA_TEXT = 4.5

/** Curated, steel-appropriate accent swatches (all ≥ 4.5:1 on white). Names live in messages `brand.swatches.*`. */
export const SWATCHES = [
  { key: 'temper', hex: '#2D5BD0' },
  { key: 'graphite', hex: '#33404F' },
  { key: 'slate', hex: '#3B5B7A' },
  { key: 'teal', hex: '#0E6B85' },
  { key: 'patina', hex: '#1F6B4F' },
  { key: 'indigo', hex: '#3F3D9E' },
  { key: 'bronze', hex: '#8A5A1F' },
  { key: 'oxide', hex: '#A23B2A' },
] as const

export const HEX_RE = /^#[0-9a-fA-F]{6}$/

export function normaliseHex(input: string): string | null {
  let v = input.trim()
  if (!v.startsWith('#')) v = `#${v}`
  if (/^#[0-9a-fA-F]{3}$/.test(v)) {
    v = `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`
  }
  return HEX_RE.test(v) ? v.toUpperCase() : null
}

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function channel(c: number): number {
  const s = c / 255
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}

export function luminance(hex: string): number {
  const [r, g, b] = rgb(hex)
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

export function contrastRatio(a: string, b: string): number {
  const la = luminance(a)
  const lb = luminance(b)
  const [hi, lo] = la > lb ? [la, lb] : [lb, la]
  return (hi + 0.05) / (lo + 0.05)
}

function toHex(r: number, g: number, b: number): string {
  return `#${[r, g, b]
    .map((x) =>
      Math.round(Math.max(0, Math.min(255, x)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`.toUpperCase()
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  const h =
    max === rn
      ? ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6
      : max === gn
        ? ((bn - rn) / d + 2) / 6
        : ((rn - gn) / d + 4) / 6
  return [h, s, l]
}

function hslToHex(h: number, s: number, l: number): string {
  if (s === 0) return toHex(l * 255, l * 255, l * 255)
  const hue = (p: number, q: number, t: number) => {
    let tt = t
    if (tt < 0) tt += 1
    if (tt > 1) tt -= 1
    if (tt < 1 / 6) return p + (q - p) * 6 * tt
    if (tt < 1 / 2) return q
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6
    return p
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  return toHex(hue(p, q, h + 1 / 3) * 255, hue(p, q, h) * 255, hue(p, q, h - 1 / 3) * 255)
}

/** Darkens (keeping hue and saturation) until the colour reaches `target` contrast against white. */
export function suggestDarker(hex: string, target = AA_TEXT): string {
  const [h, s, l0] = rgbToHsl(...rgb(hex))
  for (let l = l0; l >= 0; l -= 0.01) {
    const candidate = hslToHex(h, s, l)
    if (contrastRatio(candidate, WHITE) >= target + 0.05) return candidate
  }
  return INK
}

/** Derived brand colours (plan §5.1): the tenant sets only the accent; ink and on-brand text are computed. */
export function deriveBrand(accent: string): {
  brand: string
  brandInk: string
  onBrand: string
  ratio: number
  passes: boolean
} {
  const ratio = contrastRatio(accent, WHITE)
  const passes = ratio >= AA_TEXT
  return {
    brand: accent,
    brandInk: passes ? accent : suggestDarker(accent),
    onBrand: passes ? WHITE : contrastRatio(accent, INK) >= AA_TEXT ? INK : WHITE,
    ratio,
    passes,
  }
}
