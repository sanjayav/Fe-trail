'use client'

import { ArrowRight, Check, ChevronDown, Eye, EyeOff, KeyRound, ShieldCheck } from 'lucide-react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useActionState, useRef, useState } from 'react'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Checkbox, Field, FormMessage, Input } from '@/components/ui/form'
import { initialActionState } from '@/lib/action'
import { cn } from '@/lib/cn'
import { signInAction } from '@/server/auth/actions'
import { DEMO_ACCOUNTS, DEMO_GROUPS, DEMO_PASSWORD } from './demo-accounts'

export function LoginForm({ showDemo, next, notice }: { showDemo: boolean; next?: string; notice?: string }) {
  const t = useTranslations('auth.login')
  const [state, formAction, pending] = useActionState(signInAction, initialActionState)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [reveal, setReveal] = useState(false)
  const [filled, setFilled] = useState<string | null>(null)
  const submitRef = useRef<HTMLButtonElement>(null)

  const fieldErrors = !state.ok ? state.fieldErrors : undefined

  const fill = (key: string, value: string) => {
    setEmail(value)
    setPassword(DEMO_PASSWORD)
    setFilled(key)
    requestAnimationFrame(() => submitRef.current?.focus())
  }

  return (
    <div className="flex flex-col gap-8">
      <form action={formAction} className="flex flex-col gap-5" noValidate={false}>
        {notice && state.ok ? (
          <p
            role="alert"
            className="rounded-control border border-warning/30 bg-warning-soft px-3 py-2 text-caption text-fg"
          >
            {notice}
          </p>
        ) : null}
        <FormMessage state={state} />
        {next ? <input type="hidden" name="next" value={next} /> : null}
        <Field label={t('email')} htmlFor="email" error={fieldErrors?.email}>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            inputMode="email"
            required
            placeholder={t('emailPlaceholder')}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value)
              setFilled(null)
            }}
            aria-invalid={fieldErrors?.email ? true : undefined}
            className="h-10"
          />
        </Field>
        <Field label={t('password')} htmlFor="password" error={fieldErrors?.password}>
          <div className="relative">
            <Input
              id="password"
              name="password"
              type={reveal ? 'text' : 'password'}
              autoComplete="current-password"
              required
              placeholder={t('passwordPlaceholder')}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value)
                setFilled(null)
              }}
              aria-invalid={fieldErrors?.password ? true : undefined}
              className="h-10 pr-10"
            />
            <button
              type="button"
              onClick={() => setReveal((r) => !r)}
              aria-label={reveal ? t('hidePassword') : t('showPassword')}
              aria-pressed={reveal}
              className="absolute top-1/2 right-1.5 grid size-7 -translate-y-1/2 place-items-center rounded-[6px] text-subtle transition-colors hover:bg-surface-2 hover:text-fg"
            >
              {reveal ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
            </button>
          </div>
        </Field>
        <Checkbox id="remember" name="remember" value="1" defaultChecked label={t('remember')} />
        <Button ref={submitRef} type="submit" size="lg" loading={pending} className="mt-1 w-full">
          {pending ? t('submitting') : t('submit')}
          {!pending ? <ArrowRight aria-hidden /> : null}
        </Button>
        <p className="flex items-center justify-center gap-1.5 text-label text-subtle">
          <ShieldCheck className="size-3.5" aria-hidden />
          {t('mfaSoon')}
        </p>
      </form>

      {showDemo ? <DemoAccounts filled={filled} onFill={fill} /> : null}

      <div className="flex flex-col items-center gap-1.5 text-center text-caption text-muted">
        <p>
          {t('signupPrompt')}{' '}
          <Link href="/signup" className="font-medium text-accent underline-offset-4 hover:underline">
            {t('signupLink')} →
          </Link>
        </p>
        <p className="text-label text-subtle">
          {t('noAccount')}{' '}
          <Link href="/trial" className="font-medium text-muted underline-offset-4 hover:text-fg hover:underline">
            {t('requestAccess')}
          </Link>
        </p>
      </div>
    </div>
  )
}

function DemoAccounts({ filled, onFill }: { filled: string | null; onFill: (key: string, email: string) => void }) {
  const t = useTranslations('auth.demo')
  const tc = useTranslations('common.actions')
  const [copied, setCopied] = useState(false)

  const copyPassword = async () => {
    try {
      await navigator.clipboard.writeText(DEMO_PASSWORD)
      setCopied(true)
      setTimeout(() => setCopied(false), 1400)
    } catch {
      /* clipboard unavailable */
    }
  }

  return (
    <details className="group rounded-card border border-border bg-surface shadow-sm open:shadow-md [&_summary::-webkit-details-marker]:hidden">
      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-card px-4 py-3 outline-none select-none focus-visible:outline-2 focus-visible:outline-ring">
        <span className="grid size-8 place-items-center rounded-control bg-accent-soft text-accent">
          <KeyRound className="size-4" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-medium text-fg">{t('title')}</span>
          <span className="block truncate text-label text-subtle">{t('description')}</span>
        </span>
        <span className="rounded-full border border-border bg-surface-2 px-2 text-label text-muted tabular-nums">
          {DEMO_ACCOUNTS.length}
        </span>
        <ChevronDown
          className="size-4 text-subtle transition-transform duration-200 group-open:rotate-180"
          aria-hidden
        />
      </summary>

      <div className="border-t border-border">
        <div className="flex items-center justify-between gap-3 bg-surface-2/60 px-4 py-2.5">
          <span className="text-label text-subtle">{t('sharedPassword')}</span>
          <button
            type="button"
            onClick={copyPassword}
            className="inline-flex items-center gap-1.5 rounded-[6px] px-1.5 py-0.5 font-mono text-[12px] text-fg transition-colors hover:bg-surface"
            aria-label={`${tc('copy')} ${t('sharedPassword')}`}
          >
            {DEMO_PASSWORD}
            {copied ? <Check className="size-3 text-success" aria-hidden /> : null}
          </button>
        </div>
        <div className="max-h-[340px] overflow-y-auto px-2 py-2">
          {DEMO_GROUPS.map((group) => {
            const accounts = DEMO_ACCOUNTS.filter((a) => a.group === group)
            return (
              <div key={group} className="py-1">
                <p className="px-2 pt-1.5 pb-1 eyebrow !text-[11px]">{t(`groups.${group}`)}</p>
                <ul>
                  {accounts.map((a) => {
                    const isFilled = filled === a.key
                    return (
                      <li key={a.key}>
                        <button
                          type="button"
                          onClick={() => onFill(a.key, a.email)}
                          aria-pressed={isFilled}
                          className={cn(
                            'group/row flex w-full items-center gap-3 rounded-control px-2 py-1.5 text-left transition-colors',
                            isFilled ? 'bg-accent-soft' : 'hover:bg-surface-2',
                          )}
                        >
                          <Avatar name={a.email.split('@')[0] ?? a.email} size="sm" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] text-fg">{t(`accounts.${a.key}`)}</span>
                            <span className="block truncate font-mono text-[11.5px] text-subtle">{a.email}</span>
                          </span>
                          <span
                            className={cn(
                              'inline-flex h-6 shrink-0 items-center gap-1 rounded-full border px-2 text-label font-medium transition-colors',
                              isFilled
                                ? 'border-accent/30 bg-surface text-accent'
                                : 'border-border bg-surface text-muted group-hover/row:border-strong group-hover/row:text-fg',
                            )}
                          >
                            {isFilled ? <Check className="size-3" aria-hidden /> : null}
                            {isFilled ? t('filled') : t('use')}
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )
          })}
        </div>
      </div>
    </details>
  )
}
