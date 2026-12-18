import { notFound } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { PageHeader, StatusBadge } from '@/components/ui'
import { pick } from '@/lib/i18n-text'
import { requirePortal } from '@/server/auth/session'
import { getTaskDetail, portalDelegateOptions } from '@/server/services/tasks'
import { canDelegate, canSubmit, canView } from '@/app/console/tasks/_lib/access'
import { TaskDetailView } from '@/app/console/tasks/_components/task-detail-view'
import { delegatePortalTaskAction, submitPortalTaskAction } from '../actions'

export async function generateMetadata() {
  const t = await getTranslations('tasks')
  return { title: t('detail.title') }
}

export default async function PortalTaskPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePortal()
  const { id } = await params
  const t = await getTranslations('portal')
  const tt = await getTranslations('tasks')
  const locale = await getLocale()
  const detail = await getTaskDetail(ctx.tenantId, id)
  if (!detail) notFound()
  if (!canView(ctx, detail.task)) notFound()
  const task = detail.task

  const allow = { submit: canSubmit(ctx, task), delegate: canDelegate(ctx, task), review: false }
  const opts =
    allow.delegate && ctx.membership.partyId ? await portalDelegateOptions(ctx.tenantId, ctx.membership.partyId) : null

  // Portal users see the supplier tiers of the chain, never the producer's internal assignees.
  const myIndex = detail.chain.findIndex((c) => c.task.id === task.id)
  const visibleChain = detail.chain.filter((c, i) => c.assignee?.type === 'party' || i >= myIndex)

  const partyName =
    detail.assignee?.type === 'party' ? pick(locale, detail.assignee.name, detail.assignee.nameZh) : ctx.name

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        back={{ href: '/portal/tasks', label: t('tasks.title') }}
        eyebrow={t('tasks.requestFrom', { org: pick(locale, ctx.tenant.name, ctx.tenant.nameZh) })}
        title={pick(locale, task.title, task.titleZh)}
        meta={<StatusBadge status={task.status} />}
      />
      <TaskDetailView
        detail={{ ...detail, chain: visibleChain }}
        locale={locale}
        originName={pick(locale, ctx.tenant.name, ctx.tenant.nameZh)}
        basePath="/portal/tasks"
        allow={allow}
        actions={{ submit: submitPortalTaskAction, delegate: delegatePortalTaskAction }}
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
        submitAs={tt('fill.submitAsParty', { name: partyName })}
      />
    </div>
  )
}
