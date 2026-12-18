'use server'

import { revalidatePath } from 'next/cache'
import { getTranslations } from 'next-intl/server'
import { z } from 'zod'
import { fail, ok, type ActionResult } from '@/lib/action'
import { requireTenant } from '@/server/auth/session'
import { appendAudit } from '@/server/services/audit'
import { assigneeOptions, createTask, type TaskSubject } from '@/server/services/tasks'
import { getProduct, getStep } from '@/server/services/process'
import { getTraceUnit } from '@/server/services/production'
import { ATTRIBUTE_BY_KEY } from '@/domain/datasets'
import { canCreateTasks } from './_lib/access'
import { handleDelegate, handleReview, handleSubmit, parseAssignee } from './_lib/handlers'

function revalidateFlow() {
  revalidatePath('/console/tasks', 'layout')
  revalidatePath('/console/registry')
  revalidatePath('/console/production')
  revalidatePath('/portal', 'layout')
}

const createSchema = z.object({
  productId: z.string().uuid(),
  stepId: z
    .string()
    .optional()
    .transform((v) => (v ? v : null))
    .pipe(z.string().uuid().nullable()),
  assignee: z.string().regex(/^(user|party):[0-9a-f-]{36}$/i),
  dueAt: z
    .string()
    .optional()
    .transform((v) => (v ? new Date(v) : null))
    .refine((d) => d === null || !Number.isNaN(d.getTime())),
  attributeKeys: z.array(z.string()).min(1),
})

export async function createTaskAction(
  _prev: ActionResult<{ ids: string[] }>,
  formData: FormData,
): Promise<ActionResult<{ ids: string[] }>> {
  const ctx = await requireTenant()
  const t = await getTranslations('tasks')
  const parsed = createSchema.safeParse({
    productId: formData.get('productId'),
    stepId: formData.get('stepId') || undefined,
    assignee: formData.get('assignee') ?? '',
    dueAt: formData.get('dueAt') || undefined,
    attributeKeys: formData
      .getAll('attributeKeys')
      .filter((k): k is string => typeof k === 'string' && !!ATTRIBUTE_BY_KEY[k]),
  })
  if (!parsed.success) {
    const fe: Record<string, string> = {}
    for (const issue of parsed.error.issues) {
      const k = String(issue.path[0] ?? 'form')
      fe[k] =
        k === 'attributeKeys'
          ? t('errors.pickAttributes')
          : k === 'assignee'
            ? t('errors.pickAssignee')
            : t('errors.invalid')
    }
    return fail(t('errors.fixFields'), fe)
  }
  const d = parsed.data
  if (!canCreateTasks(ctx, d.productId)) return fail(t('errors.forbidden'))
  const product = await getProduct(ctx.tenantId, d.productId)
  if (!product) return fail(t('errors.notFound'))
  if (d.stepId && !(await getStep(ctx.tenantId, d.stepId))) return fail(t('errors.notFound'))

  // subjects: 'product' | 'trace_unit:<id>' (one or many) | 'party:<id>'
  const subjectsRaw = formData.getAll('subject').filter((s): s is string => typeof s === 'string' && s !== '')
  const mode = formData.get('subjectMode')
  if ((mode === 'trace_unit' || mode === 'party') && subjectsRaw.length === 0) {
    return fail(t('errors.pickSubject'), { subject: t('errors.pickSubject') })
  }
  const subjects: (TaskSubject | null)[] = []
  for (const s of subjectsRaw.length ? subjectsRaw : ['product']) {
    if (s === 'product') {
      subjects.push(null)
      continue
    }
    const m = /^(trace_unit|party):([0-9a-f-]{36})$/i.exec(s)
    if (!m || !m[1] || !m[2]) return fail(t('errors.invalid'))
    if (m[1] === 'trace_unit') {
      const tu = await getTraceUnit(ctx.tenantId, m[2])
      if (!tu) return fail(t('errors.notFound'))
      subjects.push({ type: 'trace_unit', id: tu.id })
    } else subjects.push({ type: 'party', id: m[2] })
  }

  const assignee = parseAssignee(d.assignee)
  const opts = await assigneeOptions(ctx.tenantId)
  const pool = assignee.type === 'user' ? opts.users : opts.parties
  if (!pool.some((p) => p.id === assignee.id))
    return fail(t('errors.pickAssignee'), { assignee: t('errors.pickAssignee') })

  const ids: string[] = []
  for (const subject of subjects) {
    const task = await createTask({
      tenantId: ctx.tenantId,
      createdBy: ctx.userId,
      productId: d.productId,
      stepId: d.stepId,
      subject,
      attributeKeys: d.attributeKeys,
      assignee,
      dueAt: d.dueAt,
    })
    ids.push(task.id)
    await appendAudit({
      tenantId: ctx.tenantId,
      actorUserId: ctx.userId,
      action: 'task.created',
      entityType: 'task',
      entityId: task.id,
      data: { productId: d.productId, stepId: d.stepId, subject, assignee, attributeKeys: d.attributeKeys },
    })
  }
  revalidateFlow()
  return ok({ ids }, t('toast.created', { count: ids.length }))
}

export async function submitTaskAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireTenant()
  const res = await handleSubmit(ctx, formData)
  if (res.ok) revalidateFlow()
  return res.ok ? { ok: true, message: res.message } : res
}

export async function delegateTaskAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireTenant()
  const opts = await assigneeOptions(ctx.tenantId)
  const res = await handleDelegate(ctx, formData, opts)
  if (res.ok) revalidateFlow()
  return res.ok ? { ok: true, message: res.message } : res
}

export async function reviewTaskAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireTenant()
  const res = await handleReview(ctx, formData)
  if (res.ok) {
    revalidateFlow()
    revalidatePath('/console/passports', 'layout')
  }
  return res
}
