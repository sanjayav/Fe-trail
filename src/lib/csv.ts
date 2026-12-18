/**
 * One CSV cell, RFC 4180 quoted, with spreadsheet formula-injection neutralised
 * (cells starting with = + - @ tab CR are prefixed with an apostrophe).
 * Negative numbers are emitted as numbers, not text.
 */
export function csvCell(v: unknown, opts: { decimals?: number } = {}): string {
  if (v === null || v === undefined) return ''
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) return ''
    return Number.isInteger(v) || opts.decimals === undefined ? String(v) : v.toFixed(opts.decimals)
  }
  let s = v instanceof Date ? v.toISOString() : String(v)
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
