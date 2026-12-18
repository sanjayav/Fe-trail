'use client'

import { useActionState, useEffect, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { Check, Copy, KeyRound, Rocket, Sparkles, CalendarPlus } from 'lucide-react'
import { Button, Dialog, FormMessage, Input, Select, SubmitButton, Textarea } from '@/components/ui'
import { initialActionState, type ActionResult } from '@/lib/action'
import { cn } from '@/lib/cn'
import {
  addLeadNoteAction,
  provisionTrialAction,
  reissueInviteAction,
  setLeadOwnerAction,
  updateLeadStatusAction,
} from '../leads/actions'
import { convertToFullAction, extendTrialAction } from '../tenants/actions'

const STATUSES = ['new', 'contacted', 'qualified', 'trial_provisioned', 'converted', 'lost'] as const

function report(r: ActionResult<unknown>) {
  if (r.ok) {
    if (r.message) toast.success(r.message)
  } else toast.error(r.error)
}

// ─── Lead status ─────────────────────────────────────────────────────────────
export function LeadStatusSelect({
  id,
  status,
  className,
  compact = false,
}: {
  id: string
  status: string
  className?: string
  compact?: boolean
}) {
  const t = useTranslations('admin')
  const [value, setValue] = useState(status)
  const [pending, startTransition] = useTransition()
  useEffect(() => setValue(status), [status])

  return (
    <div className={cn('min-w-0', className)}>
      <Select
        aria-label={t('leads.changeStatus')}
        value={value}
        disabled={pending}
        onChange={(e) => {
          const next = e.target.value
          const prev = value
          setValue(next)
          startTransition(async () => {
            const r = await updateLeadStatusAction(id, next)
            if (!r.ok) setValue(prev)
            report(r)
          })
        }}
        className={cn(compact && 'h-8 text-[13px]')}
      >
        {STATUSES.map((s) => (
          <option key={s} value={s}>
            {t(`status.${s}`)}
          </option>
        ))}
      </Select>
    </div>
  )
}

// ─── Lead owner ──────────────────────────────────────────────────────────────
export function LeadOwnerSelect({
  id,
  owner,
  staff,
  meEmail,
}: {
  id: string
  owner: string | null
  staff: { email: string; name: string }[]
  meEmail: string
}) {
  const t = useTranslations('admin.lead.owner')
  const [value, setValue] = useState(owner ?? '')
  const [pending, startTransition] = useTransition()

  const save = (next: string) => {
    const prev = value
    setValue(next)
    startTransition(async () => {
      const r = await setLeadOwnerAction(id, next)
      if (!r.ok) setValue(prev)
      report(r)
    })
  }

  return (
    <div className="flex flex-col gap-2">
      <Select aria-label={t('title')} value={value} disabled={pending} onChange={(e) => save(e.target.value)}>
        <option value="">{t('unassigned')}</option>
        {staff.map((s) => (
          <option key={s.email} value={s.email}>
            {s.name}
          </option>
        ))}
      </Select>
      {value !== meEmail && staff.some((s) => s.email === meEmail) ? (
        <Button variant="ghost" size="sm" className="self-start" disabled={pending} onClick={() => save(meEmail)}>
          {t('assignMe')}
        </Button>
      ) : null}
    </div>
  )
}

// ─── Notes ───────────────────────────────────────────────────────────────────
export function LeadNoteForm({ id }: { id: string }) {
  const t = useTranslations('admin.lead.notes')
  const [state, formAction] = useActionState(addLeadNoteAction, initialActionState)
  const formRef = useRef<HTMLFormElement>(null)
  useEffect(() => {
    if (state.ok && state.message) {
      formRef.current?.reset()
      toast.success(state.message)
    }
  }, [state])

  return (
    <form ref={formRef} action={formAction} className="flex flex-col gap-2">
      <input type="hidden" name="id" value={id} />
      <Textarea name="note" rows={2} required maxLength={4000} placeholder={t('placeholder')} aria-label={t('title')} />
      {!state.ok ? <FormMessage state={state} /> : null}
      <SubmitButton variant="secondary" size="sm" className="self-end">
        {t('add')}
      </SubmitButton>
    </form>
  )
}

// ─── Copyable invite link ────────────────────────────────────────────────────
function CopyField({ value, label }: { value: string; label: string }) {
  const t = useTranslations('admin.common')
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const id = setTimeout(() => setCopied(false), 1600)
    return () => clearTimeout(id)
  }, [copied])
  return (
    <div className="flex gap-2">
      <Input
        readOnly
        value={value}
        aria-label={label}
        onFocus={(e) => e.currentTarget.select()}
        className="font-mono text-[12px]"
      />
      <Button
        variant="secondary"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value)
            setCopied(true)
          } catch {
            /* insecure context — the field is selectable */
          }
        }}
        aria-label={copied ? t('copied') : t('copy')}
      >
        {copied ? <Check className="text-success" aria-hidden /> : <Copy aria-hidden />}
        <span className="sr-only sm:not-sr-only">{copied ? t('copied') : t('copy')}</span>
      </Button>
    </div>
  )
}

