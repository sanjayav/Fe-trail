'use client'

import { useActionState, useEffect, useMemo, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { CheckCircle2, CircleAlert, CircleCheck, GitFork, Plus, Send } from 'lucide-react'
import { Badge, Button, Field, FormMessage, Input, Mono, Select, Sheet } from '@/components/ui'
import { isValidUscc } from '@/server/trust/uscc'
import { pick } from '@/lib/i18n-text'
import { cn } from '@/lib/cn'
import type { ActionResult } from '@/lib/action'
import { ROLES_FOR_KIND, SUPPLIER_KINDS, TRIAL_MAX_TIER } from '../_lib/constants'
import { countryFlag, countryName, SUPPLIER_COUNTRIES } from './flag'

type OnboardState = ActionResult<{ url: string; partyId: string }>
type Kind = (typeof SUPPLIER_KINDS)[number]

export interface ParentOption {
  id: string
  name: string
  nameZh: string | null
  tier: number
}
export interface OwnerOption {
  userId: string
  name: string
  email: string
  hint?: string | null
}

const initial: OnboardState = { ok: true }

export function OnboardSheet({
  action,
  parents = [],
  owners,
  fixedParent,
  defaultParentId,
  maxTier = TRIAL_MAX_TIER,
  label,
  variant = 'primary',
  size = 'md',
}: {
  action: (prev: OnboardState, fd: FormData) => Promise<OnboardState>
  parents?: ParentOption[]
  /** internal users or stewards who can own onboarding (console only) */
  owners?: OwnerOption[]
  /** portal: the sub-supplier always hangs under the user's own company */
  fixedParent?: ParentOption
  defaultParentId?: string
  maxTier?: number | null
  label?: string
  variant?: 'primary' | 'secondary'
  size?: 'sm' | 'md'
}) {
  const t = useTranslations('suppliers')
  const locale = useLocale()
  const [open, setOpen] = useState(false)
  const [round, setRound] = useState(0)
  const [state, formAction, pending] = useActionState(action, initial)
  const [kind, setKind] = useState<Kind>('supplier')
  const [country, setCountry] = useState('CN')
  const [uscc, setUscc] = useState('')
  const [parentId, setParentId] = useState(fixedParent?.id ?? defaultParentId ?? '')
  const [doneRound, setDoneRound] = useState(-1)

  useEffect(() => {
    if (state.ok && state.data?.url) {
      toast.success(state.message ?? '')
      setDoneRound(round)
    }
    // round intentionally omitted: only react to new action results
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state])

  const done = doneRound === round && state.ok && state.data?.url
  const parent = fixedParent ?? parents.find((p) => p.id === parentId)
  const tier = parent ? parent.tier + 1 : 1
  const tierBlocked = maxTier != null && tier > maxTier
  const normalised = uscc.trim().toUpperCase()
  const usccState =
    normalised === '' ? 'empty' : normalised.length < 18 ? 'partial' : isValidUscc(normalised) ? 'valid' : 'invalid'
  const fe = state.ok ? undefined : state.fieldErrors
  const formId = useMemo(
    () => `onboard-${fixedParent?.id ?? defaultParentId ?? 'root'}`,
    [fixedParent, defaultParentId],
  )

  function reset() {
    setRound((r) => r + 1)
    setKind('supplier')
    setCountry('CN')
    setUscc('')
    setParentId(fixedParent?.id ?? defaultParentId ?? '')
  }

  const title = fixedParent ? t('onboard.subTitle') : t('onboard.title')
  return (
    <>
      <Button
        variant={variant}
        size={size}
        onClick={() => {
          reset()
          setOpen(true)
        }}
      >
        {fixedParent || defaultParentId ? (
          <GitFork className="size-4" aria-hidden />
        ) : (
          <Plus className="size-4" aria-hidden />
        )}
        {label ?? t('actions.onboard')}
      </Button>
      <Sheet
        open={open}
        onOpenChange={setOpen}
        size="lg"
        title={title}
        description={fixedParent ? t('onboard.subBody') : t('onboard.body')}
        footer={
          done ? (
            <div className="flex w-full justify-end gap-2">
              <Button variant="secondary" type="button" onClick={reset}>
                {t('onboard.another')}
              </Button>
              <Button type="button" onClick={() => setOpen(false)}>
                {t('actions.done')}
              </Button>
            </div>
          ) : (
            <div className="flex w-full items-center justify-between gap-3">
              <span className="text-xs text-muted">{t('onboard.willBeTier', { n: tier })}</span>
              <div className="flex gap-2">
                <Button variant="ghost" type="button" onClick={() => setOpen(false)}>
                  {t('actions.cancel')}
                </Button>
                <Button type="submit" form={formId} loading={pending} disabled={tierBlocked}>
                  <Send className="size-4" aria-hidden />
                  {t('onboard.submit')}
                </Button>
              </div>
            </div>
          )
        }
      >
        {done && state.ok && state.data ? (
          <div className="flex flex-col items-center gap-4 py-6 text-center">
            <span className="grid size-12 place-items-center rounded-full bg-success-soft text-success">
              <CheckCircle2 className="size-6" aria-hidden />
            </span>
            <div>
              <p className="text-base font-medium text-fg">{state.message}</p>
              <p className="mt-1 text-sm text-muted">{t('onboard.shareLink')}</p>
            </div>
            <div className="w-full rounded-lg border border-border bg-surface-2 p-3 text-left">
              <p className="mb-1 text-xs font-medium text-subtle">{t('onboard.inviteLink')}</p>
              <Mono copy className="text-xs">
                {state.data.url}
              </Mono>
            </div>
            <p className="text-xs text-subtle">{t('onboard.linkExpiry')}</p>
          </div>
        ) : (
          <form key={round} id={formId} action={formAction} className="flex flex-col gap-6">
            <section className="flex flex-col gap-4">
              <h3 className="text-sm font-medium text-fg">{t('onboard.company')}</h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label={t('fields.name')} htmlFor={`${formId}-name`} required error={fe?.name}>
                  <Input id={`${formId}-name`} name="name" required minLength={2} maxLength={160} autoComplete="off" />
                </Field>
                <Field label={t('fields.nameZh')} htmlFor={`${formId}-namezh`} error={fe?.nameZh}>
                  <Input id={`${formId}-namezh`} name="nameZh" maxLength={160} lang="zh-CN" autoComplete="off" />
                </Field>
                <Field label={t('fields.country')} htmlFor={`${formId}-country`} required>
                  <Select
                    id={`${formId}-country`}
                    name="country"
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                  >
                    {SUPPLIER_COUNTRIES.map((c) => (
                      <option key={c} value={c}>
                        {countryFlag(c)} {countryName(c, locale)}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field
                  label={country === 'CN' ? t('fields.uscc') : t('fields.registration')}
                  htmlFor={`${formId}-uscc`}
                  hint={country === 'CN' ? t('hints.uscc') : t('hints.registration')}
                  error={fe?.uscc ?? (country === 'CN' && usccState === 'invalid' ? t('errors.uscc') : undefined)}
                >
                  <div className="relative">
                    <Input
                      id={`${formId}-uscc`}
                      name="uscc"
                      value={uscc}
                      onChange={(e) => setUscc(e.target.value.toUpperCase())}
                      maxLength={country === 'CN' ? 18 : 40}
                      spellCheck={false}
                      autoComplete="off"
                      aria-invalid={country === 'CN' && usccState === 'invalid'}
                      className="pr-9 font-mono tracking-wide"
                    />
                    {country === 'CN' && (usccState === 'valid' || usccState === 'invalid') ? (
                      <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center" aria-hidden>
                        {usccState === 'valid' ? (
                          <CircleCheck className="size-4 text-success" />
                        ) : (
                          <CircleAlert className="size-4 text-danger" />
                        )}
                      </span>
                    ) : null}
                  </div>
                </Field>
              </div>
            </section>

            <section className="flex flex-col gap-4">
              <h3 className="text-sm font-medium text-fg">{t('onboard.contact')}</h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label={t('fields.contactName')} htmlFor={`${formId}-cname`} required error={fe?.contactName}>
                  <Input id={`${formId}-cname`} name="contactName" required maxLength={120} autoComplete="off" />
                </Field>
                <Field label={t('fields.contactEmail')} htmlFor={`${formId}-cemail`} required error={fe?.contactEmail}>
                  <Input id={`${formId}-cemail`} name="contactEmail" type="email" required autoComplete="off" />
                </Field>
              </div>
            </section>

            <section className="flex flex-col gap-4">
              <h3 className="text-sm font-medium text-fg">{t('onboard.role')}</h3>
              <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={t('fields.kind')}>
                {SUPPLIER_KINDS.map((k) => (
                  <label
                    key={k}
                    className={cn(
                      'cursor-pointer rounded-lg border px-3 py-2 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--ring)]',
                      kind === k
                        ? 'border-accent bg-accent-soft text-fg'
                        : 'hover:border-border-strong border-border text-muted',
                    )}
                  >
                    <input
                      type="radio"
                      name="kind"
                      value={k}
                      checked={kind === k}
                      onChange={() => setKind(k)}
                      className="sr-only"
                    />
                    <span className="block font-medium">{t(`kinds.${k}`)}</span>
                    <span className="block text-xs text-muted">{t(`kindHints.${k}`)}</span>
                  </label>
                ))}
              </div>
              <fieldset>
                <legend className="mb-2 text-xs font-medium text-subtle">{t('fields.roles')}</legend>
                <div className="flex flex-wrap gap-1.5">
                  {ROLES_FOR_KIND[kind].map((r) => (
                    <label
                      key={`${kind}-${r}`}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-xs text-muted transition-colors has-[:checked]:border-accent/40 has-[:checked]:bg-accent-soft has-[:checked]:text-accent has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--ring)]"
                    >
                      <input
                        type="checkbox"
                        name="roles"
                        value={r}
                        className="sr-only"
                        defaultChecked={ROLES_FOR_KIND[kind].length === 1}
                      />
                      {t(`roles.${r}`)}
                    </label>
                  ))}
                </div>
              </fieldset>
            </section>

            <section className="flex flex-col gap-4">
              <h3 className="text-sm font-medium text-fg">{t('onboard.position')}</h3>
              {fixedParent ? (
                <>
                  <input type="hidden" name="parentPartyId" value={fixedParent.id} />
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-surface-2 px-3 py-2.5 text-sm">
                    <span className="text-muted">
                      {t('onboard.under')}{' '}
                      <span className="font-medium text-fg">{pick(locale, fixedParent.name, fixedParent.nameZh)}</span>
                    </span>
                    <Badge tone="accent">{t('tier', { n: tier })}</Badge>
                  </div>
                </>
              ) : (
                <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-[1fr_auto]">
                  <Field label={t('fields.parent')} htmlFor={`${formId}-parent`} hint={t('hints.parent')}>
                    <Select
                      id={`${formId}-parent`}
                      name="parentPartyId"
                      value={parentId}
                      onChange={(e) => setParentId(e.target.value)}
                    >
                      <option value="">{t('onboard.direct')}</option>
                      {parents.map((p) => (
                        <option key={p.id} value={p.id} disabled={maxTier != null && p.tier + 1 > maxTier}>
                          {'— '.repeat(Math.max(0, p.tier - 1))}
                          {pick(locale, p.name, p.nameZh)} · {t('tier', { n: p.tier })}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <div className="pb-0.5">
                    <Badge tone={tier > 1 ? 'accent' : 'neutral'}>{t('tier', { n: tier })}</Badge>
                  </div>
                </div>
              )}
              {tierBlocked ? (
                <p className="text-sm text-warning">{t('errors.tierLimit', { max: maxTier ?? TRIAL_MAX_TIER })}</p>
              ) : null}

              {owners ? (
                <Field label={t('fields.owner')} htmlFor={`${formId}-owner`} hint={t('hints.owner')}>
                  <Select id={`${formId}-owner`} name="onboardingOwnerUserId" defaultValue="">
                    <option value="">{t('owner.me')}</option>
                    {owners.map((o) => (
                      <option key={o.userId} value={o.userId}>
                        {o.name}
                        {o.hint ? ` · ${o.hint}` : ''}
                      </option>
                    ))}
                  </Select>
                </Field>
              ) : null}
            </section>

            {!state.ok && <FormMessage state={state} />}
          </form>
        )}
      </Sheet>
    </>
  )
}
