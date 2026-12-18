'use client'

import { useActionState, useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { CalendarPlus } from 'lucide-react'
import { Button, Dialog, FormMessage, SubmitButton } from '@/components/ui'
import { initialActionState, type ActionResult } from '@/lib/action'
import { extendGrantAction } from '../actions'
import { ExpiryField } from './expiry-field'

/** "Extend" on an expired or expiring grant: pick a new expiry (presets) and save. */
export function ExtendGrantButton({
  assignmentId,
  summary,
  allowed = true,
  variant = 'secondary',
}: {
  assignmentId: string
  summary: string
  allowed?: boolean
  variant?: 'secondary' | 'ghost'
}) {
  const t = useTranslations('team')
  const [open, setOpen] = useState(false)
  const [state, action] = useActionState<ActionResult, FormData>(extendGrantAction, initialActionState)

  useEffect(() => {
    if (state.ok && state.message) {
      toast.success(state.message)
      setOpen(false)
    }
  }, [state])

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant={variant}
        disabled={!allowed}
        title={allowed ? undefined : t('delegation.revokeDisabled')}
        onClick={() => setOpen(true)}
      >
        <CalendarPlus aria-hidden />
        {t('grant.extend')}
      </Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title={t('grant.extendTitle')}
        description={t('grant.extendDescription', { summary })}
      >
        <form action={action} className="flex flex-col gap-5">
          <input type="hidden" name="assignmentId" value={assignmentId} />
          <ExpiryField defaultPreset="30" />
          {!state.ok && <FormMessage state={state} />}
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              {t('cancel')}
            </Button>
            <SubmitButton>{t('grant.extendConfirm')}</SubmitButton>
          </div>
        </form>
      </Dialog>
    </>
  )
}
