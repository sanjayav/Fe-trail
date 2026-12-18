'use client'

import { useActionState, useEffect, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { Paperclip, Send, ShieldCheck, Upload } from 'lucide-react'
import { Field, FormMessage, Input, Select, SubmitButton, Textarea } from '@/components/ui'
import { GROUP_LABELS, type AttrGroup, type AttributeDef } from '@/domain/datasets'
import { initialActionState, type ActionResult } from '@/lib/action'
import { cn } from '@/lib/cn'

export interface PrefillValue {
  raw: string | null
  fileName?: string | null
}

export interface TaskFillFormProps {
  taskId: string
  attributes: AttributeDef[]
  prefill: Record<string, PrefillValue>
  action: (prev: ActionResult, formData: FormData) => Promise<ActionResult>
  /** e.g. "Submitting as Jidong Pellet · supplier declaration" */
  submitAs?: string
}

export function TaskFillForm({ taskId, attributes, prefill, action, submitAs }: TaskFillFormProps) {
  const t = useTranslations('tasks')
  const locale = useLocale()
  const [state, formAction] = useActionState<ActionResult, FormData>(action, initialActionState)
  const fe = state.ok ? undefined : state.fieldErrors

  useEffect(() => {
    if (state.ok && state.message) toast.success(state.message)
    if (!state.ok) toast.error(state.error)
  }, [state])

  const groups = new Map<AttrGroup, AttributeDef[]>()
  for (const a of attributes) groups.set(a.group, [...(groups.get(a.group) ?? []), a])

  return (
    <form action={formAction} className="flex flex-col gap-6" encType="multipart/form-data">
      <input type="hidden" name="taskId" value={taskId} />
      {[...groups.entries()].map(([group, attrs]) => (
        <fieldset key={group} className="flex flex-col gap-4">
          <legend className="mb-3 eyebrow">
            {locale === 'zh-CN' ? GROUP_LABELS[group].zh : GROUP_LABELS[group].en}
          </legend>
          {attrs.map((a) => (
            <AttributeInput key={a.key} attr={a} prefill={prefill[a.key]} error={fe?.[a.key]} locale={locale} />
          ))}
        </fieldset>
      ))}
      <FormMessage state={state.ok ? null : state} />
      <div className="flex flex-col-reverse items-stretch gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-center gap-1.5 text-caption text-muted">
          <ShieldCheck className="size-3.5 shrink-0" aria-hidden />
          {submitAs ?? t('fill.hashNote')}
        </p>
        <SubmitButton pendingLabel={t('fill.submitting')}>
          <Send aria-hidden />
          {t('fill.submit')}
        </SubmitButton>
      </div>
    </form>
  )
}

function AttributeInput({
  attr,
  prefill,
  error,
  locale,
}: {
  attr: AttributeDef
  prefill: PrefillValue | undefined
  error: string | undefined
  locale: string
}) {
  const t = useTranslations('tasks')
  const [withEvidence, setWithEvidence] = useState(Boolean(attr.evidence))
  const id = `f-${attr.key.replace(/\./g, '-')}`
  const label = locale === 'zh-CN' ? attr.labelZh : attr.label
  const secondary = locale === 'zh-CN' ? attr.label : attr.labelZh
  const name = `val:${attr.key}`
  const raw = prefill?.raw ?? ''

  let control: React.ReactNode
  switch (attr.type) {
    case 'number':
    case 'percent':
      control = (
        <div className="relative">
          <Input
            id={id}
            name={name}
            type="number"
            inputMode="decimal"
            step="any"
            min={attr.type === 'percent' ? 0 : undefined}
            max={attr.type === 'percent' ? 100 : undefined}
            defaultValue={raw}
            aria-invalid={!!error}
            className={cn('tabular-nums', attr.unit ? 'pr-20' : '')}
          />
          {attr.unit ? (
            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-caption text-subtle">
              {attr.unit}
            </span>
          ) : null}
        </div>
      )
      break
    case 'enum':
      control = (
        <Select id={id} name={name} defaultValue={raw} aria-invalid={!!error}>
          <option value="">{t('fill.choose')}</option>
          {(attr.options ?? []).map((o) => (
            <option key={o.value} value={o.value}>
              {locale === 'zh-CN' ? o.labelZh : o.label}
            </option>
          ))}
        </Select>
      )
      break
    case 'date':
      control = (
        <Input id={id} name={name} type="date" defaultValue={raw} aria-invalid={!!error} className="tabular-nums" />
      )
      break
    case 'boolean':
      control = (
        <Select id={id} name={name} defaultValue={raw}>
          <option value="">{t('fill.choose')}</option>
          <option value="true">{t('fill.yes')}</option>
          <option value="false">{t('fill.no')}</option>
        </Select>
      )
      break
    case 'file':
      control = (
        <label
          htmlFor={id}
          className="flex cursor-pointer items-center gap-3 rounded-control border border-dashed border-strong bg-surface-2 px-3 py-3 text-sm text-muted transition-colors hover:border-accent hover:text-fg"
        >
          <Upload className="size-4 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1 truncate">
            {prefill?.fileName ? t('fill.replaceFile', { name: prefill.fileName }) : t('fill.chooseFile')}
          </span>
          <input
            id={id}
            name={name}
            type="file"
            className="sr-only"
            accept=".pdf,.png,.jpg,.jpeg,.xlsx,.csv,.xml,.json"
          />
        </label>
      )
      break
    default:
      control =
        attr.key.includes('origin') || attr.key.includes('soc') || attr.key.includes('end_of_life') ? (
          <Textarea id={id} name={name} rows={2} defaultValue={raw} aria-invalid={!!error} />
        ) : (
          <Input id={id} name={name} defaultValue={raw} aria-invalid={!!error} />
        )
  }

  return (
    <div className="rounded-card border border-border bg-surface p-4">
      <Field
        label={label}
        htmlFor={id}
        required={attr.necessity === 'mandatory'}
        error={error}
        hint={secondary}
        aside={<span className="font-mono text-[11px] text-subtle">{attr.key}</span>}
      >
        {control}
      </Field>
      {attr.type !== 'file' ? (
        withEvidence ? (
          <div className="mt-3 flex items-center gap-2">
            <Paperclip className="size-3.5 shrink-0 text-subtle" aria-hidden />
            <label htmlFor={`${id}-ev`} className="sr-only">
              {t('fill.evidence')}
            </label>
            <input
              id={`${id}-ev`}
              name={`ev:${attr.key}`}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.xlsx,.csv"
              className="block w-full text-caption text-muted file:mr-3 file:rounded-control file:border file:border-border file:bg-surface-2 file:px-2.5 file:py-1 file:text-caption file:text-fg hover:file:bg-sunken"
            />
            {attr.evidence ? (
              <span className="shrink-0 text-label text-subtle">{t('fill.evidenceExpected')}</span>
            ) : null}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setWithEvidence(true)}
            className="mt-2 inline-flex items-center gap-1.5 text-caption text-muted hover:text-accent"
          >
            <Paperclip className="size-3.5" aria-hidden />
            {t('fill.attachEvidence')}
          </button>
        )
      ) : null}
    </div>
  )
}
