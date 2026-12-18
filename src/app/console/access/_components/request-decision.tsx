'use client'

import { useActionState, useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { Check, Undo2, X } from 'lucide-react'
import { Button, Dialog, Field, FormMessage, SubmitButton, Textarea } from '@/components/ui'
import { initialActionState, type ActionResult } from '@/lib/action'
import { ExpiryField } from '@/app/console/team/_components/expiry-field'
import { cancelAccessRequestAction, decideAccessRequestAction } from '../actions'

/** Approve (with optional expiry) or reject (with a note) a pending access request. */
export function RequestDecision({
  requestId,
  summary,
  external,
}: {
  requestId: string
  summary: string
  external: boolean
}) {
  const t = useTranslations('access')
  const [mode, setMode] = useState<'approve' | 'reject' | null>(null)
  const [state, action] = useActionState<ActionResult, FormData>(decideAccessRequestAction, initialActionState)

  useEffect(() => {
    if (state.ok && state.message) {
      toast.success(state.message)
      setMode(null)
    }
  }, [state])

  return (
    <div className="flex items-center gap-1.5">
      <Button type="button" size="sm" variant="ghost" onClick={() => setMode('reject')}>
        <X aria-hidden />
        {t('requests.reject')}
      </Button>
      <Button type="button" size="sm" onClick={() => setMode('approve')}>
        <Check aria-hidden />
        {t('requests.approve')}
      </Button>
      <Dialog
        open={mode !== null}
        onOpenChange={(o) => !o && setMode(null)}
        title={mode === 'approve' ? t('requests.approveTitle') : t('requests.rejectTitle')}
        description={summary}
      >
        <form action={action} className="flex flex-col gap-5">
          <input type="hidden" name="requestId" value={requestId} />
          <input type="hidden" name="decision" value={mode ?? ''} />
          {mode === 'approve' && (
            <ExpiryField defaultPreset={external ? '90' : 'none'} hint={t('requests.expiryHint')} />
          )}
          <Field label={t('requests.note')} htmlFor={`note-${requestId}`} hint={t('requests.noteHint')}>
            <Textarea id={`note-${requestId}`} name="note" rows={2} maxLength={500} />
          </Field>
          {!state.ok && <FormMessage state={state} />}
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="ghost" onClick={() => setMode(null)}>
              {t('cancel')}
            </Button>
            <SubmitButton variant={mode === 'reject' ? 'danger' : 'primary'}>
              {mode === 'approve' ? t('requests.approveConfirm') : t('requests.rejectConfirm')}
            </SubmitButton>
          </div>
        </form>
      </Dialog>
    </div>
  )
}

/** The requester withdraws their own pending request. */
export function CancelRequestButton({ requestId }: { requestId: string }) {
  const t = useTranslations('access')
  const [state, action, pending] = useActionState<ActionResult, FormData>(cancelAccessRequestAction, initialActionState)
  useEffect(() => {
    if (state.ok && state.message) toast.success(state.message)
    if (!state.ok) toast.error(state.error)
  }, [state])
  return (
    <form action={action}>
      <input type="hidden" name="requestId" value={requestId} />
      <Button type="submit" size="sm" variant="ghost" loading={pending}>
        <Undo2 aria-hidden />
        {t('requests.withdraw')}
      </Button>
    </form>
  )
}
