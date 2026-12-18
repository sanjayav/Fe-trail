/**
 * Type-level token catalogue. Mirrors the CSS custom properties in tokens.css.
 *
 * Use these constants for non-CSS contexts (e.g. SVG fills, charts, OG images).
 * For everything CSS-renderable, prefer the CSS variables directly so theme
 * switching works automatically.
 */

export const ENTERPRISE_TOKENS = {
  color: {
    ink: '#0A0A0A',
    inkSoft: '#404040',
    graphite: '#6B7280',
    silver: '#D1D5DB',
    fog: '#F3F4F6',
    paper: '#FFFFFF',
    cream: '#FAFAF7',
    accent: '#0F4C81',
    accentSoft: '#E6EEF7',
    green: '#10B981',
    amber: '#F59E0B',
    red: '#EF4444',
  },
  font: {
    display: "'Inter', ui-sans-serif, system-ui, sans-serif",
    body: "'Inter', ui-sans-serif, system-ui, sans-serif",
    mono: "'JetBrains Mono', ui-monospace, monospace",
  },
  motion: { fast: 150, base: 240, hero: 480 },
} as const

export const EDITORIAL_TOKENS = {
  color: {
    ink: '#0A0908',
    inkSoft: '#1F1B16',
    graphite: '#6B6055',
    paper: '#F5F1E8',
    paperSoft: '#EDE6D6',
    paperMuted: '#DDD3BD',
    gold: '#D4A574',
    goldDeep: '#B8895A',
    goldSoft: '#F2E2C4',
    green: '#5A7A3A',
  },
  font: {
    display: "'Fraunces', ui-serif, Georgia, serif",
    body: "'Geist', ui-sans-serif, system-ui, sans-serif",
    mono: "'JetBrains Mono', ui-monospace, monospace",
  },
  motion: { fast: 200, base: 400, hero: 1200, barFill: 1600, orchestrated: 3000 },
  carbon: {
    bauxiteMining: '#8B7355',
    bauxiteTransport: '#9C8569',
    aluminaProduction: '#B89968',
    aluminaTransport: '#C4A574',
    anodeProduction: '#D4A574',
    electricity: '#E0B584',
    electrolysis: '#EBC494',
    casting: '#F5D4A4',
  },
} as const

/**
 * c6trail-obsidian — the default theme for every surface (VolTrail "Layered
 * Obsidian"). Mirrors the `[data-theme='c6trail-obsidian']` block in
 * tokens.css for contexts that can't read CSS variables (OG images, PDF
 * renderers, canvas charts). Keep in lock-step with tokens.css.
 */
export const OBSIDIAN_TOKENS = {
  surface: {
    page: '#0a0a0f',
    card: '#101018',
    recessed: '#16161f',
    hover: '#1e1e28',
    strongest: '#262630',
    border: 'rgba(255, 255, 255, 0.09)',
    borderStrong: 'rgba(255, 255, 255, 0.16)',
    divider: 'rgba(255, 255, 255, 0.06)',
  },
  fg: {
    default: '#f4f2ee',
    muted: '#c4c2cc',
    subtle: '#a09ea9',
    faint: '#74727d',
    onAccent: '#06120c',
  },
  color: {
    accent: '#3dbf8a',
    accentHover: '#34a97a',
    accentDeep: '#0e7c5a',
    trailAmber: '#e3b15a',
    zinc: '#a9b4bd',
  },
  status: {
    success: { bg: 'rgba(74, 222, 128, 0.12)', fg: '#6ee69b' },
    warn: { bg: 'rgba(245, 183, 49, 0.12)', fg: '#f5c45a' },
    danger: { bg: 'rgba(239, 100, 97, 0.12)', fg: '#f3807d' },
    info: { bg: 'rgba(96, 165, 250, 0.12)', fg: '#8bbcfb' },
    neutral: { bg: 'rgba(255, 255, 255, 0.06)', fg: '#c4c2cc' },
  },
  /** Data-viz series, accent first. Navy is never a series colour on dark. */
  chart: ['#3dbf8a', '#7fa7e0', '#e3b15a', '#a9b4bd', '#c7a0e8'],
  font: {
    display: "'Outfit', ui-sans-serif, system-ui, sans-serif",
    body: "'Plus Jakarta Sans', ui-sans-serif, system-ui, sans-serif",
    mono: "'JetBrains Mono', ui-monospace, 'SF Mono', Menlo, monospace",
  },
  radius: { sm: 6, md: 8, lg: 12, xl: 16 },
  motion: { fast: 150, base: 220, hero: 400 },
} as const

/** Spacing scale · 4px base, multiples allowed (§4.4) */
export const SPACING = [4, 8, 12, 16, 24, 32, 48, 64, 96, 128, 192] as const

export type Spacing = (typeof SPACING)[number]
export type EnterpriseToken = typeof ENTERPRISE_TOKENS
export type EditorialToken = typeof EDITORIAL_TOKENS
export type ObsidianToken = typeof OBSIDIAN_TOKENS
