import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { ArrowRight, Building2, CalendarClock, ClipboardList, Hash, MessageSquareWarning, Workflow } from 'lucide-react'
import { Card, EmptyState, Mono, StatusBadge } from '@/components/ui'
import { ATTRIBUTE_BY_KEY } from '@/domain/datasets'
import type { ActionResult } from '@/lib/action'
import { pick } from '@/lib/i18n-text'
import { cn } from '@/lib/cn'
import type { TaskDetail } from '@/server/services/tasks'
import { DelegateButton, type DelegateOptions } from './delegate-form'
import { DueDate, EvidenceLink, OwnerChip, SourceBadge, SubjectLabel, ValueText, VerificationBadge } from './flow-ui'
import { ReviewPanel } from './review-panel'
import { TaskFillForm, type PrefillValue } from './task-fill-form'
import { APP_TIME_ZONE } from '@/lib/datetime'

type Action = (prev: ActionResult, formData: FormData) => Promise<ActionResult>

export interface TaskDetailViewProps {
  detail: TaskDetail
  locale: string
  /** producer org shown at the head of the delegation chain */
  originName: string
  basePath: '/console/tasks' | '/portal/tasks'
  allow: { submit: boolean; delegate: boolean; review: boolean }
  actions: { submit: Action; delegate: Action; review?: Action }
  delegateOptions?: DelegateOptions
  submitAs?: string
}

