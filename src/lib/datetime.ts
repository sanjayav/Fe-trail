/**
 * The operator's business time zone. Server-rendered dates must not depend on the
 * host's TZ (Vercel runs in UTC), so every date formatter passes this explicitly.
 * Matches next-intl's `timeZone` in src/i18n/request.ts.
 */
export const APP_TIME_ZONE = 'Asia/Shanghai'
