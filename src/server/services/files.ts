/**
 * File storage (Postgres bytea for the pilot; moves behind an S3-compatible
 * interface later). Files are content-addressed by sha256 for evidence integrity.
 *
 * Upload hygiene: the stored MIME type comes from the file's magic bytes, not the client's
 * claim (src/lib/security/sniff.ts); SVGs are stripped of active content
 * (src/lib/security/svg.ts); uploads are rate-limited per user. Serving: only images render
 * inline, everything else downloads, always with `nosniff` and a sandbox CSP.
 *
 * Pure server code — no `next/*` imports.
 */
import { and, eq, inArray, or } from 'drizzle-orm'
import { rateLimit } from '@/lib/rate-limit'
import { LIMITS } from '@/lib/security/limits'
import { trustedMime } from '@/lib/security/sniff'
import { sanitizeSvg } from '@/lib/security/svg'
import { db } from '@/server/db/client'
import { brandThemes, certificates, dataPoints, files, memberships, users } from '@/server/db/schema'
import { sha256Hex } from '@/server/trust/sign'
import type { DbOrTx } from './audit'

export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export class UploadError extends Error {
  constructor(public code: 'empty' | 'too_large' | 'rate_limited') {
    super(code)
  }
}

/** Bytes and MIME type as they will be stored: type from magic bytes, SVG sanitised. */
export function prepareUpload(claimedMime: string, bytes: Buffer): { mime: string; bytes: Buffer } {
  const mime = trustedMime(claimedMime, bytes)
  if (mime !== 'image/svg+xml') return { mime, bytes }
  const text = bytes.toString('utf8')
  const clean = sanitizeSvg(text)
  return { mime, bytes: clean === text ? bytes : Buffer.from(clean, 'utf8') }
}

export interface SavedFile {
  id: string
  sha256: string
  name: string
}

/** Store raw bytes (used by saveUpload and by the seed). */
export async function saveBytes(
  input: { tenantId: string | null; uploadedBy: string | null; name: string; mime: string; bytes: Buffer },
  tx?: DbOrTx,
): Promise<SavedFile> {
  if (input.bytes.length === 0) throw new UploadError('empty')
  if (input.bytes.length > MAX_UPLOAD_BYTES) throw new UploadError('too_large')
  const prepared = prepareUpload(input.mime, input.bytes)
  if (prepared.bytes.length === 0) throw new UploadError('empty')
  const sha256 = sha256Hex(prepared.bytes)
  const name = sanitiseName(input.name)
  const [row] = await (tx ?? db)
    .insert(files)
    .values({
      tenantId: input.tenantId,
      name,
      mime: prepared.mime,
      size: prepared.bytes.length,
      sha256,
      bytes: prepared.bytes,
      uploadedBy: input.uploadedBy,
    })
    .returning({ id: files.id })
  return { id: row!.id, sha256, name }
}

export async function saveUpload(input: { tenantId: string; uploadedBy: string; file: File }): Promise<SavedFile> {
  const { file } = input
  if (file.size === 0) throw new UploadError('empty')
  if (file.size > MAX_UPLOAD_BYTES) throw new UploadError('too_large')
  if (!(await rateLimit(LIMITS.upload, input.uploadedBy)).ok) throw new UploadError('rate_limited')
  const bytes = Buffer.from(await file.arrayBuffer())
  return saveBytes({ tenantId: input.tenantId, uploadedBy: input.uploadedBy, name: file.name, mime: file.type, bytes })
}

