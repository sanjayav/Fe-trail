'use client'

import Link from 'next/link'
import { useActionState, useEffect, useMemo, useState, useTransition } from 'react'
import { motion } from 'motion/react'
import { useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { ArrowLeft, Check, CircleSlash, Lock, MoonStar, RotateCcw, Search, ShieldOff } from 'lucide-react'
import { Avatar, Badge, Button, Dialog, Select } from '@/components/ui'
import { cn } from '@/lib/cn'
import { initialActionState, type ActionResult } from '@/lib/action'
import type { AccessReviewDecision, MembershipKind, RoleKey } from '@/server/db/schema'
import { closeAccessReviewAction, decideReviewItemsAction } from '../actions'
import { ProgressRing } from './progress-ring'

export interface ReviewItemView {
  id: string
  userId: string
  userName: string
  kind: MembershipKind | null
  role: RoleKey
  roleLabel: string
  scopeLabel: string
  scopeDetail: string | null
  lastLogin: string | null
  dormant: boolean
  decision: AccessReviewDecision
  decidedByName: string | null
}

export interface ReviewHeaderView {
  id: string
  name: string
  status: 'open' | 'closed'
  createdByName: string | null
  createdAt: string
  dueAt: string | null
  closedAt: string | null
}

type DecisionFilter = 'all' | AccessReviewDecision

export function ReviewBoard({
  review,
  items: initialItems,
  canEdit,
}: {
  review: ReviewHeaderView
  items: ReviewItemView[]
  canEdit: boolean
}) {
  const t = useTranslations('access.reviews')
  const tt = useTranslations('team')
  const [items, setItems] = useState(initialItems)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [q, setQ] = useState('')
  const [role, setRole] = useState<string>('')
  const [externalOnly, setExternalOnly] = useState(false)
  const [decision, setDecision] = useState<DecisionFilter>('all')
  const [pending, start] = useTransition()
  const [closeOpen, setCloseOpen] = useState(false)
  const [closeState, closeAction, closing] = useActionState<ActionResult, FormData>(
    closeAccessReviewAction,
    initialActionState,
  )
  const editable = canEdit && review.status === 'open'

  useEffect(() => setItems(initialItems), [initialItems])
  useEffect(() => {
    if (closeState.ok && closeState.message) {
      toast.success(closeState.message)
      setCloseOpen(false)
    }
    if (!closeState.ok) toast.error(closeState.error)
  }, [closeState])

  const roles = useMemo(() => {
    const m = new Map<string, string>()
    for (const i of items) m.set(i.role, i.roleLabel)
    return [...m.entries()]
  }, [items])

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return items.filter(
      (i) =>
        (!needle || i.userName.toLowerCase().includes(needle) || i.scopeLabel.toLowerCase().includes(needle)) &&
        (!role || i.role === role) &&
        (!externalOnly || (i.kind !== null && i.kind !== 'internal')) &&
        (decision === 'all' || i.decision === decision),
    )
  }, [items, q, role, externalOnly, decision])

  const counts = useMemo(
    () => ({
      keep: items.filter((i) => i.decision === 'keep').length,
      revoke: items.filter((i) => i.decision === 'revoke').length,
      pending: items.filter((i) => i.decision === 'pending').length,
    }),
    [items],
  )
  const decided = counts.keep + counts.revoke

  const decide = (ids: string[], d: AccessReviewDecision) => {
    if (!ids.length) return
    const before = items
    setItems((xs) => xs.map((x) => (ids.includes(x.id) ? { ...x, decision: d } : x)))
    start(async () => {
      const res = await decideReviewItemsAction({ reviewId: review.id, itemIds: ids, decision: d })
      if (!res.ok) {
        setItems(before)
        toast.error(res.error)
      } else if (ids.length > 1) {
        toast.success(t('bulkDone', { n: ids.length }))
        setSelected(new Set())
      }
    })
  }

  const allShownSelected = shown.length > 0 && shown.every((i) => selected.has(i.id))
  const toggleAll = () =>
    setSelected((s) => {
      const n = new Set(s)
      if (allShownSelected) shown.forEach((i) => n.delete(i.id))
      else shown.forEach((i) => n.add(i.id))
      return n
    })
  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  return (
    <div className="flex flex-col gap-5">
      <Link
        href="/console/access?tab=reviews"
        className="inline-flex w-fit items-center gap-1.5 text-caption text-muted hover:text-fg"
      >
        <ArrowLeft className="size-3.5" aria-hidden />
        {t('back')}
      </Link>

      {/* Campaign header */}
      <section className="flex flex-col gap-5 card-surface px-5 py-5 md:flex-row md:items-center">
        <ProgressRing
          value={decided}
          max={items.length}
          size={84}
          stroke={7}
          tone={decided === items.length ? 'success' : 'accent'}
          label={t('progress', { decided, total: items.length })}
        >
          <span className="flex flex-col items-center leading-none">
            <span className="text-lg font-semibold">
              {items.length ? Math.round((decided / items.length) * 100) : 100}%
            </span>
          </span>
        </ProgressRing>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="heading-md text-fg">{review.name}</h2>
            {review.status === 'open' ? (
              <Badge tone="accent" dot>
                {t('status.open')}
              </Badge>
            ) : (
              <Badge tone="neutral" icon={Lock}>
                {t('status.closed')}
              </Badge>
            )}
          </div>
          <p className="text-caption text-muted">
            {t('meta', { name: review.createdByName ?? tt('detail.system'), date: review.createdAt })}
            {review.dueAt ? ` · ${t('due', { date: review.dueAt })}` : ''}
            {review.closedAt ? ` · ${t('closedOn', { date: review.closedAt })}` : ''}
          </p>
          <div className="mt-1 flex flex-wrap gap-4 text-sm">
            <Stat label={t('decision.keep')} value={counts.keep} className="text-success" />
            <Stat label={t('decision.revoke')} value={counts.revoke} className="text-danger" />
            <Stat label={t('decision.pending')} value={counts.pending} className="text-muted" />
          </div>
        </div>
        {editable && (
          <Button type="button" onClick={() => setCloseOpen(true)} disabled={pending}>
            <Lock aria-hidden />
            {t('close')}
          </Button>
        )}
      </section>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-60">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-subtle"
            aria-hidden
          />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('search')}
            aria-label={t('search')}
            className="h-9 w-full rounded-control border border-border bg-surface pr-2 pl-8 text-sm outline-none placeholder:text-subtle focus:border-accent focus:ring-3 focus:ring-accent/15"
          />
        </div>
        <div className="w-48">
          <Select value={role} onChange={(e) => setRole(e.target.value)} aria-label={t('filterRole')}>
            <option value="">{t('allRoles')}</option>
            {roles.map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </Select>
        </div>
        <div className="inline-flex rounded-control border border-border bg-surface-2 p-1" role="radiogroup">
          {(['all', 'pending', 'keep', 'revoke'] as const).map((d) => (
            <button
              key={d}
              type="button"
              role="radio"
              aria-checked={decision === d}
              onClick={() => setDecision(d)}
              className={cn(
                'rounded-[6px] px-2.5 py-1 text-xs font-medium transition-colors',
                decision === d ? 'bg-surface text-fg shadow-xs' : 'text-muted hover:text-fg',
              )}
            >
              {d === 'all' ? t('all') : t(`decision.${d}`)}
            </button>
          ))}
        </div>
        <label className="ml-1 inline-flex cursor-pointer items-center gap-2 text-sm text-muted">
          <input
            type="checkbox"
            checked={externalOnly}
            onChange={(e) => setExternalOnly(e.target.checked)}
            className="size-4 accent-accent"
          />
          {t('externalOnly')}
        </label>
        <span className="ml-auto text-caption text-muted tabular-nums">
          {t('showing', { n: shown.length, total: items.length })}
        </span>
      </div>

      {/* Bulk bar */}
      {editable && selected.size > 0 && (
        <motion.div
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-wrap items-center gap-2 rounded-card border border-accent/25 bg-accent-soft px-4 py-2.5"
        >
          <span className="text-sm font-medium text-fg">{t('selected', { n: selected.size })}</span>
          <span className="flex-1" />
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => decide([...selected], 'keep')}
            disabled={pending}
          >
            <Check aria-hidden />
            {t('bulkKeep')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="danger"
            onClick={() => decide([...selected], 'revoke')}
            disabled={pending}
          >
            <ShieldOff aria-hidden />
            {t('bulkRevoke')}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
            {t('clearSelection')}
          </Button>
        </motion.div>
      )}

      {/* Items */}
      <div className="overflow-hidden card-surface">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-surface-2/50 text-left text-label text-subtle">
              {editable && (
                <th className="w-10 px-4 py-2.5">
                  <input
                    type="checkbox"
                    checked={allShownSelected}
                    onChange={toggleAll}
                    aria-label={t('selectAll')}
                    className="size-4 accent-accent"
                  />
                </th>
              )}
              <th className="px-4 py-2.5 font-medium">{t('columns.person')}</th>
              <th className="px-4 py-2.5 font-medium">{t('columns.access')}</th>
              <th className="px-4 py-2.5 font-medium">{t('columns.lastLogin')}</th>
              <th className="px-4 py-2.5 text-right font-medium">{t('columns.decision')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {shown.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-muted">
                  {t('noMatches')}
                </td>
              </tr>
            )}
            {shown.map((i) => (
              <tr
                key={i.id}
                className={cn(
                  'transition-colors',
                  selected.has(i.id) && 'bg-accent-soft/50',
                  i.decision === 'revoke' && 'bg-danger-soft/40',
                )}
              >
                {editable && (
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      checked={selected.has(i.id)}
                      onChange={() => toggle(i.id)}
                      aria-label={i.userName}
                      className="size-4 accent-accent"
                    />
                  </td>
                )}
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <Avatar name={i.userName} size="sm" />
                    <div className="flex min-w-0 flex-col">
                      <span className="truncate font-medium">{i.userName}</span>
                      <span className="text-[11px] text-subtle">{i.kind ? tt(`kinds.${i.kind}`) : '—'}</span>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-col">
                    <span className={cn('font-medium', i.decision === 'revoke' && 'text-danger line-through')}>
                      {i.roleLabel}
                    </span>
                    <span className="truncate text-caption text-muted">
                      {i.scopeLabel}
                      {i.scopeDetail ? ` · ${i.scopeDetail}` : ''}
                    </span>
                  </div>
                </td>
                <td className="px-4 py-3 whitespace-nowrap text-muted">
                  <span className="inline-flex items-center gap-1.5">
                    {i.dormant && <MoonStar className="size-3.5 text-warning" aria-label={t('dormant')} />}
                    {i.lastLogin ?? tt('members.never')}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  {editable ? (
                    <div className="inline-flex items-center gap-1 rounded-control border border-border bg-surface-2 p-0.5">
                      <DecisionButton
                        on={i.decision === 'keep'}
                        tone="keep"
                        onClick={() => decide([i.id], i.decision === 'keep' ? 'pending' : 'keep')}
                        label={t('decision.keep')}
                      />
                      <DecisionButton
                        on={i.decision === 'revoke'}
                        tone="revoke"
                        onClick={() => decide([i.id], i.decision === 'revoke' ? 'pending' : 'revoke')}
                        label={t('decision.revoke')}
                      />
                    </div>
                  ) : (
                    <Badge
                      tone={i.decision === 'keep' ? 'success' : i.decision === 'revoke' ? 'danger' : 'neutral'}
                      icon={i.decision === 'keep' ? Check : i.decision === 'revoke' ? ShieldOff : CircleSlash}
                    >
                      {t(`decision.${i.decision}`)}
                    </Badge>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog
        open={closeOpen}
        onOpenChange={setCloseOpen}
        title={t('closeTitle')}
        description={t('closeBody', { revoke: counts.revoke, pending: counts.pending })}
      >
        <form action={closeAction} className="flex flex-col gap-4">
          <input type="hidden" name="reviewId" value={review.id} />
          {counts.pending > 0 && (
            <p className="flex items-start gap-2 rounded-control border border-warning/25 bg-warning-soft px-3 py-2 text-caption text-warning">
              <RotateCcw className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              {t('closePendingNote', { n: counts.pending })}
            </p>
          )}
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="ghost" onClick={() => setCloseOpen(false)}>
              {tt('cancel')}
            </Button>
            <Button type="submit" loading={closing} variant={counts.revoke > 0 ? 'danger' : 'primary'}>
              {counts.revoke > 0 ? t('closeConfirmRevoke', { n: counts.revoke }) : t('closeConfirm')}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  )
}

function Stat({ label, value, className }: { label: string; value: number; className?: string }) {
  return (
    <span className="inline-flex items-baseline gap-1.5">
      <span className={cn('text-base font-semibold tabular-nums', className)}>{value}</span>
      <span className="text-caption text-muted">{label}</span>
    </span>
  )
}

function DecisionButton({
  on,
  tone,
  onClick,
  label,
}: {
  on: boolean
  tone: 'keep' | 'revoke'
  onClick: () => void
  label: string
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1 rounded-[6px] px-2.5 py-1 text-xs font-medium transition-colors',
        on
          ? tone === 'keep'
            ? 'bg-success text-surface shadow-xs'
            : 'bg-danger text-surface shadow-xs'
          : 'text-muted hover:bg-surface hover:text-fg',
      )}
    >
      {tone === 'keep' ? <Check className="size-3" aria-hidden /> : <ShieldOff className="size-3" aria-hidden />}
      {label}
    </button>
  )
}
