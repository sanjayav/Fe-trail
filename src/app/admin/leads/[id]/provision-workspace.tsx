'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { Check, Copy, FlaskConical, KeyRound, Rocket } from 'lucide-react'
import { Button, Checkbox, Dialog } from '@/components/ui'
import { cn } from '@/lib/cn'
import { provisionWorkspaceAction } from './actions'

type Kind = 'pilot' | 'sandbox'

function InviteLink({ url }: { url: string }) {
  const t = useTranslations('workspace.provision')
  const [copied, setCopied] = useState(false)
  return (
    <div className="flex flex-col gap-2 rounded-control border border-success/25 bg-success-soft/60 p-3">
      <p className="flex items-center gap-1.5 text-caption font-medium text-success">
        <KeyRound className="size-3.5" aria-hidden />
        {t('inviteLabel')}
      </p>
      <div className="flex items-center gap-2">
        <input
          readOnly
          value={url}
          aria-label={t('inviteLabel')}
          onFocus={(e) => e.currentTarget.select()}
          className="min-w-0 flex-1 rounded-control border border-border bg-surface px-2 py-1.5 font-mono text-[12px] text-fg"
        />
        <Button
          variant="secondary"
          size="sm"
          aria-label={t('copy')}
          onClick={() => {
            void navigator.clipboard.writeText(url).then(() => {
              setCopied(true)
              setTimeout(() => setCopied(false), 1500)
            })
          }}
        >
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
        </Button>
      </div>
      <p className="text-label text-muted">{t('inviteHint')}</p>
    </div>
  )
}

function KindOption({
  value,
  current,
  onSelect,
  title,
  body,
  icon: Icon,
}: {
  value: Kind
  current: Kind
  onSelect: (k: Kind) => void
  title: string
  body: string
  icon: typeof Rocket
}) {
  const active = value === current
  return (
    <label
      className={cn(
        'flex cursor-pointer gap-3 rounded-control border p-3 transition-colors motion-reduce:transition-none',
        active ? 'border-accent bg-accent-soft/50' : 'border-border hover:bg-surface-2',
      )}
    >
      <input
        type="radio"
        name="kind"
        value={value}
        checked={active}
        onChange={() => onSelect(value)}
        className="sr-only"
      />
      <Icon className={cn('mt-0.5 size-4 shrink-0', active ? 'text-accent' : 'text-subtle')} aria-hidden />
      <span className="min-w-0">
        <span className="block text-sm font-medium text-fg">{title}</span>
        <span className="block text-caption text-muted">{body}</span>
      </span>
    </label>
  )
}

/** Lead detail → provision a pilot or sandbox workspace, optionally with sample data. */
export function ProvisionWorkspaceButton({ leadId, email }: { leadId: string; email: string }) {
  const t = useTranslations('workspace.provision')
  const tc = useTranslations('common.actions')
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<Kind>('pilot')
  const [loadSample, setLoadSample] = useState(true)
  const [pending, startTransition] = useTransition()
  const [inviteUrl, setInviteUrl] = useState<string | null>(null)

  if (inviteUrl) return <InviteLink url={inviteUrl} />

  return (
    <>
      <Button className="w-full" onClick={() => setOpen(true)}>
        <Rocket aria-hidden />
        {t('button')}
      </Button>
      <Dialog
        open={open}
        onOpenChange={(v) => {
          if (!pending) setOpen(v)
        }}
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
                  const r = await provisionWorkspaceAction({ leadId, kind, loadSample })
                  if (!r.ok) {
                    toast.error(r.error)
                    return
                  }
                  if (r.data?.sampleFailed) toast.warning(r.message ?? '')
                  else if (r.message) toast.success(r.message)
                  if (r.data) setInviteUrl(r.data.inviteUrl)
                  setOpen(false)
                  router.refresh()
                })
              }
            >
              {pending ? (loadSample ? t('provisioningWithSample') : t('provisioning')) : t('confirm')}
            </Button>
          </div>
        }
      >
        <fieldset className="flex flex-col gap-2" disabled={pending}>
          <legend className="mb-1 text-label text-subtle">{t('kindLabel')}</legend>
          <KindOption
            value="pilot"
            current={kind}
            onSelect={setKind}
            title={t('kind.pilot.title')}
            body={t('kind.pilot.body')}
            icon={Rocket}
          />
          <KindOption
            value="sandbox"
            current={kind}
            onSelect={setKind}
            title={t('kind.sandbox.title')}
            body={t('kind.sandbox.body')}
            icon={FlaskConical}
          />
        </fieldset>
        <div className="mt-4">
          <Checkbox
            id="provision-sample"
            checked={loadSample}
            disabled={pending}
            onChange={(e) => setLoadSample(e.target.checked)}
            label={t('loadSample')}
            description={t('loadSampleHint')}
          />
        </div>
      </Dialog>
    </>
  )
}
