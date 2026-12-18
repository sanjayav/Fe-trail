/**
 * Session token helpers — edge-safe (jose only), shared by middleware and session.ts.
 *
 * Cookie `ft_session` = HS256 JWT `{ sub: userId, sv: sessionVersion, iss, iat, exp }`, 7 days,
 * signed with SESSION_SECRET (≥ 32 chars). `sv` is compared with `users.session_version` on every
 * request (session.ts), so bumping that column revokes every token of the user; tokens issued
 * before `sv` existed count as version 0.
 */
import { SignJWT, jwtVerify } from 'jose'

export const SESSION_COOKIE = 'ft_session'
export const TENANT_COOKIE = 'ft_tenant'
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7
const ISSUER = 'fe-trail'
export const MIN_SECRET_LENGTH = 32

/** Throws (without echoing the value) when SESSION_SECRET is missing or shorter than 32 chars. */
export function assertSessionSecret(s: string | undefined = process.env.SESSION_SECRET): void {
  if (!s || s.length < MIN_SECRET_LENGTH) {
    throw new Error(`SESSION_SECRET must be set to at least ${MIN_SECRET_LENGTH} characters`)
  }
}

function secretKey(): Uint8Array {
  assertSessionSecret()
  return new TextEncoder().encode(process.env.SESSION_SECRET)
}

export interface SessionClaims {
  userId: string
  /** session version the token was issued for (0 when absent) */
  sv: number
  /** issued-at, seconds since the epoch */
  iat: number
}

export async function signSessionToken(userId: string, sessionVersion = 0): Promise<string> {
  return new SignJWT({ sv: sessionVersion })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId)
    .setIssuer(ISSUER)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(secretKey())
}

/** Claims of a valid token, or null for a missing / invalid / expired one. */
export async function verifySessionClaims(token: string | undefined | null): Promise<SessionClaims | null> {
  if (!token) return null
  try {
    const { payload } = await jwtVerify(token, secretKey(), {
      algorithms: ['HS256'],
      issuer: ISSUER,
      requiredClaims: ['sub', 'iat', 'exp'],
    })
    if (typeof payload.sub !== 'string' || payload.sub.length === 0) return null
    const sv = typeof payload.sv === 'number' && Number.isInteger(payload.sv) && payload.sv >= 0 ? payload.sv : 0
    return { userId: payload.sub, sv, iat: typeof payload.iat === 'number' ? payload.iat : 0 }
  } catch {
    return null
  }
}

/** Returns the user id, or null for a missing / invalid / expired token. */
export async function verifySessionToken(token: string | undefined | null): Promise<string | null> {
  return (await verifySessionClaims(token))?.userId ?? null
}

/**
 * Of several `ft_session` values (host-only + shared-domain variants), the valid one issued last.
 * Returns null when none is valid.
 */
export async function newestValidToken(tokens: string[]): Promise<{ token: string; claims: SessionClaims } | null> {
  let best: { token: string; claims: SessionClaims } | null = null
  for (const token of tokens) {
    const claims = await verifySessionClaims(token)
    if (claims && (!best || claims.iat > best.claims.iat)) best = { token, claims }
  }
  return best
}

export function sessionCookieOptions(opts: { persistent?: boolean } = {}) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    // "Keep me signed in" off → a browser-session cookie (the JWT still expires after 7 days).
    ...(opts.persistent === false ? {} : { maxAge: SESSION_TTL_SECONDS }),
  }
}
