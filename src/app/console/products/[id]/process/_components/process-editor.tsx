'use client'

import { useActionState, useEffect, useMemo, useState, useTransition } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { toast } from 'sonner'
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  CalendarClock,
  ClipboardPlus,
  FileBadge2,
  Layers,
  MapPin,
  Mountain,
  Plus,
  RotateCcw,
  Rocket,
  Trash2,
  UserPlus,
} from 'lucide-react'
import {
  Badge,
  Button,
  Checkbox,
  Dialog,
  Field,
  FormMessage,
  Input,
  Select,
  Sheet,
  SubmitButton,
} from '@/components/ui'
import { DATA_SETS, GROUP_LABELS, type AttrGroup, type AttributeDef } from '@/domain/datasets'
import { OPTIONAL_STEPS } from '@/domain/process-templates'
import type { DataSetVersion } from '@/server/db/schema'
import type { ActionResult } from '@/lib/action'
import { cn } from '@/lib/cn'
import { CompletenessRing, OWNER_STYLE, OwnerChip, type OwnerKind } from '@/app/console/tasks/_components/flow-ui'
import { NewRequestSheet, type RequestSheetData } from '@/app/console/tasks/_components/new-request-sheet'
import type { createTaskAction } from '@/app/console/tasks/actions'
import {
  addStepAction,
  moveStepAction,
  publishMapAction,
  removeStepAction,
  resetTemplateAction,
  updateStepAction,
} from '../actions'

export type StepOwner =
  | { type: 'user'; id: string; name: string }
  | { type: 'party'; id: string; name: string; nameZh: string | null; kind: OwnerKind }
  | null

export interface StepVM {
  id: string
  key: string
  name: string
  nameZh: string | null
  siteId: string | null
  siteName: string | null
  siteNameZh: string | null
  cadence: 'per_heat' | 'monthly' | 'annual' | 'once'
  attributeKeys: string[]
  owner: StepOwner
  filled: number
  total: number
}

export interface ProcessEditorProps {
  product: {
    id: string
    name: string
    nameZh: string | null
    route: string
    routeLabel: string
    dataSet: DataSetVersion
  }
  map: { id: string; version: number; status: string } | null
  steps: StepVM[]
  sites: { id: string; name: string; nameZh: string | null; function: string; partyId: string | null }[]
  parties: { id: string; name: string; nameZh: string | null; kind: string; ownerKind: OwnerKind }[]
  users: { id: string; name: string; email: string }[]
  latestHeat: { id: string; code: string } | null
  requestData: RequestSheetData | null
  createTask: typeof createTaskAction
}

type OwnerMode = 'none' | 'user' | 'supplier' | 'third_party'

function ownerMode(o: StepOwner): OwnerMode {
  if (!o) return 'none'
  if (o.type === 'user') return 'user'
  return o.kind === 'supplier' || o.kind === 'sub_supplier' ? 'supplier' : 'third_party'
}

