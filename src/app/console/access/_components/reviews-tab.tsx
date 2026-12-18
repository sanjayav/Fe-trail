import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getFormatter, getLocale, getTranslations } from 'next-intl/server'
import { ArrowRight, ClipboardCheck, Lock } from 'lucide-react'
import { Avatar, Badge, EmptyState } from '@/components/ui'
import { pick } from '@/lib/i18n-text'
import { ROLE_BY_KEY } from '@/domain/roles'
import { DAY_MS, DORMANT_DAYS, getAccessReview, listAccessReviews } from '@/server/services/access'
import type { ScopeLabeler } from '@/app/console/team/_components/team-data'
import { ProgressRing } from './progress-ring'
import { ReviewBoard, type ReviewItemView } from './review-board'
import { StartReviewButton } from './start-review-button'

export async function ReviewsTab({
  tenantId,
  reviewId,
  label,
  governs,
  activeGrants,
}: {
  tenantId: string
  reviewId: string | null
  label: ScopeLabeler
  governs: boolean
  activeGrants: number
}) {
  const [t, tt, format, locale] = await Promise.all([
    getTranslations('access.reviews'),
    getTranslations('team'),
    getFormatter(),
    getLocale(),
  ])
  const date = (d: Date) => format.dateTime(d, { dateStyle: 'medium' })
  const now = Date.now()

  if (reviewId) {
    if (!/^[0-9a-f-]{36}$/i.test(reviewId)) notFound()
    const data = await getAccessReview(tenantId, reviewId)
    if (!data) notFound()
    const items: ReviewItemView[] = data.items.map((i) => {
      const s = label(i.scopeType, i.scopeId)
      return {
        id: i.id,
        userId: i.userId,
        userName: i.userName,
        kind: i.kind,
        role: i.role,
        roleLabel: pick(locale, ROLE_BY_KEY[i.role].label, ROLE_BY_KEY[i.role].labelZh),
        scopeLabel: i.scopeType === 'org' ? tt('scope.org') : s.label,
        scopeDetail: s.detail,
        lastLogin: i.lastLoginAt ? format.relativeTime(i.lastLoginAt, now) : null,
        dormant: !i.lastLoginAt || now - i.lastLoginAt.getTime() > DORMANT_DAYS * DAY_MS,
        decision: i.decision,
        decidedByName: i.decidedByName,
      }
    })
    return (
      <ReviewBoard
        review={{
          id: data.review.id,
          name: data.review.name,
          status: data.review.status,
          createdByName: data.review.createdByName,
          createdAt: date(data.review.createdAt),
          dueAt: data.review.dueAt ? date(data.review.dueAt) : null,
          closedAt: data.review.closedAt ? date(data.review.closedAt) : null,
        }}
        items={items}
        canEdit={governs}
      />
    )
  }

  const reviews = await listAccessReviews(tenantId)
  const open = reviews.filter((r) => r.status === 'open')
  const defaultName = t('defaultName', { date: format.dateTime(new Date(), { year: 'numeric', month: 'long' }) })

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-4 overflow-hidden card-surface px-6 py-5 md:flex-row md:items-center">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
          <ClipboardCheck className="size-5" aria-hidden />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 className="heading-sm text-fg">{t('introTitle')}</h2>
          <p className="max-w-2xl text-caption text-muted">{t('introBody')}</p>
        </div>
        {governs && <StartReviewButton defaultName={defaultName} grants={activeGrants} />}
      </section>

      {reviews.length === 0 ? (
        <EmptyState icon={ClipboardCheck} title={t('empty')} description={t('emptyHint')} />
      ) : (
        <div className="flex flex-col gap-3">
          {[...open, ...reviews.filter((r) => r.status === 'closed')].map((r) => {
            const decided = r.kept + r.revoked
            return (
              <Link
                key={r.id}
                href={`/console/access?tab=reviews&review=${r.id}`}
                className="group flex flex-col gap-4 card-surface px-5 py-4 transition-colors hover:border-strong sm:flex-row sm:items-center"
              >
                <ProgressRing
                  value={decided}
                  max={r.total}
                  size={52}
                  stroke={5}
                  tone={r.status === 'closed' || decided === r.total ? 'success' : 'accent'}
                  label={t('progress', { decided, total: r.total })}
                />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-fg">{r.name}</span>
                    {r.status === 'open' ? (
                      <Badge tone="accent" dot>
                        {t('status.open')}
                      </Badge>
                    ) : (
                      <Badge tone="neutral" icon={Lock}>
                        {t('status.closed')}
                      </Badge>
                    )}
                    {r.status === 'open' && r.dueAt && r.dueAt.getTime() < now && (
                      <Badge tone="danger">{t('overdue')}</Badge>
                    )}
                  </div>
                  <span className="flex items-center gap-1.5 text-caption text-muted">
                    <Avatar name={r.createdByName ?? '—'} size="sm" />
                    {t('meta', { name: r.createdByName ?? tt('detail.system'), date: date(r.createdAt) })}
                    {r.dueAt ? ` · ${t('due', { date: date(r.dueAt) })}` : ''}
                    {r.closedAt ? ` · ${t('closedOn', { date: date(r.closedAt) })}` : ''}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-5 text-sm">
                  <Count n={r.kept} label={t('decision.keep')} className="text-success" />
                  <Count n={r.revoked} label={t('decision.revoke')} className="text-danger" />
                  <Count n={r.pending} label={t('decision.pending')} className="text-muted" />
                  <ArrowRight
                    className="size-4 text-subtle transition-transform group-hover:translate-x-0.5"
                    aria-hidden
                  />
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}

function Count({ n, label, className }: { n: number; label: string; className?: string }) {
  return (
    <span className="flex flex-col items-end leading-tight">
      <span className={`font-semibold tabular-nums ${className ?? ''}`}>{n}</span>
      <span className="text-[11px] text-subtle">{label}</span>
    </span>
  )
}
