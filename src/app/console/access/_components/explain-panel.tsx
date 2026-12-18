'use client'

import { useActionState, useCallback, useEffect, useMemo, useState, useTransition } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useTranslations } from 'next-intl'
import { toast } from 'sonner'
import {
  Building2,
  CircleCheck,
  CircleX,
  Database,
  FileBadge2,
  Handshake,
  KeyRound,
  Layers,
  Loader2,
  Package,
  ShieldCheck,
  ShieldX,
  Target,
  UserRound,
  Workflow,
  type LucideIcon,
} from 'lucide-react'
import { Badge, Button, Dialog, Field, FormMessage, Select, SubmitButton } from '@/components/ui'
import { cn } from '@/lib/cn'
import { initialActionState, type ActionResult } from '@/lib/action'
import type { ScopeType } from '@/server/db/schema'
import { grantRoleAction } from '@/app/console/team/actions'
import { ExpiryField } from '@/app/console/team/_components/expiry-field'
import type { PickerOptions, PickerRole } from '@/app/console/team/_components/types'
import { explainAccessAction } from '../actions'
import { RequestAccessSheet } from './request-access-sheet'
import type {
  ExplainObjects,
  ExplainPeople,
  ExplainSuggestionView,
  ExplainTraceView,
  ExplainView,
  PermissionOption,
} from './types'

const TYPES: { type: ScopeType; icon: LucideIcon }[] = [
  { type: 'org', icon: Building2 },
  { type: 'product', icon: Package },
  { type: 'step', icon: Workflow },
  { type: 'passport', icon: FileBadge2 },
  { type: 'party', icon: Handshake },
  { type: 'masterdata', icon: Database },
]

export interface ExplainPanelProps {
  people: ExplainPeople[]
  permissions: PermissionOption[]
  objects: ExplainObjects
  initial: { userId: string; permission: string; scopeType: ScopeType; scopeId: string | null }
  canPickOthers: boolean
  roles: PickerRole[]
  options: PickerOptions
}

