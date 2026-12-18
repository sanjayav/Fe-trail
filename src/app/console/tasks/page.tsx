import { getLocale, getTranslations } from 'next-intl/server'
import { ClipboardCheck, Inbox, Send, ListChecks } from 'lucide-react'
import { EmptyState, PageHeader, TableCard, Tabs } from '@/components/ui'
import { requireTenant } from '@/server/auth/session'
import { scopedProductIds } from '@/server/auth/rbac'
import { listTasks, taskCounts, type TaskListItem, type TaskTab } from '@/server/services/tasks'
import { createTaskAction } from './actions'
import { canCreateTasks } from './_lib/access'
import { loadRequestSheetData } from './_lib/loaders'
import { NewRequestButton } from './_components/new-request-sheet'
import { TaskTable } from './_components/task-table'

const TABS: TaskTab[] = ['mine', 'out', 'review', 'all']

export async function generateMetadata() {
  const t = await getTranslations('tasks')
  return { title: t('title') }
}

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; new?: string; productId?: string }>
}) {
  const ctx = await requireTenant()
  const t = await getTranslations('tasks')
  const locale = await getLocale()
  const sp = await searchParams
  const tab: TaskTab = TABS.includes(sp.tab as TaskTab) ? (sp.tab as TaskTab) : 'mine'
  const scope = { tenantId: ctx.tenantId, userId: ctx.userId, partyId: ctx.membership.partyId }

  const assign = scopedProductIds(ctx, 'task.assign')
  const review = scopedProductIds(ctx, 'data.review')
  const allowed: 'all' | string[] = assign === 'all' || review === 'all' ? 'all' : [...new Set([...assign, ...review])]
  const restrict = (items: TaskListItem[]) =>
    allowed === 'all' ? items : items.filter((i) => !i.task.productId || allowed.includes(i.task.productId))

  const [counts, raw, sheetData] = await Promise.all([
    taskCounts(scope),
    listTasks(scope, tab),
    canCreateTasks(ctx) ? loadRequestSheetData(ctx.tenantId, assign) : Promise.resolve(null),
  ])
  const items = tab === 'all' || tab === 'review' ? restrict(raw) : raw

  const empty: Record<TaskTab, { icon: typeof Inbox; title: string; description: string }> = {
    mine: { icon: Inbox, title: t('empty.mine.title'), description: t('empty.mine.description') },
    out: { icon: Send, title: t('empty.out.title'), description: t('empty.out.description') },
    review: { icon: ClipboardCheck, title: t('empty.review.title'), description: t('empty.review.description') },
    all: { icon: ListChecks, title: t('empty.all.title'), description: t('empty.all.description') },
  }
  const e = empty[tab]
  // Deep link (`?new=1&productId=`) from the CBAM Copilot: only honour products this user may assign.
  const prefillProductId = sheetData?.products.some((p) => p.id === sp.productId) ? sp.productId : undefined
  const openOnLoad = sp.new === '1' && sheetData !== null && sheetData.products.length > 0

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={t('eyebrow')}
        title={t('title')}
        description={t('description')}
        actions={
          sheetData ? (
            <NewRequestButton
              data={sheetData}
              action={createTaskAction}
              defaultOpen={openOnLoad}
              initialProductId={prefillProductId}
            />
          ) : undefined
        }
      />
      <Tabs
        label={t('title')}
        items={TABS.map((k) => ({
          href: `/console/tasks?tab=${k}`,
          label: t(`tabs.${k}`),
          active: k === tab,
          count: counts[k],
        }))}
      />
      <TableCard>
        {items.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={e.icon}
              title={e.title}
              description={e.description}
              action={
                tab !== 'review' && sheetData ? (
                  <NewRequestButton data={sheetData} action={createTaskAction} />
                ) : undefined
              }
            />
          </div>
        ) : (
          <TaskTable items={items} locale={locale} basePath="/console/tasks" />
        )}
      </TableCard>
    </div>
  )
}