function sanitiseName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? 'file'
  // keep CJK and common punctuation; strip control chars and quotes
  const clean = base.replace(/[\u0000-\u001f\u007f"<>]/g, '').trim()
  return (clean || 'file').slice(0, 200)
}

export async function getFile(id: string) {
  if (!UUID_RE.test(id)) return null
  const [row] = await db.select().from(files).where(eq(files.id, id)).limit(1)
  return row ?? null
}

/** Only the bytes: load them after access has been checked against getFileMeta(). */
export async function getFileBytes(id: string): Promise<Buffer | null> {
  if (!UUID_RE.test(id)) return null
  const [row] = await db.select({ bytes: files.bytes }).from(files).where(eq(files.id, id)).limit(1)
  return row?.bytes ?? null
}

export async function getFileMeta(id: string) {
  if (!UUID_RE.test(id)) return null
  const [row] = await db
    .select({
      id: files.id,
      tenantId: files.tenantId,
      name: files.name,
      mime: files.mime,
      size: files.size,
      sha256: files.sha256,
      uploadedBy: files.uploadedBy,
      createdAt: files.createdAt,
    })
    .from(files)
    .where(eq(files.id, id))
    .limit(1)
  return row ?? null
}

/** True when the file is referenced by any tenant's brand theme (public brand asset). */
export async function isBrandAsset(fileId: string): Promise<boolean> {
  if (!UUID_RE.test(fileId)) return false
  const [row] = await db
    .select({ t: brandThemes.tenantId })
    .from(brandThemes)
    .where(
      or(
        eq(brandThemes.logoFileId, fileId),
        eq(brandThemes.logoDarkFileId, fileId),
        eq(brandThemes.coverFileId, fileId),
      ),
    )
    .limit(1)
  return Boolean(row)
}

/**
 * Access rule for /api/files/[id]:
 *  - platform owner: yes
 *  - internal member of the file's tenant: yes
 *  - external member (supplier / lab / verifier / customer) of that tenant:
 *    their own uploads, uploads by colleagues of the same party, evidence their
 *    party submitted, certificates about their party; customers additionally
 *    see evidence files (MTC etc.) attached to data points (legitimate-interest tier).
 */
export async function canAccessFile(
  userId: string,
  platformRole: 'owner' | 'partner' | null,
  file: { id: string; tenantId: string | null; uploadedBy: string | null },
): Promise<boolean> {
  if (platformRole === 'owner') return true
  if (!file.tenantId) return false
  const [m] = await db
    .select({ kind: memberships.kind, partyId: memberships.partyId })
    .from(memberships)
    .where(
      and(eq(memberships.tenantId, file.tenantId), eq(memberships.userId, userId), eq(memberships.status, 'active')),
    )
    .limit(1)
  if (!m) return false
  if (m.kind === 'internal') return true
  if (file.uploadedBy === userId) return true
  if (!m.partyId) return false

  if (file.uploadedBy) {
    const [colleague] = await db
      .select({ u: memberships.userId })
      .from(memberships)
      .where(
        and(
          eq(memberships.tenantId, file.tenantId),
          eq(memberships.userId, file.uploadedBy),
          eq(memberships.partyId, m.partyId),
        ),
      )
      .limit(1)
    if (colleague) return true
  }
  const [dp] = await db
    .select({ id: dataPoints.id, party: dataPoints.submittedByPartyId })
    .from(dataPoints)
    .where(and(eq(dataPoints.tenantId, file.tenantId), eq(dataPoints.evidenceFileId, file.id)))
    .limit(1)
  if (dp && (dp.party === m.partyId || m.kind === 'customer')) return true
  const [cert] = await db
    .select({ id: certificates.id })
    .from(certificates)
    .where(
      and(
        eq(certificates.tenantId, file.tenantId),
        eq(certificates.fileId, file.id),
        eq(certificates.subjectId, m.partyId),
      ),
    )
    .limit(1)
  return Boolean(cert)
}

/** Display names of uploaders, for evidence lists. */
export async function uploaderNames(userIds: string[]): Promise<Record<string, string>> {
  const ids = [...new Set(userIds)].filter((x) => UUID_RE.test(x))
  if (!ids.length) return {}
  const rows = await db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, ids))
  return Object.fromEntries(rows.map((r) => [r.id, r.name]))
}

/** Images render inline (under the sandbox CSP below); everything else downloads as an attachment. */
const INLINE_MIME = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml'])

/** CSP for served uploads: nothing may load or run, and the document is sandboxed (SVG, HTML-ish files). */
export const FILE_CSP = "default-src 'none'; style-src 'unsafe-inline'; sandbox"

export function fileResponseHeaders(f: {
  name: string
  mime: string
  size: number
  sha256: string
}): Record<string, string> {
  const inline = INLINE_MIME.has(f.mime)
  const ascii = f.name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_')
  return {
    'Content-Type': f.mime,
    'Content-Length': String(f.size),
    'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(f.name)}`,
    ETag: `"${f.sha256}"`,
    'X-Content-Type-Options': 'nosniff',
    // SVGs (and anything mislabelled) can carry script: never let it run in our origin.
    'Content-Security-Policy': FILE_CSP,
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
  }
}