export function ExplainPanel(props: ExplainPanelProps) {
  const t = useTranslations('access.explain')
  const tt = useTranslations('team')
  const [userId, setUserId] = useState(props.initial.userId)
  const [permission, setPermission] = useState(props.initial.permission)
  const [scopeType, setScopeType] = useState<ScopeType>(props.initial.scopeType)
  const [scopeId, setScopeId] = useState<string | null>(props.initial.scopeId)
  const [result, setResult] = useState<ExplainView | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const [nonce, setNonce] = useState(0)
  const rerun = useCallback(() => setNonce((n) => n + 1), [])

  const targets = (type: ScopeType) =>
    type === 'product'
      ? props.objects.products
      : type === 'step'
        ? props.objects.steps
        : type === 'passport'
          ? props.objects.passports
          : type === 'party'
            ? props.objects.parties
            : type === 'masterdata'
              ? props.objects.areas
              : []

  const pickType = (type: ScopeType) => {
    setScopeType(type)
    setScopeId(type === 'org' ? null : (targets(type)[0]?.id ?? null))
  }

  useEffect(() => {
    if (scopeType !== 'org' && !scopeId) {
      setResult(null)
      return
    }
    start(async () => {
      const res = await explainAccessAction({ userId, permission, scopeType, scopeId })
      if (res.ok && res.data) {
        setResult(res.data)
        setError(null)
      } else if (!res.ok) {
        setError(res.error)
        setResult(null)
      }
    })
  }, [userId, permission, scopeType, scopeId, nonce])

  const permGroups = useMemo(() => {
    const m = new Map<string, PermissionOption[]>()
    for (const p of props.permissions) m.set(p.group, [...(m.get(p.group) ?? []), p])
    return [...m.entries()]
  }, [props.permissions])
  const peopleGroups = useMemo(() => {
    const m = new Map<string, ExplainPeople[]>()
    for (const p of props.people) m.set(p.kind, [...(m.get(p.kind) ?? []), p])
    return [...m.entries()]
  }, [props.people])

  const group = (items: { id: string; label: string; group?: string }[]) => {
    const m = new Map<string, typeof items>()
    for (const it of items) m.set(it.group ?? '', [...(m.get(it.group ?? '') ?? []), it])
    return [...m.entries()]
  }

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[380px_minmax(0,1fr)]">
      {/* Question */}
      <section className="flex flex-col self-start overflow-hidden card-surface xl:sticky xl:top-6">
        <header className="border-b border-border px-5 py-3.5">
          <h2 className="heading-sm text-fg">{t('question')}</h2>
          <p className="mt-0.5 text-caption text-muted">{t('questionHint')}</p>
        </header>
        <div className="flex flex-col gap-5 p-5">
          <Field label={t('who')} htmlFor="explain-user">
            <Select
              id="explain-user"
              value={userId}
              disabled={!props.canPickOthers}
              onChange={(e) => setUserId(e.target.value)}
            >
              {peopleGroups.map(([kind, ps]) => (
                <optgroup key={kind} label={tt(`kinds.${kind}`)}>
                  {ps.map((p) => (
                    <option key={p.userId} value={p.userId}>
                      {p.partyLabel ? `${p.name} · ${p.partyLabel}` : p.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </Select>
          </Field>

          <Field label={t('can')} htmlFor="explain-permission">
            <Select id="explain-permission" value={permission} onChange={(e) => setPermission(e.target.value)}>
              {permGroups.map(([g, ps]) => (
                <optgroup key={g} label={g}>
                  {ps.map((p) => (
                    <option key={p.key} value={p.key}>
                      {p.label} · {p.alt}
                    </option>
                  ))}
                </optgroup>
              ))}
            </Select>
          </Field>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1.5 text-sm font-medium text-fg">{t('on')}</legend>
            <div
              role="radiogroup"
              className="grid grid-cols-3 gap-1 rounded-control border border-border bg-surface-2 p-1"
            >
              {TYPES.map(({ type, icon: Icon }) => {
                const empty = type !== 'org' && targets(type).length === 0
                return (
                  <button
                    key={type}
                    type="button"
                    role="radio"
                    aria-checked={scopeType === type}
                    disabled={empty}
                    onClick={() => pickType(type)}
                    className={cn(
                      'flex items-center justify-center gap-1.5 rounded-[6px] px-2 py-1.5 text-xs font-medium transition-colors disabled:opacity-40',
                      scopeType === type ? 'bg-surface text-fg shadow-xs' : 'text-muted hover:text-fg',
                    )}
                  >
                    <Icon className="size-3.5" aria-hidden />
                    {tt(`scopeTypes.${type}`)}
                  </button>
                )
              })}
            </div>
            {scopeType !== 'org' && (
              <Select
                aria-label={tt(`scopeTypes.${scopeType}`)}
                value={scopeId ?? ''}
                onChange={(e) => setScopeId(e.target.value || null)}
                className={scopeType === 'passport' ? 'font-mono text-[13px]' : undefined}
              >
                {group(targets(scopeType)).map(([g, items]) =>
                  g ? (
                    <optgroup key={g} label={g}>
                      {items.map((it) => (
                        <option key={it.id} value={it.id}>
                          {it.label}
                        </option>
                      ))}
                    </optgroup>
                  ) : (
                    items.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.label}
                      </option>
                    ))
                  ),
                )}
              </Select>
            )}
          </fieldset>
          {!props.canPickOthers && <p className="text-caption text-muted">{t('selfOnly')}</p>}
        </div>
      </section>

      {/* Answer */}
      <div className="flex min-w-0 flex-col gap-4">
        {error && (
          <div className="rounded-card border border-danger/20 bg-danger-soft px-4 py-3 text-sm text-danger">
            {error}
          </div>
        )}
        {!result && !error && (
          <div className="grid h-48 place-items-center card-surface text-muted">
            <Loader2 className="size-5 animate-spin" aria-hidden />
          </div>
        )}
        <AnimatePresence mode="wait" initial={false}>
          {result && (
            <motion.div
              key={`${result.subject.userId}|${result.permission}|${result.object.type}|${result.object.id}|${result.allowed}|${nonce}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className={cn('flex flex-col gap-4', pending && 'opacity-70')}
            >
              <Verdict r={result} />
              {result.allowed ? <AllowedChain r={result} /> : <DeniedDetail r={result} />}
              {!result.allowed && (
                <Suggestions r={result} roles={props.roles} options={props.options} onGranted={rerun} />
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

function Verdict({ r }: { r: ExplainView }) {
  const t = useTranslations('access.explain')
  const Icon = r.allowed ? ShieldCheck : ShieldX
  const object = r.object.type === 'org' ? t('wholeOrg') : r.object.label
  return (
    <section
      className={cn(
        'relative flex items-center gap-4 overflow-hidden rounded-card border px-5 py-5',
        r.allowed ? 'border-success/25 bg-success-soft' : 'border-danger/20 bg-danger-soft',
      )}
      aria-live="polite"
    >
      <motion.span
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 420, damping: 22 }}
        className={cn(
          'grid size-12 shrink-0 place-items-center rounded-full bg-surface shadow-sm',
          r.allowed ? 'text-success' : 'text-danger',
        )}
      >
        <Icon className="size-6" aria-hidden />
      </motion.span>
      <div className="flex min-w-0 flex-col gap-1">
        <span className={cn('heading-md', r.allowed ? 'text-success' : 'text-danger')}>
          {r.allowed ? t('allowed') : t('denied')}
        </span>
        <p className="text-sm text-fg">
          {t(r.allowed ? 'sentenceAllowed' : 'sentenceDenied', {
            name: r.subject.name,
            permission: r.permissionLabel,
            object,
          })}
        </p>
        <span className="font-mono text-[11px] text-muted">
          can({r.permission}, {r.object.type}
          {r.object.id ? `:${r.object.label}` : ''}) → {String(r.allowed)}
        </span>
      </div>
    </section>
  )
}

function coverageText(t: ReturnType<typeof useTranslations>, tr: ExplainTraceView, r: ExplainView): string {
  const object = r.object.type === 'org' ? t('wholeOrg') : r.object.label
  return t(`coverage.${tr.coverage}`, { object, scope: tr.scopeLabel })
}

function AllowedChain({ r }: { r: ExplainView }) {
  const t = useTranslations('access.explain')
  const decisive = r.traces.filter((x) => x.decisive)
  const first = decisive[0]

  const steps: { icon: LucideIcon; title: React.ReactNode; meta?: React.ReactNode }[] = first
    ? [
        {
          icon: UserRound,
          title: t.rich('chain.holds', {
            name: r.subject.name,
            role: first.roleLabel,
            scope: first.scopeType === 'org' ? t('wholeOrg') : first.scopeLabel,
            b: (c) => <strong className="font-semibold text-fg">{c}</strong>,
          }),
          meta: [
            first.grantedBy && first.grantedAt
              ? t('chain.grantedBy', { name: first.grantedBy, date: first.grantedAt })
              : first.grantedAt
                ? t('chain.grantedOn', { date: first.grantedAt })
                : null,
            first.validUntil ? t('chain.expires', { date: first.validUntil }) : t('chain.expiresNever'),
          ]
            .filter(Boolean)
            .join(' · '),
        },
        {
          icon: Layers,
          title: t.rich('chain.includes', {
            role: first.roleLabel,
            permission: r.permissionLabel,
            b: (c) => <strong className="font-semibold text-fg">{c}</strong>,
          }),
          meta: (
            <code className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] text-fg">{r.permission}</code>
          ),
        },
        { icon: Target, title: coverageText(t, first, r) },
      ]
    : [
        {
          icon: ShieldCheck,
          title: t('chain.platform'),
          meta: t('chain.platformHint'),
        },
      ]

  return (
    <section className="card-surface px-5 py-4">
      <h3 className="mb-3 text-label font-semibold tracking-wide text-subtle uppercase">{t('reasoning')}</h3>
      <ol className="relative flex flex-col">
        {steps.map((s, i) => (
          <motion.li
            key={i}
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.08 * i, duration: 0.22 }}
            className="relative flex gap-3 pb-4 last:pb-0"
          >
            {i < steps.length - 1 && (
              <span aria-hidden className="absolute top-8 bottom-0 left-[15px] w-px bg-border" />
            )}
            <span className="z-10 grid size-8 shrink-0 place-items-center rounded-full border border-border bg-surface text-accent">
              <s.icon className="size-4" aria-hidden />
            </span>
            <div className="flex min-w-0 flex-col gap-1 pt-1">
              <span className="text-sm text-muted">{s.title}</span>
              {s.meta && <span className="text-caption text-subtle">{s.meta}</span>}
            </div>
          </motion.li>
        ))}
        <motion.li
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.08 * steps.length }}
          className="mt-3 flex items-center gap-2 border-t border-border pt-3 text-sm font-medium text-success"
        >
          <CircleCheck className="size-4" aria-hidden />
          {t('chain.result')}
        </motion.li>
      </ol>
      {decisive.length > 1 && (
        <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-border pt-3">
          <span className="text-caption text-muted">{t('alsoBy')}</span>
          {decisive.slice(1).map((d) => (
            <Badge key={d.id ?? d.role + d.scopeLabel} tone="success">
              {d.roleLabel}
              {d.scopeType === 'org' ? '' : ` · ${d.scopeLabel}`}
            </Badge>
          ))}
        </div>
      )}
    </section>
  )
}

function DeniedDetail({ r }: { r: ExplainView }) {
  const t = useTranslations('access.explain')
  const object = r.object.type === 'org' ? t('wholeOrg') : r.object.label
  return (
    <section className="card-surface px-5 py-4">
      <h3 className="mb-1 text-label font-semibold tracking-wide text-subtle uppercase">
        {t('checked', { n: r.traces.length })}
      </h3>
      {r.traces.length === 0 ? (
        <p className="py-2 text-sm text-muted">{t('noGrants', { name: r.subject.name })}</p>
      ) : (
        <ul className="divide-y divide-border">
          {r.traces.map((tr, i) => {
            const why = tr.expired
              ? t('why.expired', { date: tr.validUntil ?? '' })
              : !tr.hasPermission
                ? t('why.lacksPermission', { role: tr.roleLabel })
                : coverageText(t, tr, r)
            return (
              <motion.li
                key={tr.id ?? i}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.04 * i }}
                className="flex items-start gap-3 py-2.5"
              >
                <CircleX className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden />
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className={cn('text-sm font-medium', tr.expired && 'text-muted line-through')}>
                    {tr.roleLabel}
                    <span className="font-normal text-muted">
                      {' · '}
                      {tr.scopeType === 'org' ? t('wholeOrg') : tr.scopeLabel}
                    </span>
                  </span>
                  <span className="text-caption text-muted">{why}</span>
                </div>
              </motion.li>
            )
          })}
        </ul>
      )}
      <p className="mt-2 border-t border-border pt-3 text-caption text-muted">
        {t('deniedFooter', { permission: r.permissionLabel, object })}
      </p>
    </section>
  )
}

function Suggestions({
  r,
  roles,
  options,
  onGranted,
}: {
  r: ExplainView
  roles: PickerRole[]
  options: PickerOptions
  onGranted: () => void
}) {
  const t = useTranslations('access.explain')
  if (!r.suggestions.length) return null
  return (
    <section className="card-surface px-5 py-4">
      <h3 className="text-label font-semibold tracking-wide text-subtle uppercase">{t('wouldGrant')}</h3>
      <p className="mb-3 text-caption text-muted">{t('wouldGrantHint')}</p>
      <ul className="flex flex-col gap-2">
        {r.suggestions.map((s, i) => (
          <motion.li
            key={`${s.role}|${s.scopeType}|${s.scopeId}`}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 * i }}
            className="flex flex-col gap-3 rounded-control border border-border px-4 py-3 sm:flex-row sm:items-center"
          >
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
              <KeyRound className="size-4" aria-hidden />
            </span>
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="text-sm font-medium">
                {s.roleLabel}
                <span className="font-normal text-muted"> · {s.scopeLabel}</span>
                {i === 0 && (
                  <Badge tone="accent" className="ml-2 align-middle">
                    {t('leastPrivilege')}
                  </Badge>
                )}
              </span>
              <span className="truncate text-caption text-muted">{s.roleDescription}</span>
            </div>
            <div className="shrink-0">
              {s.canGrant ? (
                <GrantSuggestion s={s} r={r} onGranted={onGranted} />
              ) : r.subject.self ? (
                <RequestAccessSheet
                  roles={roles}
                  options={options}
                  size="sm"
                  variant="primary"
                  label={t('request')}
                  fixed={{
                    role: s.role,
                    scopeType: s.scopeType,
                    scopeId: s.scopeId,
                    summary: `${s.roleLabel} · ${s.scopeLabel}`,
                  }}
                />
              ) : (
                <span className="text-caption text-subtle">{t('askAdmin')}</span>
              )}
            </div>
          </motion.li>
        ))}
      </ul>
    </section>
  )
}

function GrantSuggestion({ s, r, onGranted }: { s: ExplainSuggestionView; r: ExplainView; onGranted: () => void }) {
  const t = useTranslations('access.explain')
  const tt = useTranslations('team')
  const [open, setOpen] = useState(false)
  const [state, action] = useActionState<ActionResult, FormData>(grantRoleAction, initialActionState)

  useEffect(() => {
    if (state.ok && state.message) {
      toast.success(state.message)
      setOpen(false)
      onGranted()
    }
  }, [state, onGranted])

  return (
    <>
      <Button type="button" size="sm" onClick={() => setOpen(true)}>
        <KeyRound aria-hidden />
        {t('grant')}
      </Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title={t('grantTitle')}
        description={t('grantBody', { name: r.subject.name, role: s.roleLabel, scope: s.scopeLabel })}
      >
        <form action={action} className="flex flex-col gap-5">
          <input type="hidden" name="userId" value={r.subject.userId} />
          <input type="hidden" name="role" value={s.role} />
          <input type="hidden" name="scopeType" value={s.scopeType} />
          <input type="hidden" name="scopeId" value={s.scopeId ?? ''} />
          <ExpiryField defaultPreset={r.subject.kind === 'internal' ? '30' : '7'} label={tt('grant.validUntil')} />
          {!state.ok && <FormMessage state={state} />}
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              {tt('cancel')}
            </Button>
            <SubmitButton>{t('grantConfirm')}</SubmitButton>
          </div>
        </form>
      </Dialog>
    </>
  )
}
