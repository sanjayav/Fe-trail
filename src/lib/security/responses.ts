/**
 * Responses and messages for rate-limited requests.
 */
import { getTranslations } from 'next-intl/server'
import type { RateLimitResult } from '@/lib/rate-limit'

/** 429 JSON for API routes, with Retry-After. */
export function tooManyRequests(r: Pick<RateLimitResult, 'retryAfterSec' | 'resetAt'>): Response {
  return Response.json(
    { error: 'rate_limited', retryAfter: r.retryAfterSec },
    {
      status: 429,
      headers: {
        'Retry-After': String(r.retryAfterSec),
        'Cache-Control': 'no-store',
      },
    },
  )
}

/** Translated "too many requests" for server actions (auth.errors.tooManyRequests). */
export async function tooManyRequestsMessage(): Promise<string> {
  try {
    const t = await getTranslations('auth.errors')
    return t('tooManyRequests')
  } catch {
    return 'Too many requests. Please wait a moment and try again.'
  }
}
