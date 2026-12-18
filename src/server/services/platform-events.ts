/**
 * Platform activity feed (admin /admin/activity). Best-effort: a failure here
 * is logged and never breaks the caller's flow (e.g. sign-in).
 *
 * Pure server code — no `next/*` imports.
 */
import { db } from '@/server/db/client'
import { platformEvents } from '@/server/db/schema'
import type { DbOrTx } from './audit'

export type PlatformEventType =
  | 'login'
  | 'lead_created'
  | 'lead_status_changed'
  | 'tenant_provisioned'
  | 'invitation_sent'
  | 'invitation_accepted'
  | 'passport_published'
  | 'plan_changed'
  | (string & {})

export interface PlatformEventInput {
  tenantId?: string | null
  actorUserId?: string | null
  type: PlatformEventType
  summary: string
  data?: Record<string, unknown> | null
  /** seed back-dating only */
  createdAt?: Date
}

export async function recordPlatformEvent(input: PlatformEventInput, tx?: DbOrTx): Promise<void> {
  try {
    await (tx ?? db).insert(platformEvents).values({
      tenantId: input.tenantId ?? null,
      actorUserId: input.actorUserId ?? null,
      type: input.type,
      summary: input.summary,
      data: input.data ?? null,
      ...(input.createdAt ? { createdAt: input.createdAt } : {}),
    })
  } catch (err) {
    console.error('[platform-events] failed to record', input.type, err)
  }
}
