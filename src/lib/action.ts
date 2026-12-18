/** Standard result shape for every server action (used with React's useActionState). */
export type ActionResult<T = undefined> =
  { ok: true; message?: string; data?: T } | { ok: false; error: string; fieldErrors?: Record<string, string> }

export const initialActionState: ActionResult = { ok: true }

export function fail(error: string, fieldErrors?: Record<string, string>): ActionResult<never> {
  return { ok: false, error, fieldErrors }
}
export function ok<T>(data?: T, message?: string): ActionResult<T> {
  return { ok: true, data, message }
}
