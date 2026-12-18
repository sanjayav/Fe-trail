'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { Ban, CheckCircle2, FilePenLine, PauseCircle, PlayCircle, Send, ShieldCheck, Undo2 } from 'lucide-react'
import { Button, Dialog, Field, Textarea, type ButtonVariant } from '@/components/ui'
import { transitionPassportAction, type TransitionAction } from '../actions'

const META: Record<
  TransitionAction,
  { icon: typeof Send; variant: ButtonVariant; reason: 'none' | 'optional' | 'required' }
> = {
  submit: { icon: Send, variant: 'primary', reason: 'none' },
  return: { icon: Undo2, variant: 'secondary', reason: 'optional' },
  approve: { icon: CheckCircle2, variant: 'primary', reason: 'optional' },
  publish: { icon: ShieldCheck, variant: 'primary', reason: 'none' },
  revise: { icon: FilePenLine, variant: 'secondary', reason: 'required' },
  suspend: { icon: PauseCircle, variant: 'secondary', reason: 'required' },
  reinstate: { icon: PlayCircle, variant: 'secondary', reason: 'none' },
  revoke: { icon: Ban, variant: 'danger', reason: 'required' },
}

export function PassportActions({
  passportId,
  allowed,
  blocked,
}: {
  passportId: string
  allowed: TransitionAction[]
  /** actions shown but disabled, with the reason as tooltip */
  blocked?: Partial<Record<TransitionAction, string>>
}) {
  const t = useTranslations('passports.detail')
  const tc = useTranslations('common.actions')
  const router = useRouter()
  const [open, setOpen] = useState<TransitionAction | null>(null)
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()

  if (allowed.length === 0) return null

  const run = (action: TransitionAction) => {
    setError(null)
    start(async () => {
      const res = await transitionPassportAction({ passportId, action, reason: reason.trim() || undefined })
      if (res.ok) {
        toast.success(res.message ?? t(`actions.${action}`))
        setOpen(null)
        setReason('')
        router.refresh()
      } else {
        setError(res.fieldErrors?.reason ?? res.error)
        toast.error(res.error)
      }
    })
  }

  const current = open ? META[open] : null
  const primaryFirst = [...allowed].sort(
    (a, b) => (META[a].variant === 'primary' ? 1 : 0) - (META[b].variant === 'primary' ? 1 : 0),
  )

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {primaryFirst.map((a) => {
          const Icon = META[a].icon
          const why = blocked?.[a]
          return (
            <Button
              key={a}
              variant={META[a].variant}
              size="md"
              disabled={!!why || pending}
              title={why}
              onClick={() => {
                setReason('')
                setError(null)
                setOpen(a)
              }}
            >
              <Icon aria-hidden className="size-4" />
              {t(`actions.${a}`)}
            </Button>
          )
        })}
      </div>

      <Dialog
        open={open !== null}
        onOpenChange={(o) => {
          if (!o && !pending) setOpen(null)
        }}
        title={open ? t(`confirm.${open}.title`) : ''}
        description={open ? t(`confirm.${open}.body`) : undefined}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(null)} disabled={pending}>
              {tc('cancel')}
            </Button>
            {open ? (
              <Button
                variant={open === 'revoke' ? 'danger' : 'primary'}
                loading={pending}
                disabled={pending || (current?.reason === 'required' && reason.trim().length < 3)}
                onClick={() => run(open)}
              >
                {t(`actions.${open}`)}
              </Button>
            ) : null}
          </div>
        }
      >
        {current && current.reason !== 'none' ? (
          <Field
            label={current.reason === 'required' ? t('confirm.reasonLabel') : t('confirm.noteLabel')}
            htmlFor="transition-reason"
            required={current.reason === 'required'}
            error={error ?? undefined}
          >
            <Textarea
              id="transition-reason"
              rows={3}
              value={reason}
              maxLength={500}
              onChange={(e) => setReason(e.target.value)}
              placeholder={current.reason === 'required' ? t('confirm.reasonPlaceholder') : undefined}
            />
          </Field>
        ) : error ? (
          <p className="text-caption text-danger">{error}</p>
        ) : null}
      </Dialog>
    </>
  )
}
