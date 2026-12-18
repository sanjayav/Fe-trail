'use client'

import { useActionState, useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { MailPlus, UserPlus } from 'lucide-react'
import { Button, Field, FormMessage, Input, Mono, Select, Sheet } from '@/components/ui'
import type { ActionResult } from '@/lib/action'
import { inviteColleagueAction } from '../actions'

const initial: ActionResult<{ url: string }> = { ok: true }

export function InviteColleague() {
  const t = useTranslations('suppliers')
  const [open, setOpen] = useState(false)
  const [round, setRound] = useState(0)
  const [doneRound, setDoneRound] = useState(-1)
  const [state, action, pending] = useActionState(inviteColleagueAction, initial)

  useEffect(() => {
    if (state.ok && state.data?.url) {
      toast.success(state.message ?? '')
      setDoneRound(round)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state])

  const url = doneRound === round && state.ok ? state.data?.url : undefined
  const err = (k: string) => (state.ok ? undefined : state.fieldErrors?.[k])

  return (
    <>
      <Button
        onClick={() => {
          setRound((r) => r + 1)
          setOpen(true)
        }}
      >
        <UserPlus className="size-4" aria-hidden />
        {t('team.invite')}
      </Button>
      <Sheet
        open={open}
        onOpenChange={setOpen}
        title={t('team.inviteTitle')}
        description={t('team.inviteBody')}
        footer={
          <div className="flex w-full justify-end gap-2">
            <Button variant="ghost" type="button" onClick={() => setOpen(false)}>
              {url ? t('actions.done') : t('actions.cancel')}
            </Button>
            {!url ? (
              <Button type="submit" form="invite-colleague" loading={pending}>
                <MailPlus className="size-4" aria-hidden />
                {t('team.send')}
              </Button>
            ) : null}
          </div>
        }
      >
        {url ? (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-fg">{state.ok ? state.message : null}</p>
            <div className="rounded-lg border border-success/25 bg-success-soft p-3">
              <p className="mb-1 text-xs font-medium text-success">{t('onboard.inviteLink')}</p>
              <Mono copy className="text-xs">
                {url}
              </Mono>
            </div>
            <p className="text-xs text-subtle">{t('onboard.linkExpiry')}</p>
          </div>
        ) : (
          <form key={round} id="invite-colleague" action={action} className="flex flex-col gap-4">
            <Field label={t('team.name')} htmlFor="ic-name" required error={err('name')}>
              <Input id="ic-name" name="name" required maxLength={120} autoComplete="off" />
            </Field>
            <Field label={t('team.email')} htmlFor="ic-email" required error={err('email')}>
              <Input id="ic-email" name="email" type="email" required autoComplete="off" />
            </Field>
            <Field label={t('team.role')} htmlFor="ic-role" hint={t('team.roleHint')}>
              <Select id="ic-role" name="role" defaultValue="supplier_contributor">
                <option value="supplier_contributor">{t('team.roles.supplier_contributor')}</option>
                <option value="supplier_admin">{t('team.roles.supplier_admin')}</option>
              </Select>
            </Field>
            {!state.ok ? <FormMessage state={state} /> : null}
          </form>
        )}
      </Sheet>
    </>
  )
}