export function ProcessEditor(props: ProcessEditorProps) {
  const { product, map, steps, latestHeat } = props
  const t = useTranslations('process')
  const locale = useLocale()
  const L = (en: string, zh: string | null | undefined) => (locale === 'zh-CN' && zh ? zh : en)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const [resetOpen, setResetOpen] = useState(false)
  const [requestOpen, setRequestOpen] = useState(false)
  const [pending, start] = useTransition()

  const selectedIndex = steps.findIndex((s) => s.id === selectedId)
  const selected = selectedIndex >= 0 ? steps[selectedIndex] : undefined
  const isDraft = map?.status === 'draft'
  const assigned = steps.filter((s) => s.owner).length
  const external = steps.filter((s) => s.owner?.type === 'party').length

  const run = (
    fn: () => Promise<ActionResult<{ stepId: string }> | ActionResult>,
    after?: (r: ActionResult<{ stepId: string }>) => void,
  ) =>
    start(async () => {
      const r = (await fn()) as ActionResult<{ stepId: string }>
      if (!r.ok) toast.error(r.error)
      else {
        if (r.message) toast.success(r.message)
        after?.(r)
      }
    })

  const move = (dir: -1 | 1) => {
    if (!selected) return
    run(
      () => moveStepAction({ productId: product.id, stepId: selected.id, position: selectedIndex, dir }),
      (r) => {
        if (r.ok && r.data?.stepId) setSelectedId(r.data.stepId)
      },
    )
  }

  if (!map) {
    return (
      <div className="flex flex-col items-center gap-5 card-surface px-6 py-14 text-center">
        <span className="grid size-12 place-items-center rounded-full border border-border bg-surface-2 text-muted">
          <Layers className="size-5" aria-hidden />
        </span>
        <div className="max-w-md">
          <h2 className="display-sm text-fg">{t('empty.title')}</h2>
          <p className="mt-2 text-sm text-muted">{t('empty.description', { route: product.routeLabel })}</p>
        </div>
        <Button onClick={() => run(() => resetTemplateAction({ productId: product.id }))} loading={pending}>
          <Layers aria-hidden />
          {t('empty.cta', { route: product.routeLabel })}
        </Button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      {/* toolbar */}
      <div className="flex flex-col gap-3 card-surface px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-2 rounded-control border border-border bg-surface-2 px-2.5 py-1 text-caption">
            <span className="text-subtle">{t('toolbar.version')}</span>
            <span className="font-medium text-fg tabular-nums">v{map.version}</span>
          </span>
          {isDraft ? (
            <Badge tone="warning" icon={CalendarClock}>
              {t('status.draft')}
            </Badge>
          ) : (
            <Badge tone="success" icon={BadgeCheck}>
              {t('status.active')}
            </Badge>
          )}
          <span className="text-caption text-muted">
            {t('toolbar.summary', { steps: steps.length, assigned, external })}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex items-center rounded-control border border-border"
            role="group"
            aria-label={t('toolbar.reorder')}
          >
            <Button
              variant="ghost"
              size="sm"
              className="rounded-r-none"
              onClick={() => move(-1)}
              disabled={!selected || selectedIndex === 0 || pending}
              aria-label={t('toolbar.moveLeft')}
              title={t('toolbar.moveLeft')}
            >
              <ArrowLeft aria-hidden />
            </Button>
            <span className="h-5 w-px bg-border" aria-hidden />
            <Button
              variant="ghost"
              size="sm"
              className="rounded-l-none"
              onClick={() => move(1)}
              disabled={!selected || selectedIndex === steps.length - 1 || pending}
              aria-label={t('toolbar.moveRight')}
              title={t('toolbar.moveRight')}
            >
              <ArrowRight aria-hidden />
            </Button>
          </div>
          <Button variant="secondary" size="sm" onClick={() => setAddOpen(true)} disabled={pending}>
            <Plus aria-hidden />
            {t('toolbar.add')}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setResetOpen(true)} disabled={pending}>
            <RotateCcw aria-hidden />
            {t('toolbar.reset')}
          </Button>
          {isDraft ? (
            <Button size="sm" onClick={() => run(() => publishMapAction({ productId: product.id }))} loading={pending}>
              <Rocket aria-hidden />
              {t('toolbar.publish', { version: map.version })}
            </Button>
          ) : null}
        </div>
      </div>

      {!isDraft ? (
        <p className="flex items-center gap-2 text-caption text-muted">
          <BadgeCheck className="size-3.5 shrink-0 text-success" aria-hidden />
          {t('activeNote', { next: map.version + 1 })}
        </p>
      ) : (
        <p className="flex items-center gap-2 text-caption text-warning">
          <CalendarClock className="size-3.5 shrink-0" aria-hidden />
          {t('draftNote')}
        </p>
      )}

      {/* flow canvas */}
      <div className="relative overflow-hidden card-surface">
        <div className="pointer-events-none absolute inset-0 steel-texture opacity-60" aria-hidden />
        <div className="relative overflow-x-auto px-5 py-8">
          <ol className="flex min-w-max items-stretch" aria-label={t('flowLabel')}>
            <Terminal icon={Mountain} label={t('flow.inputs')} sub={t('flow.inputsSub')} />
            <Connector />
            {steps.map((s, i) => (
              <li key={s.id} className="flex items-stretch">
                <StepNode
                  step={s}
                  index={i}
                  selected={s.id === selectedId}
                  locale={locale}
                  latestHeat={latestHeat?.code ?? null}
                  onOpen={() => {
                    setSelectedId(s.id)
                    setSheetOpen(true)
                  }}
                  onSelect={() => setSelectedId(s.id)}
                />
                <Connector />
              </li>
            ))}
            <Terminal
              icon={FileBadge2}
              label={t('flow.passport')}
              sub={t('flow.passportSub', { ds: product.dataSet })}
              accent
            />
          </ol>
        </div>
        {steps.length === 0 ? (
          <p className="relative px-5 pb-6 text-center text-caption text-muted">{t('noSteps')}</p>
        ) : null}
      </div>

      {/* legend */}
      <div
        className="flex flex-wrap items-center gap-x-5 gap-y-2 text-caption text-muted"
        aria-label={t('legend.title')}
      >
        <span className="eyebrow">{t('legend.title')}</span>
        {(['internal', 'supplier', 'third_party'] as const).map((k) => {
          const s = OWNER_STYLE[k]
          const Icon = s.icon
          return (
            <span key={k} className="inline-flex items-center gap-1.5">
              <span className={cn('grid size-5 place-items-center rounded-full border', toneRing[s.tone])}>
                <Icon className="size-3" aria-hidden />
              </span>
              {t(`legend.${k}`)}
            </span>
          )
        })}
        <span className="inline-flex items-center gap-1.5">
          <span className="grid size-5 place-items-center rounded-full border border-dashed border-warning text-warning">
            <UserPlus className="size-3" aria-hidden />
          </span>
          {t('legend.unassigned')}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <CompletenessRing filled={2} total={3} size={20} label={t('legend.ring')} />
          {latestHeat ? t('legend.ringHeat', { code: latestHeat.code }) : t('legend.ringNoHeat')}
        </span>
      </div>

      {/* step sheet */}
      {selected ? (
        <StepSheet
          key={selected.id}
          open={sheetOpen}
          onOpenChange={setSheetOpen}
          step={selected}
          index={selectedIndex}
          count={steps.length}
          props={props}
          pending={pending}
          onMove={move}
          onRemove={() =>
            run(
              () => removeStepAction({ productId: product.id, stepId: selected.id }),
              () => {
                setSheetOpen(false)
                setSelectedId(null)
              },
            )
          }
          onSaved={(id) => setSelectedId(id)}
          onRequest={() => setRequestOpen(true)}
        />
      ) : null}

      {props.requestData ? (
        <NewRequestSheet
          data={props.requestData}
          action={props.createTask}
          open={requestOpen}
          onOpenChange={setRequestOpen}
          initialProductId={product.id}
          initialStepId={selected?.id}
          lockProduct
        />
      ) : null}

      {/* add step */}
      <AddStepDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        existingKeys={steps.map((s) => s.key)}
        afterName={selected ? L(selected.name, selected.nameZh) : null}
        pending={pending}
        onAdd={(input) =>
          run(
            () => addStepAction({ productId: product.id, afterStepId: selected?.id ?? null, ...input }),
            (r) => {
              setAddOpen(false)
              if (r.ok && r.data?.stepId) setSelectedId(r.data.stepId)
            },
          )
        }
      />

      {/* reset */}
      <Dialog
        open={resetOpen}
        onOpenChange={setResetOpen}
        title={t('reset.title')}
        description={t('reset.description', { route: product.routeLabel })}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setResetOpen(false)}>
              {t('cancel')}
            </Button>
            <Button
              variant="danger"
              loading={pending}
              onClick={() =>
                run(
                  () => resetTemplateAction({ productId: product.id }),
                  () => {
                    setResetOpen(false)
                    setSelectedId(null)
                  },
                )
              }
            >
              <RotateCcw aria-hidden />
              {t('reset.confirm')}
            </Button>
          </div>
        }
      >
        <p className="text-sm text-muted">{t('reset.body')}</p>
      </Dialog>
    </div>
  )
}

