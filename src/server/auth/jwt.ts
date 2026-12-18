/**
 * Session token helpers — edge-safe (jose only), shared by middleware and session.ts.
 * Cookie `ft_session` = HS256 JWT `{ sub: userId }`, 7 days, signed with SESSION_SECRET.
 */
import { SignJWT, jwtVerify } from 'jose'

export const SESSION_COOKIE = 'ft_session'
export const TENANT_COOKIE = 'ft_tenant'
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7
const ISSUER = 'fe-trail'

function secretKey(): Uint8Array {
  const s = process.env.SESSION_SECRET
  if (!s || s.length < 32) throw new Error('SESSION_SECRET must be set (≥ 32 chars)')
  return new TextEncoder().encode(s)
}

export async function signSessionToken(userId: string): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId)
    .setIssuer(ISSUER)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(secretKey())
}

/** Returns the user id, or null for a missing / invalid / expired token. */
export async function verifySessionToken(token: string | undefined | null): Promise<string | null> {
  if (!token) return null
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ['HS256'], issuer: ISSUER })
    return typeof payload.sub === 'string' && payload.sub.length > 0 ? payload.sub : null
  } catch {
    return null
  }
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  }
}
