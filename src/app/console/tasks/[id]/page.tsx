import { notFound } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { PageHeader, StatusBadge } from '@/components/ui'
import { pick } from '@/lib/i18n-text'
import { requireTenant } from '@/server/auth/session'
import { assigneeOptions, getTaskDetail } from '@/server/services/tasks'
import { canDelegate, canReview, canSubmit } from '../_lib/access'
import { delegateTaskAction, reviewTaskAction, submitTaskAction } from '../actions'
import { TaskDetailView } from '../_components/task-detail-view'

export async function generateMetadata() {
  const t = await getTranslations('tasks')
  return { title: t('detail.title') }
}

export default async function TaskPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant()
  const { id } = await params
  const t = await getTranslations('tasks')
  const locale = await getLocale()
  const detail = await getTaskDetail(ctx.tenantId, id)
  if (!detail) notFound()
  const task = detail.task

  const allow = { submit: canSubmit(ctx, task), delegate: canDelegate(ctx, task), review: canReview(ctx, task) }
  const opts = allow.delegate ? await assigneeOptions(ctx.tenantId) : null

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        back={{ href: '/console/tasks', label: t('title') }}
        eyebrow={t('detail.eyebrow')}
        title={pick(locale, task.title, task.titleZh)}
        meta={<StatusBadge status={task.status} />}
      />
      <TaskDetailView
        detail={detail}
        locale={locale}
        originName={pick(locale, ctx.tenant.name, ctx.tenant.nameZh)}
        basePath="/console/tasks"
        allow={allow}
        actions={{ submit: submitTaskAction, delegate: delegateTaskAction, review: reviewTaskAction }}
        delegateOptions={
          opts
            ? {
                users: opts.users.filter((u) => u.id !== ctx.userId),
                parties: opts.parties.map((p) => ({
                  id: p.id,
                  name: p.name,
                  nameZh: p.nameZh,
                  ownerKind: p.ownerKind,
                  tier: p.tier,
                })),
              }
            : undefined
        }
        submitAs={t('fill.submitAsInternal', { name: ctx.name })}
      />
    </div>
  )
}
