'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'

import { submitAssignment } from './client'

export function AssignmentForm({
  token,
  initial,
  assigneeName,
}: {
  token: string
  initial: unknown
  assigneeName: string
}) {
  const router = useRouter()
  const [text, setText] = useState(initial === null || initial === undefined ? '' : String(initial))
  const [pending, startTransition] = useTransition()
  const [err, setErr] = useState<string | null>(null)

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        setErr(null)
        startTransition(async () => {
          const r = await submitAssignment(token, coerce(text))
          if ('error' in r) setErr(r.error)
          else router.refresh()
        })
      }}
      className="rounded-[var(--radius-xl)] border border-[var(--surface-border)] bg-[var(--surface-card)] p-6 shadow-[var(--elev-2)] sm:p-7"
    >
      <p className="text-[11px] font-medium text-[var(--fg-subtle)]">Submitting as</p>
      <p className="mt-1 text-[14px] font-semibold text-[var(--fg-default)]">{assigneeName}</p>

      <label className="mt-5 block">
        <span className="text-[13px] font-medium text-[var(--fg-muted)]">Your value</span>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={3}
          placeholder="Type the value · numbers, true/false, plain text, or JSON for objects."
          className="mt-2 block w-full resize-none rounded-[var(--radius-md)] border border-[var(--surface-border)] bg-[var(--surface-page)] px-3.5 py-3 text-[15px] text-[var(--fg-default)] transition-colors placeholder:text-[var(--fg-faint)] focus:border-[var(--color-accent)] focus:shadow-[0_0_0_3px_var(--color-accent-soft)] focus:outline-none"
        />
      </label>

      <p className="mt-3 text-[12px] leading-5 text-[var(--fg-subtle)]">
        Numeric and boolean strings are coerced automatically. Wrap objects in{' '}
        <code className="font-mono text-[var(--fg-muted)]">{'{}'}</code> for JSON.
      </p>

      {err && (
        <p
          role="alert"
          className="mt-4 rounded-[var(--radius-md)] bg-[var(--status-danger-bg)] p-3 text-[13px] text-[var(--status-danger-fg)]"
        >
          {err}
        </p>
      )}

      <button
        type="submit"
        disabled={pending || !text.trim()}
        className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-[var(--color-accent)] px-6 text-[14px] font-semibold text-[var(--fg-on-accent)] transition-colors hover:bg-[var(--color-accent-hover)] focus-visible:shadow-[var(--shadow-focus)] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-[var(--color-accent)]"
      >
        {pending ? 'Submitting…' : 'Submit value'}
      </button>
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
