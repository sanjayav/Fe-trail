'use client'

import { useActionState, useCallback, useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { KeyRound, ShieldQuestion } from 'lucide-react'
import { Button, Field, FormMessage, Sheet, SubmitButton, Textarea } from '@/components/ui'
import { initialActionState, type ActionResult } from '@/lib/action'
import type { RoleKey, ScopeType } from '@/server/db/schema'
import { RoleScopeFields } from '@/app/console/team/_components/role-scope-fields'
import type { PickerOptions, PickerRole } from '@/app/console/team/_components/types'
import { requestAccessAction } from '../actions'

const ALL = { all: true, keys: [] as string[] }

/**
 * "Request access" for internal members: pick a role + scope (or use a fixed one,
 * e.g. from the policy simulator) and give a reason. Approvers see it in
 * Access Studio → Requests.
 */
export function RequestAccessSheet({
  roles,
  options,
  fixed,
  variant = 'secondary',
  size = 'md',
  label,
}: {
  roles: PickerRole[]
  options: PickerOptions
  fixed?: { role: RoleKey; scopeType: ScopeType; scopeId: string | null; summary: string }
  variant?: 'primary' | 'secondary' | 'ghost'
  size?: 'sm' | 'md'
  label?: string
}) {
  const t = useTranslations('access')
  const [open, setOpen] = useState(false)
  const [round, setRound] = useState(0)
  const close = useCallback(() => {
    setOpen(false)
    setRound((r) => r + 1)
  }, [])

  return (
    <>
      <Button type="button" variant={variant} size={size} onClick={() => setOpen(true)}>
        <KeyRound aria-hidden />
        {label ?? t('requests.button')}
      </Button>
      <Sheet
        open={open}
        onOpenChange={(o) => {
          setOpen(o)
          if (!o) setRound((r) => r + 1)
        }}
        title={t('requests.sheetTitle')}
        description={t('requests.sheetDescription')}
      >
        <RequestForm key={round} roles={roles} options={options} fixed={fixed} onDone={close} />
      </Sheet>
    </>
  )
}

function RequestForm({
  roles,
  options,
  fixed,
  onDone,
}: {
  roles: PickerRole[]
  options: PickerOptions
  fixed?: { role: RoleKey; scopeType: ScopeType; scopeId: string | null; summary: string }
  onDone: () => void
}) {
  const t = useTranslations('access')
  const [state, action] = useActionState<ActionResult, FormData>(requestAccessAction, initialActionState)

  useEffect(() => {
    if (state.ok && state.message) {
      toast.success(state.message)
      onDone()
    }
  }, [state, onDone])

  const fe = state.ok ? undefined : state.fieldErrors
  return (
    <form action={action} className="flex flex-col gap-6">
      {fixed ? (
        <div className="flex items-start gap-3 rounded-card border border-border bg-surface-2 p-3">
          <ShieldQuestion className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden />
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="text-label text-muted">{t('requests.requesting')}</span>
            <span className="text-sm font-medium">{fixed.summary}</span>
          </div>
          <input type="hidden" name="role" value={fixed.role} />
          <input type="hidden" name="scopeType" value={fixed.scopeType} />
          <input type="hidden" name="scopeId" value={fixed.scopeId ?? ''} />
        </div>
      ) : (
        <RoleScopeFields
          idPrefix="request"
          roles={roles.filter((r) => r.side === 'producer')}
          options={options}
          grantable={ALL}
          fixedPartyId={null}
        />
      )}
      <Field
        label={t('requests.reason')}
        htmlFor="request-reason"
        required
        error={fe?.reason}
        hint={t('requests.reasonHint')}
      >
        <Textarea
          id="request-reason"
          name="reason"
          rows={3}
          maxLength={500}
          placeholder={t('requests.reasonPlaceholder')}
        />
      </Field>
      <div className="flex flex-col gap-3 border-t border-border pt-4">
        {!state.ok && <FormMessage state={state} />}
        <div className="flex justify-end">
          <SubmitButton>{t('requests.submit')}</SubmitButton>
        </div>
      </div>
    </form>
  )
}
