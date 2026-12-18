/**
 * The client IP used for rate limiting. Pure (no `next/*`).
 *
 * Trust model: on Vercel the edge network sets `x-forwarded-for` (and `x-real-ip`) itself and
 * overwrites whatever the client sent, so the FIRST entry of `x-forwarded-for` is the real client.
 * When the app moves behind another proxy (Alibaba / Tencent Cloud SLB, nginx), that proxy must
 * likewise overwrite `x-forwarded-for` rather than append to a client-supplied value; otherwise a
 * client can choose its own rate-limit bucket.
 */
export interface HeaderReader {
  get(name: string): string | null
}

const MAX_LEN = 64

export function clientIpFrom(h: HeaderReader): string {
  const candidates = [h.get('x-vercel-forwarded-for'), h.get('x-forwarded-for'), h.get('x-real-ip')]
  for (const raw of candidates) {
    const first = raw?.split(',')[0]?.trim()
    if (first && /^[0-9a-fA-F:.[\]]+$/.test(first)) return first.slice(0, MAX_LEN)
  }
  return 'unknown'
}