function InviteResult({ url }: { url: string }) {
  const t = useTranslations('admin.lead.provision')
  return (
    <div className="flex flex-col gap-2 rounded-control border border-success/25 bg-success-soft/60 p-3">
      <p className="flex items-center gap-1.5 text-caption font-medium text-success">
        <KeyRound className="size-3.5" aria-hidden />
        {t('inviteLabel')}
      </p>
      <CopyField value={url} label={t('inviteLabel')} />
      <p className="text-label text-muted">{t('inviteHint')}</p>
    </div>
  )
}

// ─── Provision ───────────────────────────────────────────────────────────────
export function ProvisionTrialButton({ leadId, email }: { leadId: string; email: string }) {
  const t = useTranslations('admin.lead.provision')
  const tc = useTranslations('common.actions')
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [pending, startTransition] = useTransition()
  const [inviteUrl, setInviteUrl] = useState<string | null>(null)

  if (inviteUrl) return <InviteResult url={inviteUrl} />

  return (
    <>
      <Button className="w-full" onClick={() => setOpen(true)}>
        <Rocket aria-hidden />
        {t('button')}
      </Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title={t('title')}
        description={t('description', { email })}
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={pending}>
              {tc('cancel')}
            </Button>
            <Button
              loading={pending}
              onClick={() =>
                startTransition(async () => {
                  const r = await provisionTrialAction(leadId)
                  report(r)
                  if (r.ok && r.data) {
                    setInviteUrl(r.data.inviteUrl)
                    setOpen(false)
                    router.refresh()
                  }
                })
              }
            >
              {t('button')}
            </Button>
          </div>
        }
      >
        <p className="text-muted">{t('confirm')}</p>
        <p className="mt-3 text-caption text-subtle tabular-nums">{t('limits')}</p>
      </Dialog>
    </>
  )
}

export function ReissueInviteButton({ leadId }: { leadId: string }) {
  const t = useTranslations('admin.lead.provision')
  const [pending, startTransition] = useTransition()
  const [inviteUrl, setInviteUrl] = useState<string | null>(null)
  if (inviteUrl) return <InviteResult url={inviteUrl} />
  return (
    <Button
      variant="secondary"
      size="sm"
      loading={pending}
      onClick={() =>
        startTransition(async () => {
          const r = await reissueInviteAction(leadId)
          report(r)
          if (r.ok && r.data) setInviteUrl(r.data.inviteUrl)
        })
      }
    >
      <KeyRound aria-hidden />
      {t('reissue')}
    </Button>
  )
}

// ─── Tenant actions ──────────────────────────────────────────────────────────
export function TenantActions({
  tenantId,
  isTrial,
  canConvert,
}: {
  tenantId: string
  isTrial: boolean
  canConvert: boolean
}) {
  const t = useTranslations('admin.tenant.actions')
  const tc = useTranslations('common.actions')
  const [pending, startTransition] = useTransition()
  const [confirmOpen, setConfirmOpen] = useState(false)
  if (!isTrial) return null

  return (
    <>
      <Button
        variant="secondary"
        loading={pending && !confirmOpen}
        disabled={pending}
        onClick={() => startTransition(async () => report(await extendTrialAction(tenantId)))}
      >
        <CalendarPlus aria-hidden />
        {t('extend')}
      </Button>
      {canConvert ? (
        <>
          <Button onClick={() => setConfirmOpen(true)} disabled={pending}>
            <Sparkles aria-hidden />
            {t('convert')}
          </Button>
          <Dialog
            open={confirmOpen}
            onOpenChange={setConfirmOpen}
            title={t('convert')}
            size="sm"
            footer={
              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setConfirmOpen(false)} disabled={pending}>
                  {tc('cancel')}
                </Button>
                <Button
                  loading={pending}
                  onClick={() =>
                    startTransition(async () => {
                      const r = await convertToFullAction(tenantId)
                      report(r)
                      if (r.ok) setConfirmOpen(false)
                    })
                  }
                >
                  {t('convert')}
                </Button>
              </div>
            }
          >
            <p className="text-muted">{t('convertConfirm')}</p>
          </Dialog>
        </>
      ) : null}
    </>
  )
}
