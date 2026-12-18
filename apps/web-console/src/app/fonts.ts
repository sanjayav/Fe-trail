import { JetBrains_Mono, Outfit, Plus_Jakarta_Sans } from 'next/font/google'

/**
 * VolTrail-family type system (see the c6trail-obsidian block in
 * @dpp/ui/tokens.css): Outfit for display, Plus Jakarta Sans for UI and body,
 * JetBrains Mono for identifiers. Self-hosted by next/font so text paints
 * with the right face on first render (no FOUT, no runtime Google request).
 * next/font loaders must live in app code, so web-console and web-public each
 * keep an identical copy of this file.
 */
export const outfit = Outfit({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-outfit',
  display: 'swap',
})

export const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-jakarta',
  display: 'swap',
})

export const jetbrains = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-jetbrains',
  display: 'swap',
})

export const fontVariables = `${outfit.variable} ${jakarta.variable} ${jetbrains.variable}`
