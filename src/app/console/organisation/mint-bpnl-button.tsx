'use client'

import { useActionState, useEffect } from 'react'
import { useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { FormMessage, SubmitButton } from '@/components/ui'
import { initialActionState, type ActionResult } from '@/lib/action'
import { mintBpnlAction } from './actions'

export function MintBpnlButton() {
  const t = useTranslations('org')
  const [state, action] = useActionState<ActionResult, FormData>(mintBpnlAction, initialActionState)

  useEffect(() => {
    if (state.ok && state.message) toast.success(state.message)
  }, [state])

  return (
    <form action={action} className="flex flex-col items-start gap-2">
      <SubmitButton size="sm">{t('bpn.mint')}</SubmitButton>
      {!state.ok && <FormMessage state={state} />}
    </form>
  )
}
