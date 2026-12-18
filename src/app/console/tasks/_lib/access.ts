import type { TenantCtx } from '@/server/auth/session'
import { can } from '@/server/auth/rbac'
import type { Permission } from '@/domain/roles'
import type { TaskRow } from '@/server/services/tasks'

/** True when any of the scopes grants the permission. */
function canAt(ctx: TenantCtx, perm: Permission, task: Pick<TaskRow, 'productId' | 'stepId'>): boolean {
  if (can(ctx, perm, { type: 'org' })) return true
  if (task.productId && can(ctx, perm, { type: 'product', id: task.productId })) return true
  if (task.stepId && can(ctx, perm, { type: 'step', id: task.stepId, productId: task.productId })) return true
  if (ctx.membership.partyId && can(ctx, perm, { type: 'party', id: ctx.membership.partyId })) return true
  return false
}

export function isAssignee(ctx: TenantCtx, task: TaskRow): boolean {
  if (task.assigneeUserId && task.assigneeUserId === ctx.userId) return true
  if (task.assigneePartyId && ctx.membership.partyId && task.assigneePartyId === ctx.membership.partyId) return true
  return false
}

const OPEN: TaskRow['status'][] = ['open', 'rejected']

export function canSubmit(ctx: TenantCtx, task: TaskRow): boolean {
  if (!OPEN.includes(task.status)) return false
  if (isAssignee(ctx, task)) return canAt(ctx, 'data.submit', task) || ctx.membership.kind !== 'internal'
  // internal managers may fill tasks assigned to internal colleagues
  return (
    ctx.membership.kind === 'internal' &&
    task.assigneeType === 'user' &&
    !!task.productId &&
    can(ctx, 'task.assign', { type: 'product', id: task.productId })
  )
}

export function canDelegate(ctx: TenantCtx, task: TaskRow): boolean {
  if (!OPEN.includes(task.status)) return false
  if (!isAssignee(ctx, task)) return false
  return canAt(ctx, 'task.assign', task) || canAt(ctx, 'supplier.invite', task)
}

export function canReview(ctx: TenantCtx, task: TaskRow): boolean {
  if (task.status !== 'submitted') return false
  if (ctx.membership.kind !== 'internal') return false
  return task.productId
    ? can(ctx, 'data.review', { type: 'product', id: task.productId })
    : can(ctx, 'data.review', { type: 'org' })
}

/**
 * Whether the user can see the task at all. Internal members see every task.
 * External users see only tasks assigned to them / their party, or tasks they
 * created (i.e. delegated onward) — never their upstream parent's task or a
 * sibling supplier's task, even though those sit in the same delegation chain.
 */
export function canView(ctx: TenantCtx, task: TaskRow): boolean {
  if (ctx.membership.kind === 'internal') return true
  return isAssignee(ctx, task) || task.createdBy === ctx.userId
}

/** Without a product: "anywhere" (to show the button); with one: at that product. */
export function canCreateTasks(ctx: TenantCtx, productId?: string | null): boolean {
  if (!productId) return ctx.membership.kind === 'internal' && can(ctx, 'task.assign')
  return can(ctx, 'task.assign', { type: 'product', id: productId })
}
