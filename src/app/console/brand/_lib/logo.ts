/**
 * Logo upload limits, shared by the client picker and the server action.
 * Server actions accept ~1 MB request bodies by default, and both logo slots can
 * be sent in one save, so each logo is capped well below that.
 */
export const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'] as const
export const LOGO_MAX_BYTES = 400 * 1024

export function isAllowedLogoType(type: string): boolean {
  return (LOGO_TYPES as readonly string[]).includes(type)
}