export async function TaskDetailView({
  detail,
  locale,
  originName,
  basePath,
  allow,
  actions,
  delegateOptions,
  submitAs,
}: TaskDetailViewProps) {
  const t = await getTranslations('tasks')
  const { task } = detail
  const open = task.status === 'open' || task.status === 'rejected'

  const prefill: Record<string, PrefillValue> = {}
  for (const s of detail.submissions) {
    const v = s.value as Record<string, unknown> | null
    if (v && typeof v === 'object' && typeof v.fileId === 'string')
      prefill[s.attributeKey] = { raw: null, fileName: String(v.name ?? '') }
    else if (v && typeof v === 'object' && 'v' in v) prefill[s.attributeKey] = { raw: String(v.v) }
  }

  const selfIndex = detail.chain.findIndex((c) => c.task.id === detail.task.id)
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex min-w-0 flex-col gap-6">
        {task.status === 'rejected' && task.reviewNote ? (
          <div role="status" className="flex gap-3 rounded-card border border-danger/25 bg-danger-soft px-4 py-3">
            <MessageSquareWarning className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden />
            <div className="min-w-0">
              <p className="text-sm font-medium text-danger">{t('detail.rejectedTitle')}</p>
              <p className="mt-0.5 text-sm text-fg">{task.reviewNote}</p>
            </div>
          </div>
        ) : null}

        {allow.submit ? (
          <Card title={t('fill.title')} description={t('fill.description')}>
            {detail.attributes.length ? (
              <TaskFillForm
                taskId={task.id}
                attributes={detail.attributes}
                prefill={prefill}
                action={actions.submit}
                submitAs={submitAs}
              />
            ) : (
              <EmptyState icon={ClipboardList} title={t('fill.noAttributes')} />
            )}
          </Card>
        ) : null}

        <Card
          title={t('detail.submissions')}
          description={detail.submissions.length ? t('detail.submissionsHint') : undefined}
          padded={false}
        >
          {detail.submissions.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={ClipboardList}
                title={t('detail.noSubmissions')}
                description={open ? t('detail.noSubmissionsHint') : undefined}
              />
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {detail.submissions.map((s) => {
                const attr = ATTRIBUTE_BY_KEY[s.attributeKey]
                return (
                  <li
                    key={s.id}
                    className="grid grid-cols-1 gap-3 px-5 py-4 sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_auto]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-fg">
                        {attr ? pick(locale, attr.label, attr.labelZh) : s.attributeKey}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-label text-subtle">
                        <Hash className="size-3" aria-hidden />
                        <Mono className="text-[11px]">{s.rowHash.slice(0, 12)}</Mono>
                      </p>
                    </div>
                    <div className="flex min-w-0 flex-col gap-1">
                      <ValueText value={s.value} unit={s.unit} className="font-medium" />
                      <EvidenceLink fileId={s.evidenceFileId} name={s.evidenceName} />
                    </div>
                    <div className="flex flex-wrap items-start gap-1.5 sm:flex-col sm:items-end">
                      <SourceBadge source={s.sourceKind} />
                      <VerificationBadge verification={s.verification} />
                      <span className="text-label text-subtle">
                        {s.submittedByPartyName ?? s.submittedByName ?? '—'} ·{' '}
                        {s.createdAt.toLocaleDateString(locale, {
                          timeZone: APP_TIME_ZONE,
                          month: 'short',
                          day: 'numeric',
                        })}
                      </span>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
          {allow.review && actions.review && detail.submissions.length > 0 ? (
            <div className="border-t border-border bg-surface-2/60 px-5 py-4">
              <p className="mb-3 text-caption text-muted">{t('review.prompt')}</p>
              <ReviewPanel taskId={task.id} action={actions.review} />
            </div>
          ) : null}
        </Card>
      </div>

      <aside className="flex min-w-0 flex-col gap-6">
        <Card title={t('detail.about')}>
          <dl className="flex flex-col gap-3.5 text-sm">
            <Row label={t('cols.status')}>
              <StatusBadge status={task.status} />
            </Row>
            <Row label={t('cols.product')}>
              <span className="text-fg">{pick(locale, detail.productName, detail.productNameZh) || '—'}</span>
            </Row>
            <Row label={t('cols.step')}>
              <span className="text-fg">{pick(locale, detail.stepName, detail.stepNameZh) || '—'}</span>
            </Row>
            <Row label={t('cols.subject')}>
              <SubjectLabel subject={detail.subject} locale={locale} />
            </Row>
            <Row label={t('cols.assignee')}>
              <OwnerChip owner={detail.assignee} locale={locale} />
            </Row>
            <Row label={t('cols.due')}>
              <span className="inline-flex items-center gap-1.5">
                <CalendarClock className="size-3.5 text-subtle" aria-hidden />
                <DueDate due={task.dueAt} open={open} locale={locale} />
              </span>
            </Row>
            {detail.creatorName ? (
              <Row label={t('detail.requestedBy')}>
                <span className="text-fg">{detail.creatorName}</span>
              </Row>
            ) : null}
          </dl>
        </Card>

        <Card
          title={t('detail.chain')}
          description={t('detail.chainHint')}
          actions={
            allow.delegate && delegateOptions ? (
              <DelegateButton taskId={task.id} options={delegateOptions} action={actions.delegate} />
            ) : undefined
          }
        >
          <ol className="relative flex flex-col gap-0">
            <ChainNode first label={originName} sub={t('detail.requester')} icon />
            {detail.chain.map((c, idx) => {
              const self = c.task.id === task.id
              const name =
                c.assignee?.type === 'party'
                  ? pick(locale, c.assignee.name, c.assignee.nameZh)
                  : (c.assignee?.name ?? t('unassigned'))
              return (
                <ChainNode
                  key={c.task.id}
                  label={name}
                  sub={c.assignee?.type === 'party' ? t(`ownerKind.${c.assignee.kind}`) : t('ownerKind.internal')}
                  status={c.task.status}
                  current={self}
                  // Portal users can't open upstream tasks (canView), so only link downstream.
                  href={
                    self || (basePath === '/portal/tasks' && idx < selfIndex) ? undefined : `${basePath}/${c.task.id}`
                  }
                />
              )
            })}
          </ol>
          {detail.chain.length > 1 ? (
            <p className="mt-4 flex flex-wrap items-center gap-1 rounded-control bg-surface-2 px-3 py-2 text-caption text-muted">
              <Workflow className="size-3.5 shrink-0" aria-hidden />
              {[
                originName,
                ...detail.chain.map((c) =>
                  c.assignee?.type === 'party'
                    ? pick(locale, c.assignee.name, c.assignee.nameZh)
                    : (c.assignee?.name ?? '—'),
                ),
              ].map((n, i) => (
                <span key={i} className="inline-flex items-center gap-1">
                  {i > 0 ? <ArrowRight className="size-3 text-subtle" aria-hidden /> : null}
                  <span className="text-fg">{n}</span>
                </span>
              ))}
            </p>
          ) : null}
        </Card>
      </aside>
    </div>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[100px_minmax(0,1fr)] items-center gap-3">
      <dt className="text-caption text-subtle">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  )
}

function ChainNode({
  label,
  sub,
  status,
  current,
  first,
  icon,
  href,
}: {
  label: string
  sub: string
  status?: string
  current?: boolean
  first?: boolean
  icon?: boolean
  href?: string
}) {
  const body = (
    <div
      className={cn(
        'flex min-w-0 flex-1 items-center justify-between gap-2 rounded-control px-2.5 py-2',
        current ? 'bg-accent-soft ring-1 ring-accent/25' : href ? 'hover:bg-surface-2' : '',
      )}
    >
      <div className="min-w-0">
        <p className={cn('truncate text-sm', current ? 'font-medium text-fg' : 'text-fg')}>{label}</p>
        <p className="text-label text-subtle">{sub}</p>
      </div>
      {status ? <StatusBadge status={status} /> : null}
    </div>
  )
  return (
    <li className="group relative flex items-stretch gap-3">
      <div className="relative flex w-5 shrink-0 justify-center">
        {!first ? <span className="absolute top-0 h-1/2 w-px bg-strong" aria-hidden /> : null}
        <span className="absolute top-1/2 bottom-0 w-px bg-strong group-last:hidden" aria-hidden />
        <span
          className={cn(
            'relative z-10 mt-[18px] grid size-5 place-items-center rounded-full border bg-surface',
            current ? 'border-accent text-accent' : 'border-strong text-subtle',
          )}
          aria-hidden
        >
          {icon ? <Building2 className="size-3" /> : <span className="size-1.5 rounded-full bg-current" />}
        </span>
      </div>
      {href ? (
        <Link href={href} className="flex min-w-0 flex-1 py-0.5">
          {body}
        </Link>
      ) : (
        <div className="flex min-w-0 flex-1 py-0.5">{body}</div>
      )}
    </li>
  )
}
