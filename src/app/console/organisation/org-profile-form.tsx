'use client'

import { useActionState, useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { CircleCheck, CircleAlert, Lock } from 'lucide-react'
import { Field, FormMessage, Input, Select, SubmitButton, Textarea } from '@/components/ui'
import { initialActionState, type ActionResult } from '@/lib/action'
import { isValidUscc } from '@/server/trust/uscc'
import { saveOrgProfileAction } from './actions'

export interface OrgProfileFormProps {
  canManage: boolean
  countries: { code: string; label: string }[]
  values: {
    name: string
    nameZh: string
    uscc: string
    city: string
    address: string
    country: string
    eori: string
    website: string
  }
}

export function OrgProfileForm({ canManage, countries, values }: OrgProfileFormProps) {
  const t = useTranslations('org')
  const [state, action] = useActionState<ActionResult, FormData>(saveOrgProfileAction, initialActionState)
  const [uscc, setUscc] = useState(values.uscc)

  useEffect(() => {
    if (state.ok && state.message) toast.success(state.message)
  }, [state])

  const normalised = uscc.trim().toUpperCase()
  const usccState: 'empty' | 'partial' | 'valid' | 'invalid' =
    normalised === '' ? 'empty' : normalised.length < 18 ? 'partial' : isValidUscc(normalised) ? 'valid' : 'invalid'

  const fe = state.ok ? undefined : state.fieldErrors

  return (
    <form action={action} className="flex flex-col gap-6">
      {!canManage && (
        <p className="flex items-center gap-2 rounded-md border border-border bg-surface-2 px-3 py-2 text-sm text-muted">
          <Lock className="size-4 shrink-0" aria-hidden />
          {t('profile.readOnly')}
        </p>
      )}
      <fieldset disabled={!canManage} className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2">
        <Field label={t('fields.name')} htmlFor="org-name" required error={fe?.name}>
          <Input id="org-name" name="name" defaultValue={values.name} required minLength={2} maxLength={160} />
        </Field>
        <Field label={t('fields.nameZh')} htmlFor="org-name-zh" error={fe?.nameZh}>
          <Input id="org-name-zh" name="nameZh" defaultValue={values.nameZh} maxLength={160} lang="zh-CN" />
        </Field>

        <div className="sm:col-span-2">
          <Field
            label={t('fields.uscc')}
            htmlFor="org-uscc"
            hint={t('fields.usccHint')}
            error={fe?.uscc ?? (usccState === 'invalid' ? t('errors.field.uscc') : undefined)}
          >
            <div className="relative">
              <Input
                id="org-uscc"
                name="uscc"
                value={uscc}
                onChange={(e) => setUscc(e.target.value.toUpperCase())}
                maxLength={18}
                autoComplete="off"
                spellCheck={false}
                aria-invalid={usccState === 'invalid'}
                aria-describedby="org-uscc-status"
                className="pr-28 font-mono tracking-wide"
              />
              <span
                id="org-uscc-status"
                aria-live="polite"
                className="pointer-events-none absolute inset-y-0 right-3 flex items-center gap-1 text-xs"
              >
                {usccState === 'valid' && (
                  <span className="flex items-center gap-1 text-success">
                    <CircleCheck className="size-4" aria-hidden />
                    {t('fields.usccValid')}
                  </span>
                )}
                {usccState === 'invalid' && (
                  <span className="flex items-center gap-1 text-danger">
                    <CircleAlert className="size-4" aria-hidden />
                    {t('fields.usccInvalid')}
                  </span>
                )}
                {usccState === 'partial' && <span className="text-muted tabular-nums">{normalised.length}/18</span>}
              </span>
            </div>
          </Field>
        </div>

        <Field label={t('fields.country')} htmlFor="org-country" error={fe?.country}>
          <Select id="org-country" name="country" defaultValue={values.country}>
            {countries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('fields.city')} htmlFor="org-city" error={fe?.city}>
          <Input id="org-city" name="city" defaultValue={values.city} maxLength={80} />
        </Field>

        <div className="sm:col-span-2">
          <Field label={t('fields.address')} htmlFor="org-address" error={fe?.address}>
            <Textarea id="org-address" name="address" defaultValue={values.address} rows={2} maxLength={240} />
          </Field>
        </div>

        <Field label={t('fields.eori')} htmlFor="org-eori" hint={t('fields.eoriHint')} error={fe?.eori}>
          <Input
            id="org-eori"
            name="eori"
            defaultValue={values.eori}
            maxLength={17}
            autoComplete="off"
            spellCheck={false}
            className="font-mono"
          />
        </Field>
        <Field label={t('fields.website')} htmlFor="org-website" error={fe?.website}>
          <Input
            id="org-website"
            name="website"
            defaultValue={values.website}
            maxLength={200}
            inputMode="url"
            placeholder="https://"
          />
        </Field>
      </fieldset>

      <div className="flex items-center justify-between gap-4 border-t border-border pt-4">
        <div className="min-h-5 text-sm">{!state.ok && <FormMessage state={state} />}</div>
        {canManage && <SubmitButton disabled={usccState === 'invalid'}>{t('profile.save')}</SubmitButton>}
      </div>
    </form>
  )
}
