'use client'

import { useActionState, useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { FormMessage, SubmitButton } from '@/components/ui'
import { initialActionState, type ActionResult } from '@/lib/action'
import { grantRoleAction } from '../actions'
import { ExpiryField } from '../_components/expiry-field'
import { RoleScopeFields } from '../_components/role-scope-fields'
import type { Grantable, PickerOptions, PickerRole } from '../_components/types'

export function GrantForm({
  userId,
  roles,
  options,
  grantable,
  fixedPartyId,
  external,
}: {
  userId: string
  roles: PickerRole[]
  options: PickerOptions
  grantable: Grantable
  fixedPartyId: string | null
  /** external members default to a 90-day grant (least privilege) */
  external?: boolean
}) {
  const t = useTranslations('team')
  const [state, action] = useActionState<ActionResult, FormData>(grantRoleAction, initialActionState)
  const [round, setRound] = useState(0)

  useEffect(() => {
    if (state.ok && state.message) {
      toast.success(state.message)
      setRound((r) => r + 1)
    }
  }, [state])

  return (
    <form action={action} className="flex flex-col gap-5">
      <input type="hidden" name="userId" value={userId} />
      <RoleScopeFields
        key={round}
        idPrefix="grant"
        roles={roles}
        options={options}
        grantable={grantable}
        fixedPartyId={fixedPartyId}
      />
      <ExpiryField key={`expiry-${round}`} defaultPreset={external ? '90' : 'none'} label={t('grant.validUntil')} />
      <div className="flex flex-col gap-3 border-t border-border pt-4">
        {!state.ok && <FormMessage state={state} />}
        <div className="flex justify-end">
          <SubmitButton>{t('grant.submit')}</SubmitButton>
        </div>
      </div>
    </form>
  )
}
