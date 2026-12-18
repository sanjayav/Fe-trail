'use client'

import { useActionState, useEffect, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { Forward, Network } from 'lucide-react'
import { Button, Field, FormMessage, Input, Select, Sheet, SubmitButton } from '@/components/ui'
import { initialActionState, type ActionResult } from '@/lib/action'
import type { OwnerKind } from './flow-ui'

export interface DelegateOptions {
  users: { id: string; name: string; email: string }[]
  parties: { id: string; name: string; nameZh: string | null; ownerKind: OwnerKind; tier: number }[]
}

export function DelegateButton({
  taskId,
  options,
  action,
  variant = 'secondary',
}: {
  taskId: string
  options: DelegateOptions
  action: (prev: ActionResult, formData: FormData) => Promise<ActionResult>
  variant?: 'primary' | 'secondary'
}) {
  const t = useTranslations('tasks')
  const locale = useLocale()
  const [open, setOpen] = useState(false)
  const [state, formAction] = useActionState<ActionResult, FormData>(action, initialActionState)
  const fe = state.ok ? undefined : state.fieldErrors

  useEffect(() => {
    if (state.ok && state.message) {
      toast.success(state.message)
      setOpen(false)
    }
  }, [state])

  const none = options.users.length === 0 && options.parties.length === 0

  return (
    <>
      <Button variant={variant} onClick={() => setOpen(true)}>
        <Forward aria-hidden />
        {t('delegate.button')}
      </Button>
      <Sheet open={open} onOpenChange={setOpen} title={t('delegate.title')} description={t('delegate.description')}>
        {none ? (
          <div className="flex flex-col items-center gap-3 rounded-card border border-dashed border-border px-6 py-10 text-center">
            <Network className="size-6 text-subtle" aria-hidden />
            <p className="text-sm text-muted">{t('delegate.none')}</p>
          </div>
        ) : (
          <form action={formAction} className="flex flex-col gap-5">
            <input type="hidden" name="taskId" value={taskId} />
            <Field label={t('delegate.to')} htmlFor="delegate-assignee" required error={fe?.assignee}>
              <Select id="delegate-assignee" name="assignee" defaultValue="" required>
                <option value="" disabled>
                  {t('fill.choose')}
                </option>
                {options.parties.length ? (
                  <optgroup label={t('delegate.parties')}>
                    {options.parties.map((p) => (
                      <option key={p.id} value={`party:${p.id}`}>
                        {(locale === 'zh-CN' && p.nameZh ? p.nameZh : p.name) + ` · ${t(`ownerKind.${p.ownerKind}`)}`}
                      </option>
                    ))}
                  </optgroup>
                ) : null}
                {options.users.length ? (
                  <optgroup label={t('delegate.colleagues')}>
                    {options.users.map((u) => (
                      <option key={u.id} value={`user:${u.id}`}>
                        {u.name} · {u.email}
                      </option>
                    ))}
                  </optgroup>
                ) : null}
              </Select>
            </Field>
            <Field label={t('fields.due')} htmlFor="delegate-due" hint={t('delegate.dueHint')}>
              <Input id="delegate-due" name="dueAt" type="date" className="tabular-nums" />
            </Field>
            <FormMessage state={state.ok ? null : state} />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                {t('cancel')}
              </Button>
              <SubmitButton pendingLabel={t('delegate.sending')}>
                <Forward aria-hidden />
                {t('delegate.submit')}
              </SubmitButton>
            </div>
          </form>
        )}
      </Sheet>
    </>
  )
}
