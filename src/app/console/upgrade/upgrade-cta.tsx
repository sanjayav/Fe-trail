'use client'

import { useActionState } from 'react'
import { useTranslations } from 'next-intl'
import { ArrowRight, CheckCircle2 } from 'lucide-react'
import { Field, FormMessage, SubmitButton, Textarea } from '@/components/ui'
import { initialActionState } from '@/lib/action'
import { requestFullPlatformAction } from './actions'

export function UpgradeCta({ name, email, company }: { name: string; email: string; company: string }) {
  const t = useTranslations('trial.upgrade.cta')
  const [state, formAction] = useActionState(requestFullPlatformAction, initialActionState)

  if (state.ok && state.message) {
    return (
      <div role="status" aria-live="polite" className="flex flex-col items-start gap-3">
        <span className="grid size-10 place-items-center rounded-full border border-success/25 bg-success-soft text-success">
          <CheckCircle2 className="size-5" aria-hidden />
        </span>
        <p className="text-fg">{state.message}</p>
      </div>
    )
  }

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <p className="text-caption text-pretty text-muted">{t('body', { name, email, company })}</p>
      <Field label={t('message')} htmlFor="upgrade-message">
        <Textarea id="upgrade-message" name="message" rows={3} maxLength={2000} placeholder={t('messagePlaceholder')} />
      </Field>
      <FormMessage state={state} />
      <SubmitButton size="lg" className="w-full" pendingLabel={t('sending')}>
        {t('button')}
        <ArrowRight aria-hidden />
      </SubmitButton>
    </form>
  )
}
