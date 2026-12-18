'use client'

import { ArrowLeft, ArrowRight } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useTranslations } from 'next-intl'
import { useActionState, useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Field, FormMessage, Input } from '@/components/ui/form'
import { Stepper } from '@/components/ui/stepper'
import { initialActionState } from '@/lib/action'
import { acceptInviteAction } from '@/server/auth/actions'

const MIN_PASSWORD = 10

export function InviteForm({
  token,
  email,
  defaultName,
  summary,
}: {
  token: string
  email: string
  defaultName: string
  /** pre-rendered "Join X as Y" summary shown on the confirm step */
  summary: ReactNode
}) {
  const t = useTranslations('auth.invite')
  const tv = useTranslations('common.validation')
  const tl = useTranslations('common.labels')
  const [state, formAction, pending] = useActionState(acceptInviteAction, initialActionState)
  const [step, setStep] = useState<0 | 1>(0)
  const [name, setName] = useState(defaultName)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})

  const serverErrors = !state.ok ? (state.fieldErrors ?? {}) : {}

  const next = (e: FormEvent) => {
    e.preventDefault()
    const errs: Record<string, string> = {}
    if (!name.trim()) errs.name = tv('required')
    if (password.length < MIN_PASSWORD) errs.password = tv('minLength', { min: MIN_PASSWORD })
    if (confirm !== password) errs.confirm = tv('passwordMismatch')
    setErrors(errs)
    if (Object.keys(errs).length === 0) setStep(1)
  }

  const slide = {
    initial: { opacity: 0, x: 8 },
    animate: { opacity: 1, x: 0 },
    exit: { opacity: 0, x: -8 },
    transition: { duration: 0.2, ease: [0.16, 1, 0.3, 1] as const },
  }

  return (
    <div className="flex flex-col gap-6">
      <Stepper
        steps={[
          { label: t('stepDetails'), state: step === 0 ? 'current' : 'done' },
          { label: t('stepConfirm'), state: step === 1 ? 'current' : 'todo' },
        ]}
      />
      <FormMessage state={state} />
      <AnimatePresence mode="wait" initial={false}>
        {step === 0 ? (
          <motion.form key="details" onSubmit={next} className="flex flex-col gap-4" noValidate {...slide}>
            <Field label={tl('email')} htmlFor="invite-email">
              <Input id="invite-email" value={email} readOnly disabled className="h-10 font-mono text-[13px]" />
            </Field>
            <Field label={t('name')} htmlFor="name" required error={errors.name ?? serverErrors.name}>
              <Input
                id="name"
                autoComplete="name"
                placeholder={t('namePlaceholder')}
                value={name}
                onChange={(e) => setName(e.target.value)}
                aria-invalid={errors.name ? true : undefined}
                className="h-10"
                data-autofocus
              />
            </Field>
            <Field
              label={t('password')}
              htmlFor="password"
              required
              hint={t('passwordHint')}
              error={errors.password ?? serverErrors.password}
            >
              <Input
                id="password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={errors.password ? true : undefined}
                className="h-10"
              />
            </Field>
            <Field label={t('confirmPassword')} htmlFor="confirm" required error={errors.confirm}>
              <Input
                id="confirm"
                type="password"
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                aria-invalid={errors.confirm ? true : undefined}
                className="h-10"
              />
            </Field>
            <Button type="submit" size="lg" className="mt-2 w-full">
              {t('continue')}
              <ArrowRight aria-hidden />
            </Button>
          </motion.form>
        ) : (
          <motion.form key="confirm" action={formAction} className="flex flex-col gap-5" {...slide}>
            <input type="hidden" name="token" value={token} />
            <input type="hidden" name="name" value={name} />
            <input type="hidden" name="password" value={password} />
            <div>
              <h2 className="heading-md text-fg">{t('confirmHeading')}</h2>
              <p className="mt-1 text-muted">{t('confirmLead')}</p>
            </div>
            <dl className="divide-y divide-border overflow-hidden rounded-card border border-border bg-surface-2/50 text-[13px]">
              <div className="px-4 py-3 text-fg">{summary}</div>
              <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                <dt className="text-subtle">{t('name')}</dt>
                <dd className="truncate font-medium text-fg">{name}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                <dt className="text-subtle">{tl('email')}</dt>
                <dd className="truncate font-mono text-[12.5px] text-fg">{email}</dd>
              </div>
            </dl>
            <div className="flex gap-2">
              <Button variant="secondary" size="lg" onClick={() => setStep(0)} disabled={pending}>
                <ArrowLeft aria-hidden />
                {t('back')}
              </Button>
              <Button type="submit" size="lg" loading={pending} className="flex-1">
                {pending ? t('accepting') : t('accept')}
              </Button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>
    </div>
  )
}
