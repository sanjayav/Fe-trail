'use client'

import { useActionState, useEffect, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { MailPlus, UserCheck, UserPlus } from 'lucide-react'
import { Button, Field, FormMessage, Input, Mono, Select, Sheet } from '@/components/ui'
import { pick } from '@/lib/i18n-text'
import { cn } from '@/lib/cn'
import type { ActionResult } from '@/lib/action'
import { delegateStewardAction } from '../actions'
import type { Option } from './sheets'

export interface DelegateMember {
  userId: string
  name: string
  email: string
  kind: string
  partyName: string | null
  partyNameZh: string | null
}

const initial: ActionResult<{ url?: string }> = { ok: true }

export function DelegateSheet({
  area,
  areaLabel,
  members,
  parties,
  excludeUserIds,
}: {
  area: string
  areaLabel: string
  members: DelegateMember[]
  parties: Option[]
  excludeUserIds: string[]
}) {
  const t = useTranslations('masterdata')
  const locale = useLocale()
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<'existing' | 'invite'>('existing')
  const [state, action, pending] = useActionState(delegateStewardAction, initial)

  useEffect(() => {
    if (state.ok && state.message) {
      toast.success(state.message)
      if (!state.data?.url) setOpen(false)
    }
  }, [state])

  const available = members.filter((m) => !excludeUserIds.includes(m.userId))
  const internal = available.filter((m) => m.kind === 'internal')
  const external = available.filter((m) => m.kind !== 'internal')
  const url = state.ok ? state.data?.url : undefined
  const err = (k: string) => (state.ok ? undefined : state.fieldErrors?.[k])
  const formId = `delegate-${area}`

  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        <UserPlus className="size-3.5" aria-hidden />
        {t('stewards.delegate')}
      </Button>
      <Sheet
        open={open}
        onOpenChange={setOpen}
        title={t('stewards.sheetTitle', { area: areaLabel })}
        description={t('stewards.sheetBody')}
        footer={
          <div className="flex w-full justify-end gap-2">
            <Button variant="ghost" type="button" onClick={() => setOpen(false)}>
              {url ? t('actions.done') : t('actions.cancel')}
            </Button>
            {!url ? (
              <Button type="submit" form={formId} loading={pending}>
                {mode === 'existing' ? (
                  <>
                    <UserCheck className="size-4" aria-hidden />
                    {t('stewards.assign')}
                  </>
                ) : (
                  <>
                    <MailPlus className="size-4" aria-hidden />
                    {t('stewards.sendInvite')}
                  </>
                )}
              </Button>
            ) : null}
          </div>
        }
      >
        <div className="mb-5 inline-flex rounded-md border border-border bg-surface-2 p-0.5 text-sm">
          {(['existing', 'invite'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              aria-pressed={mode === m}
              className={cn(
                'rounded-[6px] px-3 py-1 transition-colors',
                mode === m ? 'bg-surface text-fg shadow-xs' : 'text-muted hover:text-fg',
              )}
            >
              {t(`stewards.mode.${m}`)}
            </button>
          ))}
        </div>

        <form id={formId} action={action} className="flex flex-col gap-4">
          <input type="hidden" name="area" value={area} />
          <input type="hidden" name="mode" value={mode} />
          {mode === 'existing' ? (
            <Field
              label={t('stewards.person')}
              htmlFor={`${formId}-user`}
              required
              hint={t('stewards.personHint')}
              error={err('userId')}
            >
              <Select id={`${formId}-user`} name="userId" required defaultValue="">
                <option value="" disabled>
                  {t('stewards.pickPerson')}
                </option>
                {internal.length > 0 && (
                  <optgroup label={t('stewards.internal')}>
                    {internal.map((m) => (
                      <option key={m.userId} value={m.userId}>
                        {m.name} · {m.email}
                      </option>
                    ))}
                  </optgroup>
                )}
                {external.length > 0 && (
                  <optgroup label={t('stewards.external')}>
                    {external.map((m) => (
                      <option key={m.userId} value={m.userId}>
                        {m.name} · {m.partyName ? pick(locale, m.partyName, m.partyNameZh) : m.email}
                      </option>
                    ))}
                  </optgroup>
                )}
              </Select>
            </Field>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label={t('stewards.name')} htmlFor={`${formId}-name`} required error={err('name')}>
                  <Input id={`${formId}-name`} name="name" required maxLength={120} autoComplete="off" />
                </Field>
                <Field label={t('stewards.email')} htmlFor={`${formId}-email`} required error={err('email')}>
                  <Input id={`${formId}-email`} name="email" type="email" required autoComplete="off" />
                </Field>
              </div>
              <Field label={t('stewards.company')} htmlFor={`${formId}-party`} hint={t('stewards.companyHint')}>
                <Select id={`${formId}-party`} name="partyId" defaultValue="">
                  <option value="">{t('stewards.ourOrg')}</option>
                  {parties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {pick(locale, p.name, p.nameZh)}
                    </option>
                  ))}
                </Select>
              </Field>
            </>
          )}
          {!state.ok && <FormMessage state={state} />}
          {url ? (
            <div className="flex flex-col gap-1.5 rounded-lg border border-success/25 bg-success-soft p-3">
              <p className="text-xs font-medium text-success">{t('stewards.inviteLink')}</p>
              <Mono copy className="text-xs">
                {url}
              </Mono>
            </div>
          ) : null}
        </form>
      </Sheet>
    </>
  )
}
