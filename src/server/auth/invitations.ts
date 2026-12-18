/**
 * Invitations — token generation and lookup (NOT a 'use server' module).
 *
 * The raw token (32 random bytes, base64url) only ever lives in the invite URL;
 * the database keeps its sha256. Invitations expire after 14 days.
 * Callers (ORG team page, CATALOG supplier invite) write their own audit entry.
 */
import { randomBytes } from 'node:crypto'
import { and, eq, gt, isNull } from 'drizzle-orm'
import { db } from '@/server/db/client'
import {
  invitations,
  parties,
  tenants,
  type Locale,
  type MembershipKind,
  type RoleKey,
  type ScopeType,
} from '@/server/db/schema'
import { sha256Hex } from '@/server/trust/sign'
import type { DbOrTx } from '@/server/services/audit'

export const INVITE_TTL_DAYS = 14

export function hashInviteToken(token: string): string {
  return sha256Hex(token)
}

export function inviteUrl(token: string): string {
  const base = (process.env.PUBLIC_BASE_URL ?? 'http://localhost:3100').replace(/\/+$/, '')
  return `${base}/invite/${token}`
}

export interface CreateInvitationInput {
  tenantId: string
  invitedBy: string | null
  email: string
  name?: string | null
  role: RoleKey
  scopeType?: ScopeType
  scopeId?: string | null
  partyId?: string | null
  kind?: MembershipKind
  locale?: Locale
}

export async function createInvitation(
  input: CreateInvitationInput,
  tx?: DbOrTx,
): Promise<{ id: string; token: string; url: string; expiresAt: Date }> {
  const token = randomBytes(32).toString('base64url')
  const expiresAt = new Date(Date.now() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000)
  const [row] = await (tx ?? db)
    .insert(invitations)
    .values({
      tenantId: input.tenantId,
      email: input.email.trim().toLowerCase(),
      name: input.name ?? null,
      role: input.role,
      scopeType: input.scopeType ?? 'org',
      scopeId: input.scopeId ?? null,
      partyId: input.partyId ?? null,
      kind: input.kind ?? (input.partyId ? 'supplier' : 'internal'),
      tokenHash: hashInviteToken(token),
      invitedBy: input.invitedBy,
      locale: input.locale ?? 'zh-CN',
      expiresAt,
    })
    .returning({ id: invitations.id })
  return { id: row!.id, token, url: inviteUrl(token), expiresAt }
}

/** Pending (unaccepted, unexpired) invitation for a raw token, with tenant / party names for the invite page. */
export async function getInvitationByToken(token: string) {
  if (!token || token.length < 20 || token.length > 200) return null
  const [row] = await db
    .select({
      invitation: invitations,
      tenantName: tenants.name,
      tenantNameZh: tenants.nameZh,
      partyName: parties.name,
      partyNameZh: parties.nameZh,
    })
    .from(invitations)
    .innerJoin(tenants, eq(tenants.id, invitations.tenantId))
    .leftJoin(parties, eq(parties.id, invitations.partyId))
    .where(
      and(
        eq(invitations.tokenHash, hashInviteToken(token)),
        isNull(invitations.acceptedAt),
        gt(invitations.expiresAt, new Date()),
      ),
    )
    .limit(1)
  return row ?? null
}
