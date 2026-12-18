/**
 * Fe Trail type system (plan §5.1, option A — all SIL OFL).
 *
 * `next/font/google` downloads the files at BUILD time and self-hosts them from
 * /_next/static, so the browser never calls Google (required for mainland China).
 *
 * TODO(brand): STK Bureau Serif / Sans (licensed, option B) will replace
 * Newsreader / Geist via `next/font/local` once the web-app licence is confirmed.
 * Swapping is a change to this file only — components consume the CSS variables.
 *
 * Variables exposed on <html>:
 *   --font-newsreader / --font-geist / --font-geist-mono  (raw faces)
 *   --font-serif-sc / --font-sans-sc                      (Source Han / Noto SC)
 * tokens.css composes them into the stacks --font-serif, --font-sans, --font-mono
 * (latin face first, SC face second, system CJK fallbacks last).
 */
import { Geist, Geist_Mono, Newsreader, Noto_Sans_SC, Noto_Serif_SC } from 'next/font/google'

/** Variable weight + optical-size axis: display sizes get the tighter, high-contrast cut. */
export const serif = Newsreader({
  subsets: ['latin', 'latin-ext'],
  style: ['normal', 'italic'],
  axes: ['opsz'],
  display: 'swap',
  variable: '--font-newsreader',
})

export const sans = Geist({
  subsets: ['latin', 'latin-ext'],
  display: 'swap',
  variable: '--font-geist',
})

export const mono = Geist_Mono({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-geist-mono',
})

/** CJK faces: ~100 unicode-range slices; a page only downloads the slices it renders. */
export const serifSc = Noto_Serif_SC({
  subsets: ['latin'],
  weight: ['400', '500'],
  display: 'swap',
  preload: false,
  variable: '--font-serif-sc',
})

export const sansSc = Noto_Sans_SC({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  display: 'swap',
  preload: false,
  variable: '--font-sans-sc',
})

export const fontVariables = [serif.variable, sans.variable, mono.variable, serifSc.variable, sansSc.variable].join(' ')