const toneRing: Record<string, string> = {
  neutral: 'border-strong bg-surface-2 text-fg',
  info: 'border-info/40 bg-info-soft text-info',
  warning: 'border-warning/40 bg-warning-soft text-warning',
  accent: 'border-accent/40 bg-accent-soft text-accent',
  success: 'border-success/40 bg-success-soft text-success',
  danger: 'border-danger/40 bg-danger-soft text-danger',
}

const toneBar: Record<string, string> = {
  neutral: 'bg-strong',
  info: 'bg-info',
  warning: 'bg-warning',
  accent: 'bg-accent',
  success: 'bg-success',
  danger: 'bg-danger',
}

function Connector() {
  return (
    <div className="flex w-10 shrink-0 items-center" aria-hidden>
      <svg width="40" height="12" viewBox="0 0 40 12" className="overflow-visible">
        <line x1="2" y1="6" x2="33" y2="6" strokeWidth="1.5" strokeDasharray="0" className="stroke-strong" />
        <path
          d="M31 2 L37 6 L31 10"
          fill="none"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="stroke-strong"
        />
      </svg>
    </div>
  )
}

function Terminal({
  icon: Icon,
  label,
  sub,
  accent,
}: {
  icon: typeof Mountain
  label: string
  sub: string
  accent?: boolean
}) {
  return (
    <li className="flex w-28 shrink-0 flex-col items-center justify-center gap-2 text-center">
      <span
        className={cn(
          'grid size-12 place-items-center rounded-full border-2 bg-surface',
          accent ? 'border-success/50 text-success' : 'border-dashed border-strong text-muted',
        )}
      >
        <Icon className="size-5" aria-hidden />
      </span>
      <span className="text-caption font-medium text-fg">{label}</span>
      <span className="text-label text-subtle">{sub}</span>
    </li>
  )
}

