'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Copy, Trash2 } from 'lucide-react'

import { Button } from '@dpp/ui'

import {
  BlockEmpty,
  Callout,
  FIELD_CLS,
  FIELD_LABEL_CLS,
  Panel,
} from '@/components/portal/PageParts'
import type { WebhookRow } from '@/lib/customer-api'

interface Props {
  initialItems: WebhookRow[]
  supportedEvents: string[]
}

export function WebhookManager({ initialItems, supportedEvents }: Props) {
  const router = useRouter()
  const [items, setItems] = useState(initialItems)
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const [events, setEvents] = useState<Set<string>>(new Set(['dpp.issued']))
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [revealedSecret, setRevealedSecret] = useState<{ id: number; secret: string } | null>(null)

  function toggleEvent(e: string) {
    setEvents((cur) => {
      const next = new Set(cur)
      if (next.has(e)) next.delete(e)
      else next.add(e)
      return next
    })
  }

  function create() {
    setError(null)
    if (!name.trim() || !url.trim() || events.size === 0) {
      setError('Name, URL and at least one event are required.')
      return
    }
    start(async () => {
      const res = await fetch('/api/portal/webhooks', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, url, events: [...events] }),
      })
      const body = (await res.json().catch(() => ({}))) as {
        id?: number
        secret?: string
        detail?: string
      }
      if (!res.ok || !body.id || !body.secret) {
        setError(body.detail ?? `HTTP ${res.status}`)
        return
      }
      setRevealedSecret({ id: body.id, secret: body.secret })
      // Optimistic add · refresh from server next time the page loads.
      setItems((cur) => [
        {
          id: body.id!,
          name,
          url,
          events: [...events],
          state: 'active',
          lastDeliveryAt: null,
          failureCount: 0,
          createdAt: new Date().toISOString(),
        },
        ...cur,
      ])
      setName('')
      setUrl('')
      setEvents(new Set(['dpp.issued']))
      router.refresh()
    })
  }

  function remove(id: number) {
    start(async () => {
      const res = await fetch(`/api/portal/webhooks/${id}`, {
        method: 'DELETE',
      })
      if (res.ok) setItems((cur) => cur.filter((i) => i.id !== id))
    })
  }

  return (
    <>
      {revealedSecret && (
        <Callout tone="warn" title="Subscription created · save this secret now" className="mb-6">
          <div className="mt-1.5 flex flex-wrap items-center gap-3">
            <code className="ident min-w-0 flex-1 break-all !text-current">{revealedSecret.secret}</code>
            <button
              type="button"
              onClick={() => navigator.clipboard.writeText(revealedSecret.secret)}
              className="btn-ghost !h-8"
            >
              <Copy className="h-3.5 w-3.5" /> Copy
            </button>
          </div>
          <p className="mt-1.5">
            This is the only time the plaintext secret is shown. Store it in your secret manager
            before leaving this page.
          </p>
        </Callout>
      )}

      <div className="mb-6 grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Panel title="New endpoint" sub="Name it, point it at an HTTPS URL, pick the events">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Name">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. ERP · production"
                className={FIELD_CLS}
              />
            </Field>
            <Field label="Target URL">
              <input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://hooks.example.com/dpp"
                className={`${FIELD_CLS} font-mono !text-[12.5px]`}
              />
            </Field>
          </div>
          <fieldset className="mt-4">
            <legend className={FIELD_LABEL_CLS}>Events</legend>
            {supportedEvents.length === 0 ? (
              <p className="text-[13px] text-[var(--fg-subtle)]">
                No event types are available right now — the webhook service didn&apos;t return any.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {supportedEvents.map((e) => {
                  const on = events.has(e)
                  return (
                    <button
                      key={e}
                      type="button"
                      onClick={() => toggleEvent(e)}
                      aria-pressed={on}
                      className={`ident inline-flex h-7 items-center rounded-[var(--radius-md)] border px-2.5 !text-[12px] transition-colors ${
                        on
                          ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] !text-[var(--color-accent)]'
                          : 'border-[var(--surface-border)] bg-[var(--surface-raised)] hover:border-[var(--surface-border-strong)]'
                      }`}
                    >
                      {e}
                    </button>
                  )
                })}
              </div>
            )}
          </fieldset>
          {error && (
            <Callout tone="danger" className="mt-4">
              {error}
            </Callout>
          )}
          <div className="mt-5">
            <Button onClick={create} disabled={pending} loading={pending}>
              {pending ? 'Creating…' : 'Create subscription'}
            </Button>
          </div>
        </Panel>

        <Panel title="Verifying a delivery">
          <div className="space-y-2.5 text-[13px] leading-relaxed text-[var(--fg-muted)]">
            <p>
              Each request carries an <code className="ident">X-DPP-Signature</code> header:
            </p>
            <pre className="overflow-x-auto rounded-[var(--radius-md)] bg-[var(--surface-recessed)] px-3 py-2 font-mono text-[12px] text-[var(--fg-default)]">
              t=&lt;unix&gt;,v1=&lt;hex-sha256-hmac&gt;
            </pre>
            <p>
              Compute <code className="ident">HMAC-SHA256(secret, &lt;t&gt;.&lt;raw-body&gt;)</code>{' '}
              and compare in constant time. Reject deliveries older than 5 minutes.
            </p>
          </div>
        </Panel>
      </div>

      <Panel
        title="Subscriptions"
        sub={`${items.length} endpoint${items.length === 1 ? '' : 's'}`}
        flush
      >
        {items.length === 0 ? (
          <BlockEmpty
            title="No webhooks yet"
            hint="Create an endpoint above to receive passport events as they happen."
          />
        ) : (
          <ul className="divide-y divide-[var(--surface-divider)]">
            {items.map((item) => (
              <li key={item.id} className="flex items-start justify-between gap-4 px-[18px] py-3.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-[13.5px] font-medium text-[var(--fg-default)]">{item.name}</p>
                    <span className={`chip ${item.state === 'active' ? 'chip-success' : 'chip-neutral'}`}>
                      {item.state === 'active' ? 'Active' : item.state}
                    </span>
                    {item.failureCount > 0 ? (
                      <span className="chip chip-danger">
                        {item.failureCount} failed
                      </span>
                    ) : null}
                  </div>
                  <p className="ident mt-1 break-all !text-[12px]">{item.url}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {item.events.map((e) => (
                      <span
                        key={e}
                        className="ident rounded-[var(--radius-sm)] bg-[var(--surface-recessed)] px-1.5 py-0.5 !text-[11px]"
                      >
                        {e}
                      </span>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => remove(item.id)}
                  className="rounded-[var(--radius-md)] p-2 text-[var(--fg-subtle)] transition-colors hover:bg-[var(--status-danger-bg)] hover:text-[var(--status-danger-fg)]"
                  aria-label={`Delete ${item.name}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className={FIELD_LABEL_CLS}>{label}</span>
      {children}
    </label>
  )
}
