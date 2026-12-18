'use client'

import { useActionState, useState } from 'react'
import { useTranslations } from 'next-intl'
import { CircleCheck, UserPlus } from 'lucide-react'
import { Button, Field, FormMessage, Input, Select, Sheet, SubmitButton } from '@/components/ui'
import { cn } from '@/lib/cn'
import type { MembershipKind } from '@/server/db/schema'
import { inviteMemberAction } from '../actions'
import { CopyBox } from './copy-box'
import { RoleScopeFields } from './role-scope-fields'
import { SIDE_FOR_KIND, type Grantable, type PickerOptions, type PickerRole } from './types'
import type { ActionResult } from '@/lib/action'

const KINDS: MembershipKind[] = ['internal', 'supplier', 'third_party', 'customer']

export interface InviteSheetProps {
  roles: PickerRole[]
  options: PickerOptions
  grantable: Grantable
  defaultLocale: 'en' | 'zh-CN'
  disabled?: boolean
}

export function InviteSheet(props: InviteSheetProps) {
  const t = useTranslations('team')
  const [open, setOpen] = useState(false)
  const [round, setRound] = useState(0)

  return (
    <>
      <Button
        type="button"
        onClick={() => setOpen(true)}
        disabled={props.disabled}
        title={props.disabled ? t('delegation.nothingToGrant') : undefined}
      >
        <UserPlus className="size-4" aria-hidden />
        {t('invite.button')}
      </Button>
      <Sheet
        open={open}
        onOpenChange={(o) => {
          setOpen(o)
          if (!o) setRound((r) => r + 1)
        }}
        title={t('invite.title')}
        description={t('invite.description')}
      >
        <InviteForm key={round} {...props} onAnother={() => setRound((r) => r + 1)} onDone={() => setOpen(false)} />
      </Sheet>
    </>
  )
}

const initialInvite: ActionResult<{ url: string }> = { ok: true }

function InviteForm({
  roles,
  options,
  grantable,
  defaultLocale,
  onAnother,
  onDone,
}: InviteSheetProps & { onAnother: () => void; onDone: () => void }) {
  const t = useTranslations('team')
  const [state, action] = useActionState(inviteMemberAction, initialInvite)
  const [kind, setKind] = useState<MembershipKind>('internal')
  const partiesForKind = options.parties.filter((p) => p.kind === kind)
  const [partyId, setPartyId] = useState<string | null>(null)
  const effectiveParty = kind === 'internal' ? null : (partyId ?? partiesForKind[0]?.id ?? null)
  const sideRoles = roles.filter((r) => r.side === SIDE_FOR_KIND[kind])

  if (state.ok && state.data?.url) {
    return (
      <div className="flex flex-col gap-5">
        <div className="flex items-start gap-3 rounded-md border border-border bg-surface-2 p-3">
          <CircleCheck className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
          <div className="flex flex-col gap-0.5">
            <p className="text-sm font-medium">{t('invite.created')}</p>
            <p className="text-xs text-muted">{t('invite.shareHint')}</p>
          </div>
        </div>
        <CopyBox url={state.data.url} />
        <div className="flex justify-end gap-2 border-t border-border pt-4">
          <Button type="button" variant="ghost" onClick={onAnother}>
            {t('invite.another')}
          </Button>
          <Button type="button" onClick={onDone}>
            {t('invite.done')}
          </Button>
        </div>
      </div>
    )
  }

  const fe = state.ok ? undefined : state.fieldErrors

  return (
    <form action={action} className="flex flex-col gap-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label={t('invite.email')} htmlFor="invite-email" required error={fe?.email}>
            <Input
              id="invite-email"
              name="email"
              type="email"
              required
              autoComplete="off"
              placeholder="name@company.com"
            />
          </Field>
        </div>
        <Field label={t('invite.name')} htmlFor="invite-name" error={fe?.name}>
          <Input id="invite-name" name="name" maxLength={120} autoComplete="off" />
        </Field>
        <Field label={t('invite.language')} htmlFor="invite-locale">
          <Select id="invite-locale" name="locale" defaultValue={defaultLocale}>
            <option value="zh-CN">简体中文</option>
            <option value="en">English</option>
          </Select>
        </Field>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{t('invite.kind')}</legend>
        <input type="hidden" name="kind" value={kind} />
        <div
          className="grid grid-cols-2 gap-1 rounded-md border border-border bg-surface-2 p-1 sm:grid-cols-4"
          role="radiogroup"
        >
          {KINDS.map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={kind === k}
              onClick={() => {
                setKind(k)
                setPartyId(null)
              }}
              className={cn(
                'rounded px-2 py-1.5 text-xs font-medium transition-colors',
                kind === k ? 'bg-surface text-fg shadow-sm' : 'text-muted hover:text-fg',
              )}
            >
              {t(`kinds.${k}`)}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted">{t(`kindHints.${kind}`)}</p>
      </fieldset>

      {kind !== 'internal' && (
        <Field
          label={t('invite.party')}
          htmlFor="invite-party"
          required
          error={fe?.partyId}
          hint={t('invite.partyHint')}
        >
          {partiesForKind.length === 0 ? (
            <p className="text-sm text-muted">{t('invite.noPartiesOfKind')}</p>
          ) : (
            <Select
              id="invite-party"
              name="partyId"
              value={effectiveParty ?? ''}
              onChange={(e) => setPartyId(e.target.value || null)}
            >
              {partiesForKind.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.tier > 1 ? `${p.label} · ${t('tier', { tier: p.tier })}` : p.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
      )}

      <RoleScopeFields
        key={`${kind}-${effectiveParty ?? ''}`}
        idPrefix="invite"
        roles={sideRoles}
        options={options}
        grantable={grantable}
        fixedPartyId={effectiveParty}
      />

      <div className="flex flex-col gap-3 border-t border-border pt-4">
        {!state.ok && <FormMessage state={state} />}
        <div className="flex justify-end">
          <SubmitButton disabled={kind !== 'internal' && !effectiveParty}>{t('invite.submit')}</SubmitButton>
        </div>
      </div>
    </form>
  )
}
