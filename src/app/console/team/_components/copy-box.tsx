'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { Check, Copy, Info } from 'lucide-react'
import { Button } from '@/components/ui'

/** Read-only secure-link box with a copy button and the honest "email is not wired yet" note. */
export function CopyBox({ url }: { url: string }) {
  const t = useTranslations('team')
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      toast.success(t('invite.copied'))
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error(t('invite.copyFailed'))
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-stretch gap-2">
        <input
          readOnly
          value={url}
          aria-label={t('invite.linkLabel')}
          onFocus={(e) => e.currentTarget.select()}
          className="min-w-0 flex-1 rounded-md border border-border bg-surface-2 px-3 py-2 font-mono text-xs text-fg"
        />
        <Button type="button" variant="secondary" size="sm" onClick={copy}>
          {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
          {copied ? t('invite.copiedShort') : t('invite.copy')}
        </Button>
      </div>
      <p className="flex gap-2 text-xs leading-relaxed text-muted">
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        <span>{t('invite.emailNote')}</span>
      </p>
    </div>
  )
}
