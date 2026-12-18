/**
 * SVG upload hygiene. Pure (no `next/*`).
 *
 * SVG is XML that can carry script. Uploaded SVGs are sanitised before they are stored: script
 * and other active elements are removed, as are event-handler attributes and `javascript:` /
 * non-image `data:` URLs. Served SVGs additionally get a `sandbox` CSP (see files.ts), so this is
 * the second of two layers, not the only one.
 */

/** Elements removed together with their content. */
const ACTIVE_ELEMENTS = [
  'script',
  'foreignObject',
  'iframe',
  'embed',
  'object',
  'handler',
  'listener',
  'set',
  'animate',
]

/** True when the SVG text contains anything that can execute or load active content. */
export function svgHasActiveContent(svg: string): boolean {
  return (
    new RegExp(`<\\s*(${ACTIVE_ELEMENTS.join('|')})\\b`, 'i').test(svg) ||
    /\son[a-z]+\s*=/i.test(svg) ||
    /(?:href|src|xlink:href|action|formaction)\s*=\s*["']?\s*(?:javascript|vbscript|data:(?!image\/(?:png|jpe?g|gif|webp)))/i.test(
      svg,
    ) ||
    /<!ENTITY/i.test(svg) ||
    /<\?xml-stylesheet/i.test(svg)
  )
}

/** Remove active content from an SVG document. Idempotent; safe on already-clean input. */
export function sanitizeSvg(svg: string): string {
  let out = svg
  // DOCTYPE / entity declarations (XXE, billion laughs) and stylesheet PIs.
  out = out.replace(/<!DOCTYPE[\s\S]*?(\[[\s\S]*?\])?\s*>/gi, '')
  out = out.replace(/<\?xml-stylesheet[\s\S]*?\?>/gi, '')
  for (const el of ACTIVE_ELEMENTS) {
    // Paired element with content, then any self-closing / stray opening or closing tag.
    out = out.replace(new RegExp(`<\\s*${el}\\b[\\s\\S]*?<\\s*/\\s*${el}\\s*>`, 'gi'), '')
    out = out.replace(new RegExp(`<\\s*/?\\s*${el}\\b[^>]*>`, 'gi'), '')
  }
  // Event handler attributes: on*="…", on*='…', on*=bare
  out = out.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
  // Dangerous URLs in link-ish attributes.
  out = out.replace(
    /(\s(?:href|src|xlink:href|action|formaction)\s*=\s*)(?:"\s*(?:javascript|vbscript|data:(?!image\/(?:png|jpe?g|gif|webp)))[^"]*"|'\s*(?:javascript|vbscript|data:(?!image\/(?:png|jpe?g|gif|webp)))[^']*'|(?:javascript|vbscript):[^\s>]*)/gi,
    '$1"#"',
  )
  // Loop until stable so nested tricks like <scr<script>ipt> don't survive one pass.
  return out === svg ? out : sanitizeSvg(out)
}
