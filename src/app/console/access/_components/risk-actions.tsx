'use client'

import { useActionState, useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { UserPlus, Wrench } from 'lucide-react'
import { Button, Dialog, Field, FormMessage, Select, SubmitButton } from '@/components/ui'
import { initialActionState, type ActionResult } from '@/lib/action'
import { grantRoleAction } from '@/app/console/team/actions'
import { ExpiryField } from '@/app/console/team/_components/expiry-field'
import { fixRiskAction } from '../actions'

/** One-click remediation for a risk signal, behind a short confirmation. */
export function RiskFixButton({
  signal,
  label,
  confirmTitle,
  confirmBody,
  disabled,
}: {
  signal: 'externalOrgWide' | 'externalNoExpiry' | 'dormantPublisher'
  label: string
  confirmTitle: string
  confirmBody: string
  disabled?: boolean
}) {
  const t = useTranslations('access')
  const [open, setOpen] = useState(false)
  const [state, action, pending] = useActionState<ActionResult, FormData>(fixRiskAction, initialActionState)

  useEffect(() => {
    if (state.ok && state.message) {
      toast.success(state.message)
      setOpen(false)
    }
    if (!state.ok) toast.error(state.error)
  }, [state])

  return (
    <>
      <Button type="button" size="sm" variant="secondary" disabled={disabled} onClick={() => setOpen(true)}>
        <Wrench aria-hidden />
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen} title={confirmTitle} description={confirmBody}>
        <form action={action} className="flex justify-end gap-2">
          <input type="hidden" name="signal" value={signal} />
          <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
            {t('cancel')}
          </Button>
          <Button type="submit" loading={pending}>
            {t('risks.confirm')}
          </Button>
        </form>
      </Dialog>
    </>
  )
}

/** "Add a backup publisher": grant Publisher (org-wide) to a colleague, optionally time-limited. */
export function BackupPublisherButton({
  candidates,
  disabled,
}: {
  candidates: { userId: string; name: string }[]
  disabled?: boolean
}) {
  const t = useTranslations('access')
  const [open, setOpen] = useState(false)
  const [round, setRound] = useState(0)
  const [state, action] = useActionState<ActionResult, FormData>(grantRoleAction, initialActionState)

  useEffect(() => {
    if (state.ok && state.message) {
      toast.success(state.message)
      setOpen(false)
      setRound((r) => r + 1)
    }
  }, [state])

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="secondary"
        disabled={disabled || candidates.length === 0}
        onClick={() => setOpen(true)}
      >
        <UserPlus aria-hidden />
        {t('risks.singlePublisher.fix')}
      </Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title={t('risks.singlePublisher.fixTitle')}
        description={t('risks.singlePublisher.fixBody')}
      >
        <form key={round} action={action} className="flex flex-col gap-5">
          <input type="hidden" name="role" value="publisher" />
          <input type="hidden" name="scopeType" value="org" />
          <Field label={t('risks.singlePublisher.member')} htmlFor="backup-publisher">
            <Select id="backup-publisher" name="userId" defaultValue={candidates[0]?.userId}>
              {candidates.map((c) => (
                <option key={c.userId} value={c.userId}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <ExpiryField defaultPreset="none" />
          {!state.ok && <FormMessage state={state} />}
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              {t('cancel')}
            </Button>
            <SubmitButton>{t('risks.singlePublisher.fixConfirm')}</SubmitButton>
          </div>
        </form>
      </Dialog>
    </>
  )
}
