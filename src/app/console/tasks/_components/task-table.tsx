import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { CornerDownRight } from 'lucide-react'
import { StatusBadge, Table, TBody, TD, TH, THead, TR } from '@/components/ui'
import { pick } from '@/lib/i18n-text'
import type { TaskListItem } from '@/server/services/tasks'
import { DueDate, OwnerChip, SubjectLabel } from './flow-ui'
import { APP_TIME_ZONE } from '@/lib/datetime'

export function TaskTable({
  items,
  locale,
  basePath,
  hideProduct,
}: {
  items: TaskListItem[]
  locale: string
  basePath: '/console/tasks' | '/portal/tasks'
  hideProduct?: boolean
}) {
  const t = useTranslations('tasks')
  return (
    <div className="overflow-x-auto">
      <Table>
        <THead>
          <TR>
            <TH>{t('cols.title')}</TH>
            {hideProduct ? null : <TH>{t('cols.product')}</TH>}
            <TH>{t('cols.step')}</TH>
            <TH>{t('cols.subject')}</TH>
            <TH>{t('cols.assignee')}</TH>
            <TH>{t('cols.status')}</TH>
            <TH>{t('cols.due')}</TH>
            <TH numeric>{t('cols.updated')}</TH>
          </TR>
        </THead>
        <TBody>
          {items.map((i) => {
            const open = i.task.status === 'open' || i.task.status === 'rejected'
            return (
              <TR key={i.task.id} className="group">
                <TD className="max-w-[300px]">
                  <Link
                    href={`${basePath}/${i.task.id}`}
                    className="flex min-w-0 items-center gap-1.5 font-medium text-fg outline-none group-hover:text-accent focus-visible:underline"
                  >
                    {i.task.delegatedFromTaskId ? (
                      <CornerDownRight className="size-3.5 shrink-0 text-subtle" aria-label={t('delegated')} />
                    ) : null}
                    <span className="truncate">{pick(locale, i.task.title, i.task.titleZh)}</span>
                  </Link>
                  <span className="mt-0.5 block text-label text-subtle tabular-nums">
                    {t('attrCount', { count: i.task.attributeKeys.length })}
                  </span>
                </TD>
                {hideProduct ? null : (
                  <TD className="max-w-[200px] truncate text-muted">
                    {pick(locale, i.productName, i.productNameZh) || '—'}
                  </TD>
                )}
                <TD className="max-w-[180px] truncate text-muted">{pick(locale, i.stepName, i.stepNameZh) || '—'}</TD>
                <TD className="max-w-[200px]">
                  <SubjectLabel subject={i.subject} locale={locale} />
                </TD>
                <TD className="max-w-[220px]">
                  <OwnerChip owner={i.assignee} locale={locale} compact />
                </TD>
                <TD>
                  <StatusBadge status={i.task.status} />
                </TD>
                <TD>
                  <DueDate due={i.task.dueAt} open={open} locale={locale} />
                </TD>
                <TD numeric className="text-caption text-subtle">
                  {i.task.updatedAt.toLocaleDateString(locale, {
                    timeZone: APP_TIME_ZONE,
                    month: 'short',
                    day: 'numeric',
                  })}
                </TD>
              </TR>
            )
          })}
        </TBody>
      </Table>
    </div>
  )
}