function StepNode({
  step,
  index,
  selected,
  locale,
  latestHeat,
  onOpen,
  onSelect,
}: {
  step: StepVM
  index: number
  selected: boolean
  locale: string
  latestHeat: string | null
  onOpen: () => void
  onSelect: () => void
}) {
  const t = useTranslations('process')
  const primary = locale === 'zh-CN' && step.nameZh ? step.nameZh : step.name
  const secondary = locale === 'zh-CN' ? step.name : step.nameZh
  const kind: OwnerKind | null = step.owner ? (step.owner.type === 'user' ? 'internal' : step.owner.kind) : null
  const tone = kind ? OWNER_STYLE[kind].tone : 'warning'
  return (
    <button
      type="button"
      onClick={onOpen}
      onFocus={onSelect}
      aria-pressed={selected}
      aria-label={t('node.open', { name: primary })}
      className={cn(
        'group relative flex w-[236px] shrink-0 flex-col overflow-hidden rounded-card border bg-surface text-left shadow-sm transition-[box-shadow,border-color,transform] duration-150',
        'hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:hover:translate-y-0',
        selected ? 'border-accent ring-2 ring-accent/25' : 'border-border hover:border-strong',
      )}
    >
      <span className={cn('h-1 w-full', kind ? toneBar[tone] : 'bg-warning/50')} aria-hidden />
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[11px] text-subtle tabular-nums">{String(index + 1).padStart(2, '0')}</span>
          <span className="rounded-full border border-border bg-surface-2 px-2 py-0.5 text-label text-muted">
            {t(`cadence.${step.cadence}`)}
          </span>
        </div>
        <div className="min-w-0">
          <p className="line-clamp-2 text-[15px] leading-snug font-medium text-fg">{primary}</p>
          {secondary ? <p className="mt-0.5 truncate text-label text-subtle">{secondary}</p> : null}
        </div>
        <p className="flex min-w-0 items-center gap-1 text-caption text-muted">
          <MapPin className="size-3.5 shrink-0" aria-hidden />
          <span className="truncate">
            {(locale === 'zh-CN' && step.siteNameZh ? step.siteNameZh : step.siteName) ?? t('node.noSite')}
          </span>
        </p>
        <div className="min-h-6">
          {step.owner ? (
            <div className="flex flex-col gap-1.5">
              <OwnerChip owner={step.owner} locale={locale} compact />
              {step.owner.type === 'party' ? (
                <span
                  className={cn(
                    'inline-flex w-fit items-center gap-1 rounded-full border px-1.5 py-px text-[11px]',
                    toneRing[tone],
                  )}
                >
                  {t(`ownerKind.${step.owner.kind}`)}
                </span>
              ) : null}
            </div>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-warning/60 px-2 py-0.5 text-label text-warning">
              <UserPlus className="size-3" aria-hidden />
              {t('node.assign')}
            </span>
          )}
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-border bg-surface-2/60 px-4 py-2.5">
        <span className="text-caption text-muted tabular-nums">{t('node.attributes', { count: step.total })}</span>
        <span className="inline-flex items-center gap-2">
          <span className="text-label text-subtle tabular-nums">
            {latestHeat && step.total ? `${step.filled}/${step.total}` : ''}
          </span>
          <CompletenessRing
            filled={step.filled}
            total={latestHeat ? step.total : 0}
            size={28}
            label={t('node.ring', { filled: step.filled, total: step.total })}
          />
        </span>
      </div>
    </button>
  )
}

