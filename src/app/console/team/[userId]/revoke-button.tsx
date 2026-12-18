'use client'

import { useActionState, useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { Trash2 } from 'lucide-react'
import { Button, Dialog } from '@/components/ui'
import { initialActionState, type ActionResult } from '@/lib/action'
import { revokeRoleAction } from '../actions'

export function RevokeButton({
  assignmentId,
  summary,
  allowed,
}: {
  assignmentId: string
  summary: string
  allowed: boolean
}) {
  const t = useTranslations('team')
  const [open, setOpen] = useState(false)
  const [state, action, pending] = useActionState<ActionResult, FormData>(revokeRoleAction, initialActionState)

  useEffect(() => {
    if (state.ok && state.message) toast.success(state.message)
    if (!state.ok) toast.error(state.error)
  }, [state])

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={!allowed}
        title={allowed ? undefined : t('delegation.revokeDisabled')}
        onClick={() => setOpen(true)}
      >
        <Trash2 className="size-4" aria-hidden />
        {t('grant.revoke')}
      </Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title={t('grant.revokeTitle')}
        description={t('grant.revokeDescription', { summary })}
      >
        <form
          action={(fd) => {
            action(fd)
            setOpen(false)
          }}
          className="flex justify-end gap-2"
        >
          <input type="hidden" name="assignmentId" value={assignmentId} />
          <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
            {t('cancel')}
          </Button>
          <Button type="submit" variant="danger" loading={pending}>
            {t('grant.revokeConfirm')}
          </Button>
        </form>
      </Dialog>
    </>
  )
}
