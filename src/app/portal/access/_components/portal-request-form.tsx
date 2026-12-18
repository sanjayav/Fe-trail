'use client'

import { useActionState, useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { Check, Undo2 } from 'lucide-react'
import { Button, Field, FormMessage, SubmitButton, Textarea } from '@/components/ui'
import { cn } from '@/lib/cn'
import { initialActionState, type ActionResult } from '@/lib/action'
import type { RoleKey } from '@/server/db/schema'
import { cancelPortalAccessRequestAction, requestPortalAccessAction } from '../actions'

export interface PortalRoleOption {
  key: RoleKey
  label: string
  description: string
  held: boolean
  pending: boolean
}

/** Pick a role of your own side (always at your own company) and say why. */
export function PortalRequestForm({ roles, companyLabel }: { roles: PortalRoleOption[]; companyLabel: string }) {
  const t = useTranslations('access')
  const [state, action] = useActionState<ActionResult, FormData>(requestPortalAccessAction, initialActionState)
  const firstOpen = roles.find((r) => !r.held && !r.pending)
  const [role, setRole] = useState<RoleKey | null>(firstOpen?.key ?? null)
  const [round, setRound] = useState(0)

  useEffect(() => {
    if (state.ok && state.message) {
      toast.success(state.message)
      setRound((r) => r + 1)
    }
  }, [state])

  const fe = state.ok ? undefined : state.fieldErrors
  return (
    <form key={round} action={action} className="flex flex-col gap-5">
      <input type="hidden" name="role" value={role ?? ''} />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{t('portal.role')}</legend>
        <div className="flex flex-col gap-1.5" role="radiogroup">
          {roles.map((r) => {
            const disabled = r.held || r.pending
            const selected = role === r.key
            return (
              <label
                key={r.key}
                className={cn(
                  'flex cursor-pointer items-start gap-3 rounded-control border px-3 py-2.5 transition-colors',
                  selected ? 'border-accent bg-accent-soft' : 'border-border hover:bg-surface-2',
                  disabled && 'cursor-not-allowed opacity-60 hover:bg-transparent',
                )}
              >
                <input
                  type="radio"
                  name="portal-role"
                  className="sr-only"
                  checked={selected}
                  disabled={disabled}
                  onChange={() => setRole(r.key)}
                />
                <span
                  aria-hidden
                  className={cn(
                    'mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border',
                    selected ? 'border-accent bg-accent text-accent-fg' : 'border-strong',
                  )}
                >
                  {selected && <Check className="size-3" strokeWidth={3} />}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-center gap-2 text-sm font-medium">
                    {r.label}
                    {r.held && <span className="text-[11px] font-normal text-success">{t('portal.held')}</span>}
                    {r.pending && <span className="text-[11px] font-normal text-warning">{t('portal.pending')}</span>}
                  </span>
                  <span className="text-xs leading-relaxed text-muted">{r.description}</span>
                </span>
              </label>
            )
          })}
        </div>
        <p className="text-caption text-muted">{t('portal.scopeNote', { company: companyLabel })}</p>
      </fieldset>
      <Field
        label={t('requests.reason')}
        htmlFor="portal-reason"
        required
        error={fe?.reason}
        hint={t('requests.reasonHint')}
      >
        <Textarea
          id="portal-reason"
          name="reason"
          rows={3}
          maxLength={500}
          placeholder={t('requests.reasonPlaceholder')}
        />
      </Field>
      <div className="flex flex-col gap-3 border-t border-border pt-4">
        {!state.ok && <FormMessage state={state} />}
        <div className="flex justify-end">
          <SubmitButton disabled={!role}>{t('requests.submit')}</SubmitButton>
        </div>
      </div>
    </form>
  )
}

export function PortalCancelButton({ requestId }: { requestId: string }) {
  const t = useTranslations('access')
  const [state, action, pending] = useActionState<ActionResult, FormData>(
    cancelPortalAccessRequestAction,
    initialActionState,
  )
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
