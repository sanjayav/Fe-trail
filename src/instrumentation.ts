/**
 * Runs once when a server instance starts (Node and edge runtimes).
 * Fails fast in production when the session secret is missing or too short, instead of
 * failing on the first sign-in. The error names the variable, never its value.
 */
export async function register() {
  if (process.env.NODE_ENV !== 'production') return
  const { assertSessionSecret } = await import('./server/auth/jwt')
  assertSessionSecret()
}
