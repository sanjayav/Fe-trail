/**
 * Content type from the file's first bytes (magic numbers), never from the client-sent MIME.
 * Pure (no `next/*`).
 */

export type SniffedType =
  | 'application/pdf'
  | 'image/png'
  | 'image/jpeg'
  | 'image/gif'
  | 'image/webp'
  | 'image/svg+xml'
  | 'application/zip'
  | 'text/plain'
  | null

const startsWith = (b: Uint8Array, sig: number[], offset = 0) => sig.every((v, i) => b[offset + i] === v)

/** Best-effort detection of the types we serve inline (and zip containers for Office files). */
export function sniffType(bytes: Uint8Array): SniffedType {
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return 'application/pdf' // %PDF-
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png'
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg'
  if (startsWith(bytes, [0x47, 0x49, 0x46, 0x38])) return 'image/gif' // GIF8
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) return 'image/webp'
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) return 'application/zip' // docx / xlsx / zip
  const head = new TextDecoder('utf-8', { fatal: false }).decode(bytes.subarray(0, 1024)).replace(/^﻿/, '').trimStart()
  if (/^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE svg[^>]*>\s*)?<svg[\s>]/i.test(head)) return 'image/svg+xml'
  if (looksLikeText(bytes.subarray(0, 4096))) return 'text/plain'
  return null
}

function looksLikeText(b: Uint8Array): boolean {
  if (b.length === 0) return false
  for (const c of b) {
    if (c === 0) return false
    if (c < 0x09 || (c > 0x0d && c < 0x20 && c !== 0x1b)) return false
  }
  return true
}

/** Office Open XML / ODF types that legitimately arrive as zip containers. */
const ZIP_BASED = new Set([
  'application/zip',
  'application/x-zip-compressed',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.oasis.opendocument.text',
  'application/vnd.oasis.opendocument.spreadsheet',
])

/** Text formats whose bytes we can't tell apart: allowed when the bytes are plain text. */
const TEXT_BASED = new Set(['text/plain', 'text/csv', 'application/json', 'application/xml', 'text/xml'])

/**
 * The MIME type to store for an upload: the client's claim when the bytes agree with it,
 * otherwise what the bytes are (or `application/octet-stream`, which is always downloaded).
 * Never returns an inline-renderable type the bytes don't support.
 */
export function trustedMime(claimed: string, bytes: Uint8Array): string {
  const sniffed = sniffType(bytes)
  const c = (claimed || '').toLowerCase().split(';')[0]!.trim()
  if (sniffed === 'image/svg+xml' || sniffed === 'application/pdf' || sniffed?.startsWith('image/')) return sniffed
  if (sniffed === 'application/zip') return ZIP_BASED.has(c) ? c : 'application/zip'
  if (sniffed === 'text/plain') return TEXT_BASED.has(c) ? c : 'text/plain'
  // Unknown binary: keep a non-renderable claim (e.g. legacy .xls / .doc), never an image or PDF.
  if (c && !c.startsWith('image/') && !c.startsWith('text/html') && c !== 'application/pdf' && !c.includes('xml'))
    return /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/.test(c) ? c : 'application/octet-stream'
  return 'application/octet-stream'
}
