'use client'

import { useActionState, useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { Check, X } from 'lucide-react'
import { Button, Field, FormMessage, SubmitButton, Textarea } from '@/components/ui'
import { initialActionState, type ActionResult } from '@/lib/action'

/** Accept / reject a submitted task (with a note on reject). */
export function ReviewPanel({
  taskId,
  action,
}: {
  taskId: string
  action: (prev: ActionResult, formData: FormData) => Promise<ActionResult>
}) {
  const t = useTranslations('tasks')
  const [mode, setMode] = useState<'idle' | 'reject'>('idle')
  const [state, formAction] = useActionState<ActionResult, FormData>(action, initialActionState)
  const fe = state.ok ? undefined : state.fieldErrors

  useEffect(() => {
    if (state.ok && state.message) toast.success(state.message)
  }, [state])

  return (
    <div className="flex flex-col gap-4">
      {mode === 'reject' ? (
        <form action={formAction} className="flex flex-col gap-3">
          <input type="hidden" name="taskId" value={taskId} />
          <input type="hidden" name="decision" value="reject" />
          <Field label={t('review.note')} htmlFor="review-note" required error={fe?.note} hint={t('review.noteHint')}>
            <Textarea id="review-note" name="note" rows={3} required autoFocus />
          </Field>
          <FormMessage state={state.ok ? null : state} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setMode('idle')}>
              {t('cancel')}
            </Button>
            <SubmitButton variant="danger" pendingLabel={t('review.rejecting')}>
              <X aria-hidden />
              {t('review.confirmReject')}
            </SubmitButton>
          </div>
        </form>
      ) : (
        <form action={formAction} className="flex flex-col gap-3">
          <input type="hidden" name="taskId" value={taskId} />
          <input type="hidden" name="decision" value="accept" />
          <input type="hidden" name="note" value="" />
          <FormMessage state={state.ok ? null : state} />
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="danger" onClick={() => setMode('reject')}>
              <X aria-hidden />
              {t('review.reject')}
            </Button>
            <SubmitButton pendingLabel={t('review.accepting')}>
              <Check aria-hidden />
              {t('review.accept')}
            </SubmitButton>
          </div>
        </form>
      )}
    </div>
  )
}
