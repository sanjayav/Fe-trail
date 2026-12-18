'use client'

import { useActionState, useState } from 'react'
import { useTranslations } from 'next-intl'
import { ClipboardCheck } from 'lucide-react'
import { Button, Dialog, Field, FormMessage, Input, SubmitButton } from '@/components/ui'
import { initialActionState, type ActionResult } from '@/lib/action'
import { ExpiryField } from '@/app/console/team/_components/expiry-field'
import { startAccessReviewAction } from '../actions'

/** Starts a recertification campaign — snapshots every grant in force as a review item. */
export function StartReviewButton({
  defaultName,
  grants,
  disabled,
}: {
  defaultName: string
  grants: number
  disabled?: boolean
}) {
  const t = useTranslations('access.reviews')
  const tt = useTranslations('team')
  const [open, setOpen] = useState(false)
  const [state, action] = useActionState<ActionResult, FormData>(startAccessReviewAction, initialActionState)
  const fe = state.ok ? undefined : state.fieldErrors

  return (
    <>
      <Button type="button" onClick={() => setOpen(true)} disabled={disabled}>
        <ClipboardCheck aria-hidden />
        {t('start')}
      </Button>
      <Dialog open={open} onOpenChange={setOpen} title={t('startTitle')} description={t('startBody', { n: grants })}>
        <form action={action} className="flex flex-col gap-5">
          <Field label={t('name')} htmlFor="review-name" required error={fe?.name}>
            <Input id="review-name" name="name" defaultValue={defaultName} maxLength={120} required />
          </Field>
          <ExpiryField
            name="dueAt"
            defaultPreset="30"
            label={t('dueLabel')}
            hint={t('noDueHint')}
            noneLabel={t('noDue')}
            endsLabel={(date) => t('dueOn', { date })}
          />
          {!state.ok && <FormMessage state={state} />}
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              {tt('cancel')}
            </Button>
            <SubmitButton>{t('startConfirm')}</SubmitButton>
          </div>
        </form>
      </Dialog>
    </>
  )
}
