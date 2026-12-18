'use client'

import { useActionState, useEffect, useState, useTransition } from 'react'
import { useFormatter, useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { MailPlus, UserMinus, UserPlus, UserRoundCog } from 'lucide-react'
import { Avatar, Button, EmptyState, Field, FormMessage, Input, Mono, Select, Sheet } from '@/components/ui'
import { cn } from '@/lib/cn'
import { initialActionState, type ActionResult } from '@/lib/action'
import { assignAdminAction, inviteAdminAction, removeAdminAction } from '../actions'

interface Admin {
  assignmentId: string
  userId: string
  name: string
  email: string
  title: string | null
  createdAt: Date
}
interface Member {
  userId: string
  name: string
  email: string
}

const inviteInitial: ActionResult<{ url: string }> = { ok: true }

export function AdminsPanel({
  productId,
  admins,
  members,
  canManage,
}: {
  productId: string
  admins: Admin[]
  members: Member[]
  canManage: boolean
}) {
  const t = useTranslations('products')
  const format = useFormatter()
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<'existing' | 'invite'>(members.length ? 'existing' : 'invite')
  const [assignState, assign, assigning] = useActionState<ActionResult, FormData>(assignAdminAction, initialActionState)
  const [inviteState, invite, inviting] = useActionState(inviteAdminAction, inviteInitial)
  const [removing, startRemove] = useTransition()

  useEffect(() => {
    if (assignState.ok && assignState.message) {
      toast.success(assignState.message)
      setOpen(false)
    }
  }, [assignState])
  useEffect(() => {
    if (inviteState.ok && inviteState.message) toast.success(inviteState.message)
  }, [inviteState])

  const inviteUrl = inviteState.ok ? inviteState.data?.url : undefined
  const available = members.filter((m) => !admins.some((a) => a.userId === m.userId))

  function remove(a: Admin) {
    startRemove(async () => {
      const res = await removeAdminAction(productId, a.assignmentId)
      if (res.ok) toast.success(res.message ?? '')
      else toast.error(res.error)
    })
  }

  const addButton = canManage ? (
    <Button onClick={() => setOpen(true)}>
      <UserPlus className="size-4" aria-hidden />
      {t('admins.add')}
    </Button>
  ) : null

  return (
    <div className="flex flex-col gap-4">
      {admins.length === 0 ? (
        <EmptyState
          icon={UserRoundCog}
          title={t('admins.emptyTitle')}
          description={t('admins.emptyBody')}
          action={addButton}
        />
      ) : (
        <>
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-muted">{t('admins.intro')}</p>
            {addButton}
          </div>
          <ul className="divide-y divide-border rounded-[var(--radius-card)] border border-border bg-surface">
            {admins.map((a) => (
              <li key={a.assignmentId} className="flex items-center gap-3 px-4 py-3">
                <Avatar name={a.name} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-fg">{a.name}</p>
                  <p className="truncate text-xs text-muted">
                    {a.email}
                    {a.title ? ` · ${a.title}` : ''}
                  </p>
                </div>
                <span className="hidden text-xs text-subtle sm:block">
                  {t('admins.since', { date: format.dateTime(new Date(a.createdAt), { dateStyle: 'medium' }) })}
                </span>
                {canManage ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => remove(a)}
                    disabled={removing}
                    aria-label={t('admins.remove', { name: a.name })}
                  >
                    <UserMinus className="size-4" aria-hidden />
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      )}

      <Sheet open={open} onOpenChange={setOpen} title={t('admins.sheetTitle')} description={t('admins.sheetBody')}>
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
              {t(`admins.mode.${m}`)}
            </button>
          ))}
        </div>

        {mode === 'existing' ? (
          available.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted">
              {t('admins.noMembers')}
            </p>
          ) : (
            <form action={assign} className="flex flex-col gap-4">
              <input type="hidden" name="productId" value={productId} />
              <Field label={t('admins.member')} htmlFor="pa-user" required>
                <Select id="pa-user" name="userId" required defaultValue="">
                  <option value="" disabled>
                    {t('admins.pickMember')}
                  </option>
                  {available.map((m) => (
                    <option key={m.userId} value={m.userId}>
                      {m.name} · {m.email}
                    </option>
                  ))}
                </Select>
              </Field>
              {!assignState.ok && <FormMessage state={assignState} />}
              <Button type="submit" loading={assigning} className="self-start">
                {t('admins.assign')}
              </Button>
            </form>
          )
        ) : (
          <form action={invite} className="flex flex-col gap-4">
            <input type="hidden" name="productId" value={productId} />
            <Field
              label={t('admins.inviteName')}
              htmlFor="pa-name"
              required
              error={inviteState.ok ? undefined : inviteState.fieldErrors?.name}
            >
              <Input id="pa-name" name="name" required maxLength={120} autoComplete="off" />
            </Field>
            <Field
              label={t('admins.inviteEmail')}
              htmlFor="pa-email"
              required
              error={inviteState.ok ? undefined : inviteState.fieldErrors?.email}
            >
              <Input id="pa-email" name="email" type="email" required autoComplete="off" />
            </Field>
            {!inviteState.ok && <FormMessage state={inviteState} />}
            <Button type="submit" loading={inviting} className="self-start">
              <MailPlus className="size-4" aria-hidden />
              {t('admins.sendInvite')}
            </Button>
            {inviteUrl ? (
              <div className="flex flex-col gap-1.5 rounded-lg border border-success/25 bg-success-soft p-3">
                <p className="text-xs font-medium text-success">{t('admins.inviteLink')}</p>
                <Mono copy className="text-xs">
                  {inviteUrl}
                </Mono>
              </div>
            ) : null}
          </form>
        )}
      </Sheet>
    </div>
  )
}