type StepResult = ActionResult<{ stepId: string }>
const INITIAL: StepResult = { ok: true }

function StepSheet({
  open,
  onOpenChange,
  step,
  index,
  count,
  props,
  pending,
  onMove,
  onRemove,
  onSaved,
  onRequest,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  step: StepVM
  index: number
  count: number
  props: ProcessEditorProps
  pending: boolean
  onMove: (dir: -1 | 1) => void
  onRemove: () => void
  onSaved: (id: string) => void
  onRequest: () => void
}) {
  const t = useTranslations('process')
  const locale = useLocale()
  const L = (en: string, zh: string | null | undefined) => (locale === 'zh-CN' && zh ? zh : en)
  const [state, action] = useActionState<StepResult, FormData>(updateStepAction, INITIAL)
  const fe = state.ok ? undefined : state.fieldErrors
  const [mode, setMode] = useState<OwnerMode>(ownerMode(step.owner))
  const [ownerId, setOwnerId] = useState<string>(step.owner?.id ?? '')
  const [attrs, setAttrs] = useState<string[]>(step.attributeKeys)
  const [confirmRemove, setConfirmRemove] = useState(false)

  useEffect(() => {
    if (state.ok && state.message) {
      toast.success(state.message)
      if (state.data?.stepId) onSaved(state.data.stepId)
    }
    // run once per action result only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state])

  const dataSetAttrs = DATA_SETS[props.product.dataSet].attributes
  const grouped = useMemo(() => {
    const m = new Map<AttrGroup, AttributeDef[]>()
    for (const a of dataSetAttrs) m.set(a.group, [...(m.get(a.group) ?? []), a])
    return [...m.entries()]
  }, [dataSetAttrs])
  const elsewhere = useMemo(() => {
    const m = new Map<string, string>()
    for (const s of props.steps) if (s.id !== step.id) for (const k of s.attributeKeys) m.set(k, L(s.name, s.nameZh))
    return m
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.steps, step.id, locale])

  const ownerOptions =
    mode === 'user'
      ? props.users.map((u) => ({ id: u.id, label: `${u.name} · ${u.email}` }))
      : mode === 'supplier'
        ? props.parties
            .filter((p) => p.kind === 'supplier')
            .map((p) => ({ id: p.id, label: `${L(p.name, p.nameZh)} · ${t(`ownerKind.${p.ownerKind}`)}` }))
        : mode === 'third_party'
          ? props.parties
              .filter((p) => p.kind === 'third_party')
              .map((p) => ({ id: p.id, label: `${L(p.name, p.nameZh)} · ${t(`ownerKind.${p.ownerKind}`)}` }))
          : []

  const ownSites = props.sites.filter((s) => !s.partyId)
  const partySites = props.sites.filter((s) => s.partyId)
  const toggle = (k: string) => setAttrs((a) => (a.includes(k) ? a.filter((x) => x !== k) : [...a, k]))

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={L(step.name, step.nameZh)}
      description={t('sheet.description', { n: index + 1, count })}
    >
      <form action={action} className="flex flex-col gap-7">
        <input type="hidden" name="productId" value={props.product.id} />
        <input type="hidden" name="stepId" value={step.id} />
        <input type="hidden" name="position" value={index} />

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={t('fields.name')} htmlFor="step-name" required error={fe?.name}>
            <Input id="step-name" name="name" defaultValue={step.name} required maxLength={80} />
          </Field>
          <Field label={t('fields.nameZh')} htmlFor="step-name-zh" error={fe?.nameZh}>
            <Input id="step-name-zh" name="nameZh" defaultValue={step.nameZh ?? ''} maxLength={80} lang="zh-CN" />
          </Field>
          <Field label={t('fields.site')} htmlFor="step-site" error={fe?.siteId}>
            <Select id="step-site" name="siteId" defaultValue={step.siteId ?? ''}>
              <option value="">{t('node.noSite')}</option>
              {ownSites.length ? (
                <optgroup label={t('fields.ownSites')}>
                  {ownSites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {L(s.name, s.nameZh)}
                    </option>
                  ))}
                </optgroup>
              ) : null}
              {partySites.length ? (
                <optgroup label={t('fields.partySites')}>
                  {partySites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {L(s.name, s.nameZh)}
                    </option>
                  ))}
                </optgroup>
              ) : null}
            </Select>
          </Field>
          <Field label={t('fields.cadence')} htmlFor="step-cadence">
            <Select id="step-cadence" name="cadence" defaultValue={step.cadence}>
              {(['per_heat', 'monthly', 'annual', 'once'] as const).map((c) => (
                <option key={c} value={c}>
                  {t(`cadence.${c}`)}
                </option>
              ))}
            </Select>
          </Field>
        </section>

        <section>
          <h3 className="mb-1 heading-sm text-fg">{t('sheet.owner')}</h3>
          <p className="mb-3 text-caption text-muted">{t('sheet.ownerHint')}</p>
          <input type="hidden" name="ownerMode" value={mode} />
          <div role="radiogroup" aria-label={t('sheet.owner')} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(['user', 'supplier', 'third_party', 'none'] as const).map((m) => {
              const k: OwnerKind | null =
                m === 'user' ? 'internal' : m === 'supplier' ? 'supplier' : m === 'third_party' ? 'third_party' : null
              const Icon = k ? OWNER_STYLE[k].icon : UserPlus
              return (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={mode === m}
                  onClick={() => {
                    setMode(m)
                    setOwnerId('')
                  }}
                  className={cn(
                    'flex flex-col items-start gap-1.5 rounded-control border px-3 py-2.5 text-left transition-colors',
                    mode === m ? 'border-accent bg-accent-soft' : 'border-border bg-surface hover:border-strong',
                  )}
                >
                  <span
                    className={cn(
                      'grid size-6 place-items-center rounded-full border',
                      k ? toneRing[OWNER_STYLE[k].tone] : 'border-dashed border-strong text-subtle',
                    )}
                  >
                    <Icon className="size-3.5" aria-hidden />
                  </span>
                  <span className="text-caption font-medium text-fg">{t(`ownerMode.${m}`)}</span>
                </button>
              )
            })}
          </div>
          {mode !== 'none' ? (
            <div className="mt-3">
              <Field label={t(`ownerPick.${mode}`)} htmlFor="step-owner" required error={fe?.ownerId}>
                <Select
                  id="step-owner"
                  name="ownerId"
                  value={ownerId}
                  onChange={(e) => setOwnerId(e.target.value)}
                  required
                >
                  <option value="" disabled>
                    {t('sheet.choose')}
                  </option>
                  {ownerOptions.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
                </Select>
              </Field>
              {ownerOptions.length === 0 ? (
                <p className="mt-1.5 text-label text-subtle">{t('sheet.noOwners')}</p>
              ) : null}
            </div>
          ) : null}
        </section>

        <section>
          <div className="mb-3 flex items-end justify-between gap-2">
            <div>
              <h3 className="heading-sm text-fg">{t('sheet.attributes')}</h3>
              <p className="mt-0.5 text-caption text-muted">
                {t('sheet.attributesHint', { ds: props.product.dataSet })}
              </p>
            </div>
            <span className="text-label text-subtle tabular-nums">{t('node.attributes', { count: attrs.length })}</span>
          </div>
          <div className="flex max-h-80 flex-col gap-4 overflow-y-auto rounded-card border border-border p-3">
            {grouped.map(([g, list]) => (
              <div key={g}>
                <p className="mb-1.5 eyebrow">{locale === 'zh-CN' ? GROUP_LABELS[g].zh : GROUP_LABELS[g].en}</p>
                <div className="flex flex-col gap-1">
                  {list.map((a) => {
                    const other = elsewhere.get(a.key)
                    return (
                      <div
                        key={a.key}
                        className="flex items-start justify-between gap-2 rounded-[6px] px-1 py-0.5 hover:bg-surface-2"
                      >
                        <Checkbox
                          id={`step-attr-${a.key}`}
                          name="attributeKeys"
                          value={a.key}
                          checked={attrs.includes(a.key)}
                          onChange={() => toggle(a.key)}
                          label={L(a.label, a.labelZh)}
                          description={a.necessity === 'mandatory' ? t('sheet.mandatory') : undefined}
                        />
                        {other ? (
                          <span className="mt-0.5 max-w-[40%] shrink-0 truncate text-label text-subtle" title={other}>
                            {t('sheet.alsoIn', { step: other })}
                          </span>
                        ) : null}
                      </div>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>

        <FormMessage state={state.ok ? null : state} />

        <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onMove(-1)}
              disabled={index === 0 || pending}
              aria-label={t('toolbar.moveLeft')}
            >
              <ArrowLeft aria-hidden />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onMove(1)}
              disabled={index === count - 1 || pending}
              aria-label={t('toolbar.moveRight')}
            >
              <ArrowRight aria-hidden />
            </Button>
            {confirmRemove ? (
              <span className="inline-flex items-center gap-2">
                <Button type="button" variant="danger" size="sm" onClick={onRemove} loading={pending}>
                  {t('sheet.confirmRemove')}
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmRemove(false)}>
                  {t('cancel')}
                </Button>
              </span>
            ) : (
              <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmRemove(true)}>
                <Trash2 aria-hidden />
                {t('sheet.remove')}
              </Button>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            {props.requestData ? (
              <Button type="button" variant="secondary" onClick={onRequest} disabled={step.attributeKeys.length === 0}>
                <ClipboardPlus aria-hidden />
                {t('sheet.request')}
              </Button>
            ) : null}
            <SubmitButton pendingLabel={t('sheet.saving')}>{t('sheet.save')}</SubmitButton>
          </div>
        </div>
      </form>
    </Sheet>
  )
}

function AddStepDialog({
  open,
  onOpenChange,
  existingKeys,
  afterName,
  pending,
  onAdd,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  existingKeys: string[]
  afterName: string | null
  pending: boolean
  onAdd: (input: { templateKey?: string; name?: string; nameZh?: string }) => void
}) {
  const t = useTranslations('process')
  const locale = useLocale()
  const [name, setName] = useState('')
  const [nameZh, setNameZh] = useState('')
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={t('add.title')}
      description={afterName ? t('add.after', { name: afterName }) : t('add.description')}
    >
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {OPTIONAL_STEPS.map((s) => {
            const exists = existingKeys.includes(s.key)
            return (
              <button
                key={s.key}
                type="button"
                disabled={pending}
                onClick={() => onAdd({ templateKey: s.key })}
                className="group flex items-start gap-3 rounded-card border border-border bg-surface p-3 text-left transition-colors hover:border-accent hover:bg-accent-soft disabled:opacity-50"
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-control border border-border bg-surface-2 text-muted group-hover:text-accent">
                  <Plus className="size-4" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-fg">{locale === 'zh-CN' ? s.nameZh : s.name}</span>
                  <span className="block text-label text-subtle">
                    {locale === 'zh-CN' ? s.name : s.nameZh}
                    {exists ? ` · ${t('add.exists')}` : ''}
                  </span>
                </span>
              </button>
            )
          })}
        </div>
        <form
          className="flex flex-col gap-3 rounded-card border border-dashed border-strong p-4"
          onSubmit={(e) => {
            e.preventDefault()
            onAdd({ name: name.trim(), nameZh: nameZh.trim() })
          }}
        >
          <p className="text-sm font-medium text-fg">{t('add.custom')}</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label={t('fields.name')} htmlFor="add-name">
              <Input
                id="add-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={80}
                placeholder={t('add.namePlaceholder')}
              />
            </Field>
            <Field label={t('fields.nameZh')} htmlFor="add-name-zh">
              <Input
                id="add-name-zh"
                value={nameZh}
                onChange={(e) => setNameZh(e.target.value)}
                maxLength={80}
                lang="zh-CN"
                placeholder={t('add.nameZhPlaceholder')}
              />
            </Field>
          </div>
          <div className="flex justify-end">
            <Button type="submit" variant="secondary" disabled={pending || (!name.trim() && !nameZh.trim())}>
              <Plus aria-hidden />
              {t('add.customSubmit')}
            </Button>
          </div>
        </form>
      </div>
    </Dialog>
  )
}
