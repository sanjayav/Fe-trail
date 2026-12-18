'use client'

import { useActionState, useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { CircleAlert, CircleCheck, Lock } from 'lucide-react'
import { Button, Field, FormMessage, Input, Textarea } from '@/components/ui'
import { isValidUscc } from '@/server/trust/uscc'
import { initialActionState, type ActionResult } from '@/lib/action'
import { saveCompanyAction } from '../actions'

export interface CompanyValues {
  name: string
  nameZh: string
  uscc: string
  contactName: string
  contactEmail: string
  address: string
  country: string
}

export function CompanyForm({ values, canEdit }: { values: CompanyValues; canEdit: boolean }) {
  const t = useTranslations('suppliers')
  const [state, action, pending] = useActionState<ActionResult, FormData>(saveCompanyAction, initialActionState)
  const [uscc, setUscc] = useState(values.uscc)

  useEffect(() => {
    if (state.ok && state.message) toast.success(state.message)
  }, [state])

  const isCn = values.country === 'CN'
  const n = uscc.trim().toUpperCase()
  const usccState = n === '' ? 'empty' : n.length < 18 ? 'partial' : isValidUscc(n) ? 'valid' : 'invalid'
  const fe = state.ok ? undefined : state.fieldErrors

  return (
    <form action={action} className="flex flex-col gap-5">
      {!canEdit ? (
        <p className="flex items-center gap-2 rounded-md border border-border bg-surface-2 px-3 py-2 text-sm text-muted">
          <Lock className="size-4 shrink-0" aria-hidden />
          {t('company.readOnly')}
        </p>
      ) : null}
      <fieldset disabled={!canEdit} className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2">
        <Field label={t('fields.name')} htmlFor="co-name" required error={fe?.name}>
          <Input id="co-name" name="name" defaultValue={values.name} required minLength={2} maxLength={160} />
        </Field>
        <Field label={t('fields.nameZh')} htmlFor="co-namezh" error={fe?.nameZh}>
          <Input id="co-namezh" name="nameZh" defaultValue={values.nameZh} maxLength={160} lang="zh-CN" />
        </Field>
        <div className="sm:col-span-2">
          <Field
            label={isCn ? t('fields.uscc') : t('fields.registration')}
            htmlFor="co-uscc"
            hint={isCn ? t('hints.uscc') : t('hints.registration')}
            error={fe?.uscc ?? (isCn && usccState === 'invalid' ? t('errors.uscc') : undefined)}
          >
            <div className="relative">
              <Input
                id="co-uscc"
                name="uscc"
                value={uscc}
                onChange={(e) => setUscc(e.target.value.toUpperCase())}
                maxLength={isCn ? 18 : 40}
                spellCheck={false}
                autoComplete="off"
                aria-invalid={isCn && usccState === 'invalid'}
                className="pr-9 font-mono tracking-wide"
              />
              {isCn && (usccState === 'valid' || usccState === 'invalid') ? (
                <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center" aria-hidden>
                  {usccState === 'valid' ? (
                    <CircleCheck className="size-4 text-success" />
                  ) : (
                    <CircleAlert className="size-4 text-danger" />
                  )}
                </span>
              ) : null}
            </div>
          </Field>
        </div>
        <Field label={t('fields.contactName')} htmlFor="co-cname" error={fe?.contactName}>
          <Input id="co-cname" name="contactName" defaultValue={values.contactName} maxLength={120} />
        </Field>
        <Field label={t('fields.contactEmail')} htmlFor="co-cemail" error={fe?.contactEmail}>
          <Input id="co-cemail" name="contactEmail" type="email" defaultValue={values.contactEmail} />
        </Field>
        <div className="sm:col-span-2">
          <Field label={t('fields.address')} htmlFor="co-address" hint={t('hints.address')} error={fe?.address}>
            <Textarea id="co-address" name="address" rows={2} defaultValue={values.address} maxLength={400} />
          </Field>
        </div>
      </fieldset>
      {!state.ok ? <FormMessage state={state} /> : null}
      {canEdit ? (
        <div className="flex justify-end">
          <Button type="submit" loading={pending}>
            {t('company.save')}
          </Button>
        </div>
      ) : null}
    </form>
  )
}
