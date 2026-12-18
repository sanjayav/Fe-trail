/**
 * Every rate limit in one place. Windows are fixed; see src/lib/rate-limit.ts.
 * Sign-in counts FAILED attempts only; everything else counts every call.
 */
import type { RateLimitRule } from '@/lib/rate-limit'

const MIN = 60
const HOUR = 60 * MIN

export const LIMITS = {
  /** failed sign-ins for one email from one IP */
  signInPair: { bucket: 'signin:pair', limit: 8, windowSec: 15 * MIN },
  /** failed sign-ins from one IP, any email */
  signInIp: { bucket: 'signin:ip', limit: 40, windowSec: 15 * MIN },
  signUpIp: { bucket: 'signup:ip', limit: 5, windowSec: HOUR },
  leadIp: { bucket: 'lead:ip', limit: 5, windowSec: 10 * MIN },
  inviteAcceptIp: { bucket: 'invite:ip', limit: 15, windowSec: 15 * MIN },
  /** command palette search, per user */
  search: { bucket: 'search:user', limit: 120, windowSec: MIN },
  /** public passport APIs (verify, body.json, qr.svg), per IP */
  passportApi: { bucket: 'passport-api:ip', limit: 120, windowSec: MIN },
  copilot: { bucket: 'copilot:user', limit: 30, windowSec: HOUR },
  accessRequest: { bucket: 'access-request:user', limit: 20, windowSec: HOUR },
  upload: { bucket: 'upload:user', limit: 120, windowSec: 10 * MIN },
} as const satisfies Record<string, RateLimitRule>
