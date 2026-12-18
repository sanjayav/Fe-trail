'use client'

import { useActionState, useEffect, useMemo, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { Plus, Send } from 'lucide-react'
import { Button, Checkbox, Field, FormMessage, Input, Select, Sheet, SubmitButton } from '@/components/ui'
import { DATA_SETS, GROUP_LABELS, type AttrGroup, type AttributeDef } from '@/domain/datasets'
import type { DataSetVersion } from '@/server/db/schema'
import type { ActionResult } from '@/lib/action'
import { cn } from '@/lib/cn'
import type { OwnerKind } from './flow-ui'

export interface RequestStepOption {
  id: string
  name: string
  nameZh: string | null
  attributeKeys: string[]
  ownerType: 'user' | 'party' | null
  ownerUserId: string | null
  ownerPartyId: string | null
}

export interface RequestProductOption {
  id: string
  name: string
  nameZh: string | null
  dataSet: DataSetVersion
  steps: RequestStepOption[]
  units: { id: string; code: string; kind: string }[]
}

export interface RequestSheetData {
  products: RequestProductOption[]
  users: { id: string; name: string; email: string }[]
  parties: { id: string; name: string; nameZh: string | null; ownerKind: OwnerKind }[]
}

type Result = ActionResult<{ ids: string[] }>
type Action = (prev: Result, formData: FormData) => Promise<Result>
const INITIAL: Result = { ok: true }

export function NewRequestButton({
  data,
  action,
  defaultOpen = false,
  initialProductId,
}: {
  data: RequestSheetData
  action: Action
  /** Open the sheet on mount, e.g. when linked from the CBAM Copilot with `?new=1`. */
  defaultOpen?: boolean
  initialProductId?: string
}) {
  const t = useTranslations('tasks')
  const [open, setOpen] = useState(defaultOpen)
  return (
    <>
      <Button onClick={() => setOpen(true)} disabled={data.products.length === 0}>
        <Plus aria-hidden />
        {t('new.button')}
      </Button>
      <NewRequestSheet
        data={data}
        action={action}
        open={open}
        onOpenChange={setOpen}
        initialProductId={initialProductId}
      />
    </>
  )
}

export function NewRequestSheet({
  data,
  action,
  open,
  onOpenChange,
  initialProductId,
  initialStepId,
  lockProduct,
}: {
  data: RequestSheetData
  action: Action
  open: boolean
  onOpenChange: (o: boolean) => void
  initialProductId?: string
  initialStepId?: string
  lockProduct?: boolean
}) {
  const t = useTranslations('tasks')
  const locale = useLocale()
  const L = (en: string, zh: string | null | undefined) => (locale === 'zh-CN' && zh ? zh : en)
  const [state, formAction] = useActionState<Result, FormData>(action, INITIAL)
  const fe = state.ok ? undefined : state.fieldErrors

  const [productId, setProductId] = useState(initialProductId ?? data.products[0]?.id ?? '')
  const product = data.products.find((p) => p.id === productId)
  const [stepId, setStepId] = useState(initialStepId ?? '')
  const step = product?.steps.find((s) => s.id === stepId)
  const [subjectMode, setSubjectMode] = useState<'product' | 'trace_unit' | 'party'>(
    initialStepId ? 'trace_unit' : 'product',
  )
  const [units, setUnits] = useState<string[]>([])
  const [subjectParty, setSubjectParty] = useState('')
  const [attrs, setAttrs] = useState<string[]>(step?.attributeKeys ?? [])
  const [assignee, setAssignee] = useState(ownerValue(step))
  const [unitKind, setUnitKind] = useState<'heat' | 'coil' | 'all'>('heat')

  // re-seed when the sheet opens for a given step
  useEffect(() => {
    if (!open) return
    const pid = initialProductId ?? data.products[0]?.id ?? ''
    setProductId(pid)
    const p = data.products.find((x) => x.id === pid)
    const s = p?.steps.find((x) => x.id === initialStepId)
    setStepId(s?.id ?? '')
    setAttrs(s?.attributeKeys ?? [])
    setAssignee(ownerValue(s))
    setSubjectMode(s ? 'trace_unit' : 'product')
    const latest = p?.units.find((u) => u.kind === 'heat')
    setUnits(s && latest ? [latest.id] : [])
  }, [open, initialProductId, initialStepId, data.products])

  useEffect(() => {
    if (state.ok && state.message) {
      toast.success(state.message)
      onOpenChange(false)
    }
  }, [state, onOpenChange])

  const dataSetAttrs = useMemo(() => (product ? DATA_SETS[product.dataSet].attributes : []), [product])
  const grouped = useMemo(() => {
    const m = new Map<AttrGroup, AttributeDef[]>()
    for (const a of dataSetAttrs) m.set(a.group, [...(m.get(a.group) ?? []), a])
    return [...m.entries()]
  }, [dataSetAttrs])

  const onStep = (id: string) => {
    setStepId(id)
    const s = product?.steps.find((x) => x.id === id)
    if (s) {
      setAttrs(s.attributeKeys)
      setAssignee(ownerValue(s))
    }
  }
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])
  const visibleUnits = (product?.units ?? []).filter((u) => unitKind === 'all' || u.kind === unitKind)

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={t('new.title')} description={t('new.description')} size="lg">
      <form action={formAction} className="flex flex-col gap-6">
        {/* 1 · product & step */}
        <Section n={1} title={t('new.whatFor')}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label={t('cols.product')} htmlFor="req-product" required error={fe?.productId}>
              {lockProduct && product ? (
                <>
                  <input type="hidden" name="productId" value={product.id} />
                  <Input id="req-product" value={L(product.name, product.nameZh)} readOnly />
                </>
              ) : (
                <Select
                  id="req-product"
                  name="productId"
                  value={productId}
                  onChange={(e) => {
                    setProductId(e.target.value)
                    setStepId('')
                    setAttrs([])
                    setUnits([])
                  }}
                >
                  {data.products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {L(p.name, p.nameZh)}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label={t('new.step')} htmlFor="req-step" hint={t('new.stepHint')}>
              <Select id="req-step" name="stepId" value={stepId} onChange={(e) => onStep(e.target.value)}>
                <option value="">{t('new.noStep')}</option>
                {(product?.steps ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {L(s.name, s.nameZh)}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        </Section>

        {/* 2 · subject */}
        <Section n={2} title={t('new.subject')}>
          <div role="radiogroup" aria-label={t('new.subject')} className="grid grid-cols-3 gap-2">
            {(['product', 'trace_unit', 'party'] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={subjectMode === m}
                onClick={() => setSubjectMode(m)}
                className={cn(
                  'rounded-control border px-3 py-2 text-left text-sm transition-colors',
                  subjectMode === m
                    ? 'border-accent bg-accent-soft text-fg'
                    : 'border-border bg-surface text-muted hover:border-strong',
                )}
              >
                {t(`new.subjectMode.${m}`)}
              </button>
            ))}
          </div>
          <input type="hidden" name="subjectMode" value={subjectMode} />
          {subjectMode === 'product' ? <input type="hidden" name="subject" value="product" /> : null}
          {fe?.subject ? <p className="mt-2 text-label text-danger">{fe.subject}</p> : null}
          {subjectMode === 'trace_unit' ? (
            <div className="mt-3 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-caption text-muted">{t('new.unitsHint')}</p>
                <div className="flex gap-1">
                  {(['heat', 'coil', 'all'] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setUnitKind(k)}
                      className={cn(
                        'rounded-full px-2.5 py-0.5 text-label',
                        unitKind === k ? 'bg-accent-soft text-accent' : 'text-muted hover:bg-surface-2',
                      )}
                    >
                      {t(`new.unitKind.${k}`)}
                    </button>
                  ))}
                </div>
              </div>
              {visibleUnits.length === 0 ? (
                <p className="rounded-control border border-dashed border-border px-3 py-4 text-center text-caption text-subtle">
                  {t('new.noUnits')}
                </p>
              ) : (
                <div className="grid max-h-44 grid-cols-2 gap-1.5 overflow-y-auto rounded-control border border-border p-2 sm:grid-cols-3">
                  {visibleUnits.map((u) => (
                    <label
                      key={u.id}
                      className={cn(
                        'flex cursor-pointer items-center gap-2 rounded-[6px] px-2 py-1.5 text-sm',
                        units.includes(u.id) ? 'bg-accent-soft' : 'hover:bg-surface-2',
                      )}
                    >
                      <input
                        type="checkbox"
                        name="subject"
                        value={`trace_unit:${u.id}`}
                        checked={units.includes(u.id)}
                        onChange={() => setUnits(toggle(units, u.id))}
                        className="size-3.5 accent-accent"
                      />
                      <span className="truncate font-mono text-[12.5px] text-fg">{u.code}</span>
                    </label>
                  ))}
                </div>
              )}
              {units.length > 1 ? (
                <p className="text-label text-subtle">{t('new.bulkHint', { count: units.length })}</p>
              ) : null}
            </div>
          ) : null}
          {subjectMode === 'party' ? (
            <div className="mt-3">
              <Select
                aria-label={t('new.subjectMode.party')}
                name="subject"
                value={subjectParty ? `party:${subjectParty}` : ''}
                onChange={(e) => setSubjectParty(e.target.value.replace('party:', ''))}
              >
                <option value="">{t('fill.choose')}</option>
                {data.parties.map((p) => (
                  <option key={p.id} value={`party:${p.id}`}>
                    {L(p.name, p.nameZh)}
                  </option>
                ))}
              </Select>
              <p className="mt-1.5 text-label text-subtle">{t('new.partyHint')}</p>
            </div>
          ) : null}
        </Section>

        {/* 3 · attributes */}
        <Section
          n={3}
          title={t('new.attributes')}
          aside={
            <span className="text-label text-subtle tabular-nums">{t('new.selected', { count: attrs.length })}</span>
          }
        >
          {fe?.attributeKeys ? <p className="mb-2 text-label text-danger">{fe.attributeKeys}</p> : null}
          <div className="flex max-h-72 flex-col gap-4 overflow-y-auto rounded-control border border-border p-3">
            {grouped.map(([g, list]) => (
              <div key={g}>
                <div className="mb-1.5 flex items-center justify-between">
                  <p className="eyebrow">{locale === 'zh-CN' ? GROUP_LABELS[g].zh : GROUP_LABELS[g].en}</p>
                  <button
                    type="button"
                    className="text-label text-muted hover:text-accent"
                    onClick={() => {
                      const keys = list.map((a) => a.key)
                      const all = keys.every((k) => attrs.includes(k))
                      setAttrs(all ? attrs.filter((k) => !keys.includes(k)) : [...new Set([...attrs, ...keys])])
                    }}
                  >
                    {list.every((a) => attrs.includes(a.key)) ? t('new.none') : t('new.all')}
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                  {list.map((a) => (
                    <Checkbox
                      key={a.key}
                      id={`req-attr-${a.key}`}
                      name="attributeKeys"
                      value={a.key}
                      checked={attrs.includes(a.key)}
                      onChange={() => setAttrs(toggle(attrs, a.key))}
                      label={L(a.label, a.labelZh)}
                      description={a.unit ? a.unit : undefined}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Section>

        {/* 4 · assignee & due */}
        <Section n={4} title={t('new.who')}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_180px]">
            <Field label={t('cols.assignee')} htmlFor="req-assignee" required error={fe?.assignee}>
              <Select
                id="req-assignee"
                name="assignee"
                value={assignee}
                onChange={(e) => setAssignee(e.target.value)}
                required
              >
                <option value="" disabled>
                  {t('fill.choose')}
                </option>
                <optgroup label={t('ownerKind.internal')}>
                  {data.users.map((u) => (
                    <option key={u.id} value={`user:${u.id}`}>
                      {u.name}
                    </option>
                  ))}
                </optgroup>
                <optgroup label={t('new.externalParties')}>
                  {data.parties.map((p) => (
                    <option key={p.id} value={`party:${p.id}`}>
                      {L(p.name, p.nameZh)} · {t(`ownerKind.${p.ownerKind}`)}
                    </option>
                  ))}
                </optgroup>
              </Select>
            </Field>
            <Field label={t('fields.due')} htmlFor="req-due">
              <Input id="req-due" name="dueAt" type="date" className="tabular-nums" />
            </Field>
          </div>
        </Section>

        <FormMessage state={state.ok ? null : state} />
        <div className="flex justify-end gap-2 border-t border-border pt-4">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            {t('cancel')}
          </Button>
          <SubmitButton pendingLabel={t('new.sending')}>
            <Send aria-hidden />
            {subjectMode === 'trace_unit' && units.length > 1
              ? t('new.submitMany', { count: units.length })
              : t('new.submit')}
          </SubmitButton>
        </div>
      </form>
    </Sheet>
  )
}

function ownerValue(s: RequestStepOption | undefined): string {
  if (!s) return ''
  if (s.ownerType === 'party' && s.ownerPartyId) return `party:${s.ownerPartyId}`
  if (s.ownerType === 'user' && s.ownerUserId) return `user:${s.ownerUserId}`
  return ''
}

function Section({
  n,
  title,
  aside,
  children,
}: {
  n: number
  title: string
  aside?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <section>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-medium text-fg">
          <span className="grid size-5 place-items-center rounded-full bg-surface-2 text-label text-muted tabular-nums">
            {n}
          </span>
          {title}
        </h3>
        {aside}
      </div>
      {children}
    </section>
  )
}
