import { getLocale, getTranslations } from 'next-intl/server'
import { Inbox } from 'lucide-react'
import { EmptyState, PageHeader, TableCard, Tabs } from '@/components/ui'
import { requirePortal } from '@/server/auth/session'
import { listPortalTasks } from '@/server/services/tasks'
import { TaskTable } from '@/app/console/tasks/_components/task-table'

type Filter = 'open' | 'submitted' | 'delegated' | 'all'
const FILTERS: Filter[] = ['open', 'submitted', 'delegated', 'all']

export async function generateMetadata() {
  const t = await getTranslations('portal')
  return { title: t('tasks.title') }
}

export default async function PortalTasksPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const ctx = await requirePortal()
  const t = await getTranslations('portal')
  const locale = await getLocale()
  const sp = await searchParams
  const tab: Filter = FILTERS.includes(sp.tab as Filter) ? (sp.tab as Filter) : 'open'
  const all = await listPortalTasks({ tenantId: ctx.tenantId, userId: ctx.userId, partyId: ctx.membership.partyId })
  const mine = (i: (typeof all)[number]) =>
    i.task.assigneeUserId === ctx.userId ||
    (!!ctx.membership.partyId && i.task.assigneePartyId === ctx.membership.partyId)
  const groups: Record<Filter, typeof all> = {
    open: all.filter((i) => mine(i) && (i.task.status === 'open' || i.task.status === 'rejected')),
    submitted: all.filter((i) => mine(i) && (i.task.status === 'submitted' || i.task.status === 'accepted')),
    delegated: all.filter((i) => !mine(i) && i.task.createdBy === ctx.userId),
    all,
  }
  const items = groups[tab]

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={t('eyebrow')}
        title={t('tasks.title')}
        description={t('tasks.description', {
          org: ctx.tenant.nameZh && locale === 'zh-CN' ? ctx.tenant.nameZh : ctx.tenant.name,
        })}
      />
      <Tabs
        label={t('tasks.title')}
        items={FILTERS.map((f) => ({
          href: `/portal/tasks?tab=${f}`,
          label: t(`tasks.tabs.${f}`),
          active: f === tab,
          count: groups[f].length,
        }))}
      />
      <TableCard>
        {items.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={Inbox}
              title={t(`tasks.empty.${tab}.title`)}
              description={t(`tasks.empty.${tab}.description`)}
            />
          </div>
        ) : (
          <TaskTable items={items} locale={locale} basePath="/portal/tasks" />
        )}
      </TableCard>
    </div>
  )
}
