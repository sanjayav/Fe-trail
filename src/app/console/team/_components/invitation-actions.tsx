'use client'

import { useActionState, useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { Link2, X } from 'lucide-react'
import { Button, Dialog } from '@/components/ui'
import { initialActionState, type ActionResult } from '@/lib/action'
import { reissueInvitationAction, revokeInvitationAction } from '../actions'
import { CopyBox } from './copy-box'

const initialReissue: ActionResult<{ url: string }> = { ok: true }

export function InvitationActions({ invitationId, email }: { invitationId: string; email: string }) {
  const t = useTranslations('team')
  const [reissue, reissueAction, reissuing] = useActionState(reissueInvitationAction, initialReissue)
  const [revoke, revokeAction, revoking] = useActionState<ActionResult, FormData>(
    revokeInvitationAction,
    initialActionState,
  )
  const [linkOpen, setLinkOpen] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)

  useEffect(() => {
    if (reissue.ok && reissue.data?.url) setLinkOpen(true)
    if (!reissue.ok) toast.error(reissue.error)
  }, [reissue])
  useEffect(() => {
    if (revoke.ok && revoke.message) toast.success(revoke.message)
    if (!revoke.ok) toast.error(revoke.error)
  }, [revoke])

  return (
    <div className="flex items-center justify-end gap-1">
      <form action={reissueAction}>
        <input type="hidden" name="invitationId" value={invitationId} />
        <Button type="submit" variant="ghost" size="sm" loading={reissuing} title={t('pending.copyLinkHint')}>
          <Link2 className="size-4" aria-hidden />
          {t('pending.copyLink')}
        </Button>
      </form>
      <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmOpen(true)}>
        <X className="size-4" aria-hidden />
        {t('pending.revoke')}
      </Button>

      <Dialog
        open={linkOpen}
        onOpenChange={setLinkOpen}
        title={t('pending.newLinkTitle')}
        description={t('pending.newLinkDescription', { email })}
      >
        {reissue.ok && reissue.data?.url ? <CopyBox url={reissue.data.url} /> : null}
      </Dialog>

      <Dialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={t('pending.revokeTitle')}
        description={t('pending.revokeDescription', { email })}
      >
        <form
          action={(fd) => {
            revokeAction(fd)
            setConfirmOpen(false)
          }}
          className="flex justify-end gap-2"
        >
          <input type="hidden" name="invitationId" value={invitationId} />
          <Button type="button" variant="ghost" onClick={() => setConfirmOpen(false)}>
            {t('cancel')}
          </Button>
          <Button type="submit" variant="danger" loading={revoking}>
            {t('pending.revokeConfirm')}
          </Button>
        </form>
      </Dialog>
    </div>
  )
}
