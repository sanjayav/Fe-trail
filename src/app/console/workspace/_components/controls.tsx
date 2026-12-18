'use client'

import { useActionState, useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { Database, Eraser, Eye, Factory, Loader2, RotateCcw, Trash2 } from 'lucide-react'
import { Button, Dialog, Field, FormMessage, Input, SubmitButton } from '@/components/ui'
import { initialActionState, type ActionResult } from '@/lib/action'
import { cn } from '@/lib/cn'
import { switchPerspectiveAction } from '@/server/auth/perspective'
import {
  clearSampleAction,
  deleteWorkspaceAction,
  loadSampleAction,
  loadSampleAndGoAction,
  resetWorkspaceAction,
} from '../actions'

function report(r: ActionResult<unknown>) {
  if (r.ok) {
    if (r.message) toast.success(r.message)
  } else toast.error(r.error)
}

/** Load (one click) or clear (confirm dialog) the sample data. */
export function SampleDataControls({ loaded, disabled }: { loaded: boolean; disabled?: boolean }) {
  const t = useTranslations('workspace.sample')
  const tc = useTranslations('common.actions')
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [open, setOpen] = useState(false)

  if (!loaded) {
    return (
      <Button
        disabled={disabled || pending}
        loading={pending}
        onClick={() =>
          startTransition(async () => {
            const r = await loadSampleAction()
            report(r)
            if (r.ok) router.refresh()
          })
        }
      >
        {pending ? null : <Factory aria-hidden />}
        {pending ? t('loading') : t('load')}
      </Button>
    )
  }

  return (
    <>
      <Button variant="secondary" disabled={disabled || pending} onClick={() => setOpen(true)}>
        <Eraser aria-hidden />
        {t('clear')}
      </Button>
      <Dialog
        open={open}
        onOpenChange={(v) => {
          if (!pending) setOpen(v)
        }}
        title={t('clearTitle')}
        description={t('clearDescription')}
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={pending}>
              {tc('cancel')}
            </Button>
            <Button
              variant="danger"
              loading={pending}
              onClick={() =>
                startTransition(async () => {
                  const r = await clearSampleAction()
                  report(r)
                  if (r.ok) {
                    setOpen(false)
                    router.refresh()
                  }
                })
              }
            >
              {t('clearConfirm')}
            </Button>
          </div>
        }
      >
        <p className="text-muted">{t('clearBody')}</p>
      </Dialog>
    </>
  )
}

/** First-run "Load sample data" button: loads, then lands on the dashboard. */
export function LoadAndGoButton({ className }: { className?: string }) {
  const t = useTranslations('sandbox.welcome')
  const [pending, startTransition] = useTransition()
  return (
    <Button
      size="lg"
      className={cn('w-full sm:w-auto', className)}
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const r = await loadSampleAndGoAction()
          if (r && !r.ok) toast.error(r.error)
        })
      }
    >
      {pending ? <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden /> : <Database aria-hidden />}
      {pending ? t('loading') : t('load')}
    </Button>
  )
}

/** "View as" one persona straight from the workspace page. */
export function ViewAsButton({ userId }: { userId: string }) {
  const t = useTranslations('workspace.personas')
  const [pending, startTransition] = useTransition()
  return (
    <Button
      variant="ghost"
      size="sm"
      loading={pending}
      onClick={() =>
        startTransition(async () => {
          try {
            const r = await switchPerspectiveAction(userId)
            window.location.assign(r.home)
          } catch {
            toast.error(t('switchFailed'))
          }
        })
      }
    >
      {pending ? null : <Eye aria-hidden />}
      {t('viewAs')}
    </Button>
  )
}

/** Type-to-confirm destructive action (reset / delete). */
function ConfirmForm({ kind, slug, onDone }: { kind: 'reset' | 'delete'; slug: string; onDone: () => void }) {
  const t = useTranslations('workspace.danger')
  const router = useRouter()
  const [state, formAction] = useActionState(
    kind === 'reset' ? resetWorkspaceAction : deleteWorkspaceAction,
    initialActionState,
  )
  const [typed, setTyped] = useState('')
  useEffect(() => {
    if (state.ok && state.message) {
      toast.success(state.message)
      onDone()
      router.refresh()
    }
  }, [state, onDone, router])
  const matches = typed.trim().toLowerCase() === slug.toLowerCase()
  return (
    <form action={formAction} className="flex flex-col gap-4">
      <p className="text-muted">{t(`${kind}Body`)}</p>
      <Field label={t('typeToConfirm', { slug })} htmlFor={`confirm-${kind}`}>
        <Input
          id={`confirm-${kind}`}
          name="confirm"
          autoComplete="off"
          spellCheck={false}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          className="font-mono"
          placeholder={slug}
        />
      </Field>
      {!state.ok ? <FormMessage state={state} /> : null}
      <div className="flex justify-end">
        <SubmitButton variant="danger" disabled={!matches}>
          {kind === 'reset' ? <RotateCcw aria-hidden /> : <Trash2 aria-hidden />}
          {t(`${kind}Confirm`)}
        </SubmitButton>
      </div>
    </form>
  )
}

export function DangerButton({ kind, slug, disabled }: { kind: 'reset' | 'delete'; slug: string; disabled?: boolean }) {
  const t = useTranslations('workspace.danger')
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="danger" disabled={disabled} onClick={() => setOpen(true)}>
        {kind === 'reset' ? <RotateCcw aria-hidden /> : <Trash2 aria-hidden />}
        {t(kind)}
      </Button>
      <Dialog open={open} onOpenChange={setOpen} title={t(`${kind}Title`)} size="sm">
        {open ? <ConfirmForm kind={kind} slug={slug} onDone={() => setOpen(false)} /> : null}
      </Dialog>
    </>
  )
}
