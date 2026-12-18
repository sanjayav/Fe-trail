/**
 * Shared server-side handlers for task transitions. Console and portal server
 * actions wrap these with their own context (`requireTenant` / `requirePortal`)
 * and revalidation paths.
 */
import { getTranslations } from 'next-intl/server'
import { z } from 'zod'
import { fail, ok, type ActionResult } from '@/lib/action'
import type { TenantCtx } from '@/server/auth/session'
import { appendAudit } from '@/server/services/audit'
import { saveUpload } from '@/server/services/files'
import { ATTRIBUTE_BY_KEY, type AttributeDef } from '@/domain/datasets'
import {
  ancestors,
  delegateTask,
  descendants,
  getTask,
  reviewTask,
  sourceKindFor,
  submitTask,
  type SubmittedValue,
} from '@/server/services/tasks'
import { canDelegate, canReview, canSubmit } from './access'

const uuid = z.string().uuid()

function fileFrom(formData: FormData, name: string): File | null {
  const f = formData.get(name)
  if (f && typeof f === 'object' && 'size' in f && (f as File).size > 0) return f as File
  return null
}

function parseValue(attr: AttributeDef, raw: string): { ok: true; value: string | number | boolean } | { ok: false } {
  const s = raw.trim()
  switch (attr.type) {
    case 'number':
    case 'percent': {
      const n = Number(s.replace(',', '.'))
      if (!Number.isFinite(n)) return { ok: false }
      if (attr.type === 'percent' && (n < 0 || n > 100)) return { ok: false }
      return { ok: true, value: n }
    }
    case 'enum':
      return attr.options?.some((o) => o.value === s) ? { ok: true, value: s } : { ok: false }
    case 'date':
      return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) ? { ok: true, value: s } : { ok: false }
    case 'boolean':
      return { ok: true, value: s === 'true' || s === 'on' || s === '1' }
    default:
      return s.length <= 4000 ? { ok: true, value: s } : { ok: false }
  }
}

export async function handleSubmit(ctx: TenantCtx, formData: FormData): Promise<ActionResult<{ count: number }>> {
  const t = await getTranslations('tasks')
  const id = uuid.safeParse(formData.get('taskId'))
  if (!id.success) return fail(t('errors.invalid'))
  const task = await getTask(ctx.tenantId, id.data)
  if (!task) return fail(t('errors.notFound'))
  if (!canSubmit(ctx, task)) return fail(t('errors.forbidden'))

  const values: SubmittedValue[] = []
  const fieldErrors: Record<string, string> = {}
  for (const key of task.attributeKeys) {
    const attr = ATTRIBUTE_BY_KEY[key]
    if (!attr) continue
    try {
      const evidence = fileFrom(formData, `ev:${key}`)
      if (attr.type === 'file') {
        const f = fileFrom(formData, `val:${key}`)
        if (!f) continue
        const saved = await saveUpload({ tenantId: ctx.tenantId, uploadedBy: ctx.userId, file: f })
        values.push({ attributeKey: key, value: { fileId: saved.id, name: saved.name }, evidenceFileId: saved.id })
        continue
      }
      const raw = formData.get(`val:${key}`)
      if (typeof raw !== 'string' || raw.trim() === '') continue
      const parsed = parseValue(attr, raw)
      if (!parsed.ok) {
        fieldErrors[key] = t('errors.badValue')
        continue
      }
      const ev = evidence ? await saveUpload({ tenantId: ctx.tenantId, uploadedBy: ctx.userId, file: evidence }) : null
      values.push({ attributeKey: key, value: parsed.value, evidenceFileId: ev?.id ?? null })
    } catch {
      fieldErrors[key] = t('errors.upload')
    }
  }
  if (Object.keys(fieldErrors).length) return fail(t('errors.fixFields'), fieldErrors)
  if (values.length === 0) return fail(t('errors.nothingSubmitted'))

  const sourceKind = sourceKindFor(ctx.membership.kind)
  const res = await submitTask({
    tenantId: ctx.tenantId,
    task,
    values,
    sourceKind,
    userId: ctx.userId,
    partyId: ctx.membership.partyId,
    locale: ctx.locale,
  })
  await appendAudit({
    tenantId: ctx.tenantId,
    actorUserId: ctx.userId,
    action: 'task.submitted',
    entityType: 'task',
    entityId: task.id,
    data: {
      attributeKeys: values.map((v) => v.attributeKey),
      dataPointIds: res.dataPointIds,
      sourceKind,
      propagatedTo: res.propagatedTo,
    },
  })
  return ok({ count: values.length }, t('toast.submitted', { count: values.length }))
}

