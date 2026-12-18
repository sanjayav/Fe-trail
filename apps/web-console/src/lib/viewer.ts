/**
 * Where the public passport viewer (apps/web-public) lives. The console has no
 * /dpp or /api/demo-export routes of its own, so every "open in viewer" or
 * export link must be absolute.
 *
 * Production passports resolve on the HZL passport domain (the same host the
 * GS1 Digital Links and did:web identifiers use); in local dev the viewer runs
 * on :3000. Override with NEXT_PUBLIC_VIEWER_BASE_URL (or the older
 * NEXT_PUBLIC_RESOLVER_BASE_URL).
 */
export const VIEWER_BASE: string =
  process.env.NEXT_PUBLIC_VIEWER_BASE_URL ??
  process.env.NEXT_PUBLIC_RESOLVER_BASE_URL ??
  (process.env.NODE_ENV === 'development'
    ? 'http://localhost:3000'
    : 'https://passport.hzlindia.com')

/** Public viewer page for a passport. */
export function viewerUrl(upi: string): string {
  return `${VIEWER_BASE}/dpp/${upi}`
}

/** Download served by web-public: dpp.json · credential.vc.json · qr.svg · report.pdf */
export function exportUrl(
  upi: string,
  file: 'dpp.json' | 'credential.vc.json' | 'qr.svg' | 'report.pdf',
): string {
  return `${VIEWER_BASE}/api/demo-export/${encodeURIComponent(upi)}/${file}`
}
