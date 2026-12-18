'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, Loader2 } from 'lucide-react'

import { submitAssignmentAction } from './actions'

export function AssignmentSubmitter({ accessToken }: { accessToken: string }) {
  const router = useRouter()
  const [text, setText] = useState('')
  const [pending, startTransition] = useTransition()
  const [err, setErr] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  if (done) {
    return (
      <p className="flex items-center gap-2 text-[13px] text-[var(--status-success-fg)]">
        <CheckCircle2 className="h-3.5 w-3.5" />
        Submitted. The requester has been notified.
      </p>
    )
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        startTransition(async () => {
          try {
            await submitAssignmentAction(accessToken, coerce(text))
            setDone(true)
            setErr(null)
            router.refresh()
          } catch (caught) {
            setErr(caught instanceof Error ? caught.message : 'submit failed')
          }
        })
      }}
      className="space-y-1.5"
    >
      <label htmlFor={`assign-${accessToken}`} className="block text-[13px] font-medium text-[var(--fg-default)]">
        Value
      </label>
      <div className="flex flex-wrap gap-2">
        <input
          id={`assign-${accessToken}`}
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="e.g. 0.95, true, or text"
          aria-describedby={`assign-${accessToken}-hint`}
          className="h-9 min-w-0 flex-1 rounded-[var(--radius-md)] border border-[var(--surface-border)] bg-[var(--surface-raised)] px-3 text-[13px] text-[var(--fg-default)] outline-none transition-colors placeholder:text-[var(--fg-faint)] hover:border-[var(--surface-border-strong)] focus-visible:border-[var(--color-accent)] focus-visible:[box-shadow:var(--shadow-focus)]"
        />
        <button type="submit" disabled={pending || !text.trim()} className="btn-primary !h-9">
          {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
          Submit value
        </button>
      </div>
      <p id={`assign-${accessToken}-hint`} className="text-[12px] text-[var(--fg-subtle)]">
        Numbers, true/false and JSON are parsed; anything else is stored as text.
      </p>
      {err && (
        <p role="alert" className="text-[12px] text-[var(--status-danger-fg)]">
          {err}
        </p>
      )}
    </form>
  )
}

function coerce(text: string): unknown {
  const t = text.trim()
  if (t === 'true') return true
  if (t === 'false') return false
  if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t)
  if ((t.startsWith('{') && t.endsWith('}')) || (t.startsWith('[') && t.endsWith(']'))) {
    try {
      return JSON.parse(t)
    } catch {
      return t
    }
  }
  return t
}
