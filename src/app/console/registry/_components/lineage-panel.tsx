import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  FileBadge2,
  Fingerprint,
  GitCommitVertical,
  Link2,
  ShieldAlert,
  UserRound,
} from 'lucide-react'
import { EmptyState, Mono, StatusBadge } from '@/components/ui'
import { cn } from '@/lib/cn'
import { pick } from '@/lib/i18n-text'
import { dataPointLineage, type LineageVersion } from '@/server/services/datapoints'
import { ancestors, decorate, getTask } from '@/server/services/tasks'
import { EvidenceLink, SourceBadge, ValueText, VerificationBadge } from '../../tasks/_components/flow-ui'
import { LineageSheet } from './lineage-sheet'
import { APP_TIME_ZONE } from '@/lib/datetime'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function LineagePanel({
  tenantId,
  dataPointId,
  closeHref,
  locale,
}: {
  tenantId: string
  dataPointId: string
  closeHref: string
  locale: string
}) {
  const t = await getTranslations('registry')
  const lineage = UUID.test(dataPointId) ? await dataPointLineage(tenantId, dataPointId) : null
  if (!lineage) {
    return (
      <LineageSheet title={t('lineage.title')} closeHref={closeHref}>
        <EmptyState icon={ShieldAlert} title={t('lineage.notFound')} />
      </LineageSheet>
    )
  }

  const latest = lineage.versions[0]
  const attrLabel = lineage.attr ? pick(locale, lineage.attr.label, lineage.attr.labelZh) : lineage.current.attributeKey

  // origin task (of the newest version that has one) + its delegation chain
  const originTaskId = lineage.versions.find((v) => v.taskId)?.taskId ?? null
  const originTask = originTaskId ? await getTask(tenantId, originTaskId) : null
  const chain = originTask ? await decorate(tenantId, [...(await ancestors(tenantId, originTask)), originTask]) : []

  const subjectText =
    lineage.subject?.code && lineage.current.subjectType !== 'product'
      ? lineage.subject.code
      : pick(locale, lineage.subject?.name, lineage.subject?.nameZh) || lineage.current.subjectId
  const allHashesOk = lineage.versions.every((v) => v.hashOk)

  return (
    <LineageSheet
      title={attrLabel}
      description={
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <span>{t(`subjectType.${lineage.current.subjectType}`)}</span>
          <span aria-hidden>·</span>
          <Mono className="text-[12.5px]">{subjectText}</Mono>
        </span>
      }
      closeHref={closeHref}
    >
      <div className="flex flex-col gap-7">
        {/* current value */}
        <section className="rounded-card border border-border bg-surface-2/60 p-5">
          <p className="eyebrow">{t('lineage.current')}</p>
          <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
            <ValueText
              value={latest?.value ?? lineage.current.value}
              unit={latest?.unit ?? null}
              className="text-[26px] leading-tight font-light"
            />
            <div className="flex flex-wrap gap-1.5">
              {latest ? <SourceBadge source={latest.sourceKind} /> : null}
              {latest ? <VerificationBadge verification={latest.verification} /> : null}
            </div>
          </div>
          {lineage.traceChain.length > 1 ? (
            <div className="mt-4 flex flex-wrap items-center gap-1.5 text-caption text-muted">
              {[...lineage.traceChain].reverse().map((c, i) => (
                <span key={c.id} className="inline-flex items-center gap-1.5">
                  {i > 0 ? <ArrowRight className="size-3 text-subtle" aria-hidden /> : null}
                  <span className="text-subtle">{t(`traceKind.${c.kind}`)}</span>
                  <Mono className="text-[12px]">{c.code}</Mono>
                </span>
              ))}
            </div>
          ) : null}
          <p
            className={cn('mt-4 flex items-center gap-1.5 text-caption', allHashesOk ? 'text-success' : 'text-danger')}
          >
            {allHashesOk ? (
              <Fingerprint className="size-3.5" aria-hidden />
            ) : (
              <ShieldAlert className="size-3.5" aria-hidden />
            )}
            {allHashesOk ? t('lineage.chainOk', { count: lineage.versions.length }) : t('lineage.chainBroken')}
          </p>
        </section>

        {/* timeline */}
        <section aria-labelledby="lineage-history">
          <h3 id="lineage-history" className="mb-4 heading-sm text-fg">
            {t('lineage.history')}
          </h3>
          <ol className="relative">
            {lineage.versions.map((v, i) => (
              <VersionItem
                key={v.id}
                v={v}
                index={lineage.versions.length - i}
                latest={i === 0}
                last={i === lineage.versions.length - 1}
                locale={locale}
                t={t}
              />
            ))}
          </ol>
        </section>

        {/* origin */}
        <section aria-labelledby="lineage-origin">
          <h3 id="lineage-origin" className="mb-3 heading-sm text-fg">
            {t('lineage.origin')}
          </h3>
          {originTask ? (
            <div className="rounded-card border border-border p-4">
              <Link
                href={`/console/tasks/${originTask.id}`}
                className="group flex items-center gap-2 text-sm font-medium text-fg hover:text-accent"
              >
                <ClipboardList className="size-4 shrink-0 text-subtle group-hover:text-accent" aria-hidden />
                <span className="truncate">{pick(locale, originTask.title, originTask.titleZh)}</span>
                <StatusBadge status={originTask.status} />
              </Link>
              {chain.length > 0 ? (
                <div className="mt-3 flex flex-wrap items-center gap-1.5 text-caption">
                  <span className="text-subtle">{t('lineage.delegation')}</span>
                  {chain.map((c, i) => (
                    <span key={c.task.id} className="inline-flex items-center gap-1.5">
                      {i > 0 ? <ArrowRight className="size-3 text-subtle" aria-hidden /> : null}
                      <span className="rounded-full border border-border bg-surface-2 px-2 py-0.5 text-fg">
                        {c.assignee?.type === 'party'
                          ? pick(locale, c.assignee.name, c.assignee.nameZh)
                          : (c.assignee?.name ?? '—')}
                      </span>
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          ) : (
            <p className="rounded-card border border-dashed border-border px-4 py-3 text-caption text-muted">
              {t('lineage.noTask')}
            </p>
          )}
        </section>

        {/* passports */}
        <section aria-labelledby="lineage-passports">
          <h3 id="lineage-passports" className="mb-3 heading-sm text-fg">
            {t('lineage.passports')}
          </h3>
          {lineage.passports.length === 0 ? (
            <p className="rounded-card border border-dashed border-border px-4 py-3 text-caption text-muted">
              {t('lineage.noPassports')}
            </p>
          ) : (
            <ul className="flex flex-col divide-y divide-border rounded-card border border-border">
              {lineage.passports.map((p) => (
                <li key={p.passportId}>
                  <Link
                    href={`/console/passports/${p.passportId}`}
                    className="group flex items-center gap-3 px-4 py-3 hover:bg-surface-2/60"
                  >
                    <FileBadge2 className="size-4 shrink-0 text-subtle" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <Mono className="block truncate text-[13px] text-fg">{p.upi}</Mono>
                      <span className="mt-0.5 flex items-center gap-1 text-label text-subtle">
                        {p.pinned ? <Link2 className="size-3" aria-hidden /> : null}
                        {p.pinned ? t('lineage.pinned', { version: p.version ?? 1 }) : t('lineage.covers')}
                      </span>
                    </div>
                    <StatusBadge status={p.state} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </LineageSheet>
  )
}

type T = Awaited<ReturnType<typeof getTranslations<'registry'>>>

function VersionItem({
  v,
  index,
  latest,
  last,
  locale,
  t,
}: {
  v: LineageVersion
  index: number
  latest: boolean
  last: boolean
  locale: string
  t: T
}) {
  const dot =
    v.verification === 'rejected'
      ? 'border-danger text-danger'
      : v.verification === 'reviewed' || v.verification === 'third_party_verified'
        ? 'border-success text-success'
        : 'border-strong text-subtle'
  return (
    <li className="relative flex gap-4 pb-6 last:pb-0">
      {!last ? <span className="absolute top-7 bottom-0 left-[13px] w-px bg-strong" aria-hidden /> : null}
      <span
        className={cn('relative z-10 grid size-7 shrink-0 place-items-center rounded-full border-2 bg-surface', dot)}
        aria-hidden
      >
        <GitCommitVertical className="size-3.5" />
      </span>
      <div
        className={cn(
          'min-w-0 flex-1 rounded-card border p-4',
          latest ? 'border-accent/25 bg-accent-soft/40' : 'border-border',
        )}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-label text-subtle">
              {t('lineage.version', { n: index })}
              {latest ? ` · ${t('lineage.latest')}` : ''}
            </p>
            <ValueText value={v.value} unit={v.unit} className="mt-0.5 block text-[17px] font-medium" />
          </div>
          <div className="flex flex-wrap gap-1.5">
            <SourceBadge source={v.sourceKind} />
            <VerificationBadge verification={v.verification} />
          </div>
        </div>
        <dl className="mt-3 grid grid-cols-1 gap-x-4 gap-y-1.5 text-caption sm:grid-cols-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <UserRound className="size-3.5 shrink-0 text-subtle" aria-hidden />
            <dt className="sr-only">{t('lineage.by')}</dt>
            <dd className="truncate text-fg">
              {v.submittedBy ?? '—'}
              {v.submittedByParty ? <span className="text-muted"> · {v.submittedByParty}</span> : null}
            </dd>
          </div>
          <div className="flex items-center gap-1.5 text-muted tabular-nums">
            <dt className="sr-only">{t('lineage.when')}</dt>
            <dd>
              {v.createdAt.toLocaleString(locale, {
                timeZone: APP_TIME_ZONE,
                year: 'numeric',
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </dd>
          </div>
          <div className="flex min-w-0 items-center gap-1.5">
            <Fingerprint className={cn('size-3.5 shrink-0', v.hashOk ? 'text-success' : 'text-danger')} aria-hidden />
            <dt className="sr-only">{t('lineage.hash')}</dt>
            <dd className="min-w-0">
              <Mono className="text-[11.5px]">{`${v.rowHash.slice(0, 10)}…${v.rowHash.slice(-6)}`}</Mono>
              <span className={cn('ml-1.5 text-label', v.hashOk ? 'text-success' : 'text-danger')}>
                {v.hashOk ? t('lineage.hashOk') : t('lineage.hashBad')}
              </span>
            </dd>
          </div>
          {v.evidenceFileId ? (
            <div className="flex min-w-0 items-center gap-1.5">
              <dt className="sr-only">{t('cols.evidence')}</dt>
              <dd className="min-w-0">
                <EvidenceLink fileId={v.evidenceFileId} name={v.evidenceName} />
              </dd>
            </div>
          ) : null}
        </dl>
        {v.verifiedAt && v.verification !== 'unverified' ? (
          <p
            className={cn(
              'mt-3 flex items-center gap-1.5 border-t border-border pt-2.5 text-caption',
              v.verification === 'rejected' ? 'text-danger' : 'text-success',
            )}
          >
            {v.verification === 'rejected' ? (
              <ShieldAlert className="size-3.5" aria-hidden />
            ) : (
              <CheckCircle2 className="size-3.5" aria-hidden />
            )}
            {t(v.verification === 'rejected' ? 'lineage.rejectedBy' : 'lineage.reviewedBy', {
              name: v.verifiedByName ?? '—',
              date: v.verifiedAt.toLocaleDateString(locale, {
                timeZone: APP_TIME_ZONE,
                year: 'numeric',
                month: 'short',
                day: 'numeric',
              }),
            })}
          </p>
        ) : null}
      </div>
    </li>
  )
}
