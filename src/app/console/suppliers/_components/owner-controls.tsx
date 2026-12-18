'use client'

import { useActionState, useEffect, useState, useTransition } from 'react'
import { useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { CheckCircle2, PauseCircle, PlayCircle, UserRoundPlus } from 'lucide-react'
import { Avatar, Button, Dialog, Field, FormMessage, Select } from '@/components/ui'
import { initialActionState, type ActionResult } from '@/lib/action'
import { reassignOwnerAction, setSupplierStatusAction } from '../actions'
import type { OwnerOption } from './onboard-sheet'

export function OwnerCell({
  partyId,
  partyLabel,
  owner,
  owners,
  canDelegate,
  compact = false,
}: {
  partyId: string
  partyLabel: string
  owner: { userId: string; name: string } | null
  owners: OwnerOption[]
  canDelegate: boolean
  compact?: boolean
}) {
  const t = useTranslations('suppliers')
  const [open, setOpen] = useState(false)
  const [state, action, pending] = useActionState<ActionResult, FormData>(reassignOwnerAction, initialActionState)

  useEffect(() => {
    if (state.ok && state.message) {
      toast.success(state.message)
      setOpen(false)
    }
  }, [state])

  const face = owner ? (
    <span className="inline-flex min-w-0 items-center gap-2">
      <Avatar name={owner.name} size="sm" />
      {!compact ? <span className="truncate text-sm text-fg">{owner.name}</span> : null}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 text-xs text-warning">
      <UserRoundPlus className="size-3.5" aria-hidden />
      {t('owner.none')}
    </span>
  )

  if (!canDelegate) return face

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="-mx-1.5 -my-1 rounded-md px-1.5 py-1 text-left transition-colors hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:outline-none"
        title={t('owner.reassign')}
        aria-label={t('owner.reassignFor', { name: partyLabel })}
      >
        {face}
      </button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        size="sm"
        title={t('owner.reassign')}
        description={t('owner.reassignBody', { name: partyLabel })}
        footer={
          <div className="flex w-full justify-end gap-2">
            <Button variant="ghost" type="button" onClick={() => setOpen(false)}>
              {t('actions.cancel')}
            </Button>
            <Button type="submit" form={`owner-${partyId}`} loading={pending}>
              {t('owner.save')}
            </Button>
          </div>
        }
      >
        <form id={`owner-${partyId}`} action={action} className="flex flex-col gap-4">
          <input type="hidden" name="partyId" value={partyId} />
          <Field label={t('fields.owner')} htmlFor={`owner-${partyId}-sel`}>
            <Select id={`owner-${partyId}-sel`} name="userId" defaultValue={owner?.userId ?? ''}>
              <option value="">{t('owner.unassigned')}</option>
              {owners.map((o) => (
                <option key={o.userId} value={o.userId}>
                  {o.name}
                  {o.hint ? ` · ${o.hint}` : ''}
                </option>
              ))}
            </Select>
          </Field>
          {!state.ok && <FormMessage state={state} />}
        </form>
      </Dialog>
    </>
  )
}

export function StatusControls({ partyId, status }: { partyId: string; status: string }) {
  const t = useTranslations('suppliers')
  const [pending, start] = useTransition()
  const run = (next: string) =>
    start(async () => {
      const res = await setSupplierStatusAction(partyId, next)
      if (res.ok) toast.success(res.message ?? '')
      else toast.error(res.error)
    })
  return (
    <div className="flex flex-wrap gap-2">
      {status !== 'active' && status !== 'suspended' ? (
        <Button size="sm" variant="secondary" loading={pending} onClick={() => run('active')}>
          <CheckCircle2 className="size-4" aria-hidden />
          {t('status.activate')}
        </Button>
      ) : null}
      {status === 'active' ? (
        <Button size="sm" variant="ghost" loading={pending} onClick={() => run('suspended')}>
          <PauseCircle className="size-4" aria-hidden />
          {t('status.suspend')}
        </Button>
      ) : null}
      {status === 'suspended' ? (
        <Button size="sm" variant="secondary" loading={pending} onClick={() => run('active')}>
          <PlayCircle className="size-4" aria-hidden />
          {t('status.reactivate')}
        </Button>
      ) : null}
    </div>
  )
}