const delegateSchema = z.object({
  taskId: uuid,
  assignee: z.string().regex(/^(user|party):[0-9a-f-]{36}$/i),
  dueAt: z
    .string()
    .optional()
    .transform((v) => (v ? new Date(v) : null))
    .refine((d) => d === null || !Number.isNaN(d.getTime())),
  note: z.string().max(500).optional(),
})

export function parseAssignee(v: string): { type: 'user'; id: string } | { type: 'party'; id: string } {
  const [type, id] = v.split(':') as [string, string]
  return type === 'party' ? { type: 'party', id } : { type: 'user', id }
}

export async function handleDelegate(
  ctx: TenantCtx,
  formData: FormData,
  allowed: { users: { id: string }[]; parties: { id: string }[] },
): Promise<ActionResult<{ id: string }>> {
  const t = await getTranslations('tasks')
  const parsed = delegateSchema.safeParse({
    taskId: formData.get('taskId'),
    assignee: formData.get('assignee'),
    dueAt: formData.get('dueAt') || undefined,
  })
  if (!parsed.success) return fail(t('errors.invalid'), { assignee: t('errors.pickAssignee') })
  const task = await getTask(ctx.tenantId, parsed.data.taskId)
  if (!task) return fail(t('errors.notFound'))
  if (!canDelegate(ctx, task)) return fail(t('errors.forbidden'))
  const assignee = parseAssignee(parsed.data.assignee)
  const pool = assignee.type === 'user' ? allowed.users : allowed.parties
  if (!pool.some((p) => p.id === assignee.id)) return fail(t('errors.forbidden'))
  if (assignee.type === 'user' && assignee.id === ctx.userId) return fail(t('errors.selfDelegate'))

  const keys = formData.getAll('attributeKeys').filter((k): k is string => typeof k === 'string')
  const child = await delegateTask({
    tenantId: ctx.tenantId,
    parent: task,
    createdBy: ctx.userId,
    assignee,
    attributeKeys: keys,
    dueAt: parsed.data.dueAt,
  })
  await appendAudit({
    tenantId: ctx.tenantId,
    actorUserId: ctx.userId,
    action: 'task.delegated',
    entityType: 'task',
    entityId: child.id,
    data: { from: task.id, assignee },
  })
  return ok({ id: child.id }, t('toast.delegated'))
}

const reviewSchema = z.object({
  taskId: uuid,
  decision: z.enum(['accept', 'reject']),
  note: z
    .string()
    .trim()
    .max(1000)
    .transform((v) => (v === '' ? null : v)),
})

export async function handleReview(ctx: TenantCtx, formData: FormData): Promise<ActionResult> {
  const t = await getTranslations('tasks')
  const parsed = reviewSchema.safeParse({
    taskId: formData.get('taskId'),
    decision: formData.get('decision'),
    note: formData.get('note') ?? '',
  })
  if (!parsed.success) return fail(t('errors.invalid'))
  if (parsed.data.decision === 'reject' && !parsed.data.note)
    return fail(t('errors.noteRequired'), { note: t('errors.noteRequired') })
  const task = await getTask(ctx.tenantId, parsed.data.taskId)
  if (!task) return fail(t('errors.notFound'))
  if (!canReview(ctx, task)) return fail(t('errors.forbidden'))
  const res = await reviewTask({
    tenantId: ctx.tenantId,
    task,
    reviewerId: ctx.userId,
    decision: parsed.data.decision,
    note: parsed.data.note,
  })
  await appendAudit({
    tenantId: ctx.tenantId,
    actorUserId: ctx.userId,
    action: parsed.data.decision === 'accept' ? 'task.accepted' : 'task.rejected',
    entityType: 'task',
    entityId: task.id,
    data: { note: parsed.data.note, taskIds: res.taskIds, dataPointIds: res.dataPointIds },
  })
  return ok(undefined, parsed.data.decision === 'accept' ? t('toast.accepted') : t('toast.rejected'))
}

/** Task ids whose pages should be revalidated after a transition on `taskId`. */
export async function relatedTaskIds(tenantId: string, taskId: string): Promise<string[]> {
  const task = await getTask(tenantId, taskId)
  if (!task) return [taskId]
  const [anc, desc_] = await Promise.all([ancestors(tenantId, task), descendants(tenantId, task.id)])
  return [task.id, ...anc.map((a) => a.id), ...desc_.map((d) => d.id)]
}
