'use client'

import { useActionState, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { CircleAlert, CircleCheck, ImageUp, Lock, Mail, Moon, ShieldCheck, Sun, Trash2 } from 'lucide-react'
import { Badge, Button, Card, Checkbox, Field, FormMessage, Input, SubmitButton } from '@/components/ui'
import { cn } from '@/lib/cn'
import type { ActionResult } from '@/lib/action'
import type { BrandPreset } from '@/server/db/schema'
import { saveBrandAction, type BrandSaveResult } from './actions'
import { AA_TEXT, SWATCHES, deriveBrand, normaliseHex, suggestDarker } from './_lib/contrast'
import { LOGO_MAX_BYTES, isAllowedLogoType } from './_lib/logo'

export interface PreviewCopy {
  overline: string
  verified: string
  issuedBy: string
  version: string
  productFallback: string
  sectionTitle: string
  rowPcf: string
  rowClass: string
  rowMethod: string
  cta: string
  link: string
  contact: string
  headerCredit: string
  footerCredit: string
}

export interface BrandDesignerProps {
  canManage: boolean
  initial: {
    accent: string
    preset: BrandPreset
    tagline: string
    taglineZh: string
    contactEmail: string
    showPlatformCredit: boolean
    logoFileId: string | null
    logoDarkFileId: string | null
  }
  tenant: { name: string; nameZh: string | null }
  product: { name: string; nameZh: string | null; grade: string } | null
  copy: { en: PreviewCopy; 'zh-CN': PreviewCopy }
  uiLocale: 'en' | 'zh-CN'
}

const PRESETS: BrandPreset[] = ['editorial', 'industrial', 'technical']
const initialSave: ActionResult<BrandSaveResult> = { ok: true }

type LogoSlot = { fileId: string | null; objectUrl: string | null; remove: boolean }

function logoSrc(slot: LogoSlot): string | null {
  if (slot.objectUrl) return slot.objectUrl
  if (slot.remove || !slot.fileId) return null
  return `/api/brand-asset/${slot.fileId}`
}

export function BrandDesigner({ canManage, initial, tenant, product, copy, uiLocale }: BrandDesignerProps) {
  const t = useTranslations('brand')
  const [state, action] = useActionState(saveBrandAction, initialSave)

  const [accentInput, setAccentInput] = useState(initial.accent)
  const accent = normaliseHex(accentInput) ?? initial.accent
  const [preset, setPreset] = useState<BrandPreset>(initial.preset)
  const [tagline, setTagline] = useState(initial.tagline)
  const [taglineZh, setTaglineZh] = useState(initial.taglineZh)
  const [contactEmail, setContactEmail] = useState(initial.contactEmail)
  const [showCredit, setShowCredit] = useState(initial.showPlatformCredit)
  const [light, setLight] = useState<LogoSlot>({ fileId: initial.logoFileId, objectUrl: null, remove: false })
  const [dark, setDark] = useState<LogoSlot>({ fileId: initial.logoDarkFileId, objectUrl: null, remove: false })
  const [lang, setLang] = useState<'en' | 'zh-CN'>(uiLocale)
  const [theme, setTheme] = useState<'light' | 'dark'>('light')
  const lightInput = useRef<HTMLInputElement>(null)
  const darkInput = useRef<HTMLInputElement>(null)

  const derived = deriveBrand(accent)
  const suggestion = derived.passes ? null : suggestDarker(accent)

  useEffect(() => {
    if (state.ok && state.data) {
      toast.success(state.message ?? t('saved'))
      const saved = state.data
      setLight((s) => {
        if (s.objectUrl) URL.revokeObjectURL(s.objectUrl)
        return { fileId: saved.logoFileId, objectUrl: null, remove: false }
      })
      setDark((s) => {
        if (s.objectUrl) URL.revokeObjectURL(s.objectUrl)
        return { fileId: saved.logoDarkFileId, objectUrl: null, remove: false }
      })
      if (lightInput.current) lightInput.current.value = ''
      if (darkInput.current) darkInput.current.value = ''
    }
  }, [state, t])

  const pickFile = (which: 'light' | 'dark', file: File | undefined) => {
    const set = which === 'light' ? setLight : setDark
    if (file && (!isAllowedLogoType(file.type) || file.size > LOGO_MAX_BYTES)) {
      toast.error(t(isAllowedLogoType(file.type) ? 'errors.logo.size' : 'errors.logo.type'))
      const ref = which === 'light' ? lightInput : darkInput
      if (ref.current) ref.current.value = ''
      return
    }
    set((s) => {
      if (s.objectUrl) URL.revokeObjectURL(s.objectUrl)
      return { ...s, objectUrl: file ? URL.createObjectURL(file) : null, remove: false }
    })
  }
  const removeLogo = (which: 'light' | 'dark') => {
    const set = which === 'light' ? setLight : setDark
    const ref = which === 'light' ? lightInput : darkInput
    if (ref.current) ref.current.value = ''
    set((s) => {
      if (s.objectUrl) URL.revokeObjectURL(s.objectUrl)
      return { ...s, objectUrl: null, remove: true }
    })
  }

  const fe = state.ok ? undefined : state.fieldErrors

  return (
    <form action={action} className="grid grid-cols-1 gap-6 xl:grid-cols-[400px_minmax(0,1fr)]">
      {/* ── Controls ─────────────────────────────────────────────── */}
      <div className="flex flex-col gap-6">
        {!canManage && (
          <p className="flex items-center gap-2 rounded-md border border-border bg-surface-2 px-3 py-2 text-sm text-muted">
            <Lock className="size-4 shrink-0" aria-hidden />
            {t('readOnly')}
          </p>
        )}
        <fieldset disabled={!canManage} className="flex flex-col gap-6">
          <Card title={t('logo.title')} description={t('logo.description')}>
            <input type="hidden" name="removeLogo" value={light.remove ? '1' : ''} />
            <input type="hidden" name="removeLogoDark" value={dark.remove ? '1' : ''} />
            <div className="grid grid-cols-2 gap-3">
              {(['light', 'dark'] as const).map((which) => {
                const slot = which === 'light' ? light : dark
                const src = logoSrc(slot)
                const ref = which === 'light' ? lightInput : darkInput
                const inputId = `brand-logo-${which}`
                return (
                  <div key={which} className="flex flex-col gap-2">
                    <label htmlFor={inputId} className="text-xs font-medium text-muted">
                      {t(`logo.${which}`)}
                    </label>
                    <label
                      htmlFor={inputId}
                      className={cn(
                        'flex h-24 cursor-pointer items-center justify-center rounded-md border border-dashed border-strong p-3 transition-colors hover:border-fg/40',
                        which === 'dark' ? 'bg-fg' : 'bg-surface-2',
                      )}
                    >
                      {src ? (
                        // eslint-disable-next-line @next/next/no-img-element -- tenant upload or local blob preview
                        <img
                          src={src}
                          alt={t('logo.alt', { which: t(`logo.${which}`) })}
                          className="max-h-full max-w-full object-contain"
                        />
                      ) : (
                        <span
                          className={cn(
                            'flex flex-col items-center gap-1 text-xs',
                            which === 'dark' ? 'text-surface/70' : 'text-muted',
                          )}
                        >
                          <ImageUp className="size-5" aria-hidden />
                          {t('logo.choose')}
                        </span>
                      )}
                    </label>
                    <input
                      ref={ref}
                      id={inputId}
                      name={which === 'light' ? 'logo' : 'logoDark'}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      className="sr-only"
                      onChange={(e) => pickFile(which, e.target.files?.[0])}
                    />
                    {src && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="self-start"
                        onClick={() => removeLogo(which)}
                      >
                        <Trash2 className="size-3.5" aria-hidden />
                        {t('logo.remove')}
                      </Button>
                    )}
                    {fe?.[which === 'light' ? 'logo' : 'logoDark'] && (
                      <p className="text-xs text-danger">{fe[which === 'light' ? 'logo' : 'logoDark']}</p>
                    )}
                  </div>
                )
              })}
            </div>
            <p className="mt-3 text-xs text-muted">{t('logo.hint')}</p>
          </Card>

          <Card title={t('accent.title')} description={t('accent.description')}>
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-8 gap-2" role="radiogroup" aria-label={t('accent.swatches')}>
                {SWATCHES.map((s) => {
                  const selected = accent === s.hex
                  return (
                    <button
                      key={s.key}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      aria-label={t(`swatches.${s.key}`)}
                      title={`${t(`swatches.${s.key}`)} · ${s.hex}`}
                      onClick={() => setAccentInput(s.hex)}
                      style={{ backgroundColor: s.hex }}
                      className={cn(
                        'aspect-square w-full rounded-md ring-offset-2 ring-offset-surface transition-shadow focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none',
                        selected && 'ring-2 ring-fg',
                      )}
                    />
                  )
                })}
              </div>
              <div className="flex items-end gap-3">
                <Field label={t('accent.custom')} htmlFor="brand-accent" error={fe?.accent}>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      aria-label={t('accent.picker')}
                      value={accent.toLowerCase()}
                      onChange={(e) => setAccentInput(e.target.value.toUpperCase())}
                      className="h-9 w-11 cursor-pointer rounded-md border border-border bg-surface p-1"
                    />
                    <Input
                      id="brand-accent"
                      name="accent"
                      value={accentInput}
                      onChange={(e) => setAccentInput(e.target.value)}
                      maxLength={7}
                      spellCheck={false}
                      autoComplete="off"
                      className="w-28 font-mono uppercase"
                    />
                  </div>
                </Field>
              </div>

              <div
                className={cn(
                  'flex flex-col gap-2 rounded-md border px-3 py-2.5',
                  derived.passes ? 'border-border bg-surface-2' : 'border-warning/40 bg-warning-soft',
                )}
                aria-live="polite"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm">
                    {t('contrast.label')} <span className="font-medium tabular-nums">{derived.ratio.toFixed(2)}:1</span>
                  </span>
                  {derived.passes ? (
                    <Badge tone="success">
                      <CircleCheck className="size-3.5" aria-hidden />
                      {t('contrast.pass', { min: AA_TEXT })}
                    </Badge>
                  ) : (
                    <Badge tone="danger">
                      <CircleAlert className="size-3.5" aria-hidden />
                      {t('contrast.failBadge', { min: AA_TEXT })}
                    </Badge>
                  )}
                </div>
                {!derived.passes && suggestion && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-muted">{t('contrast.warning')}</p>
                    <Button type="button" size="sm" variant="secondary" onClick={() => setAccentInput(suggestion)}>
                      <span aria-hidden className="size-3.5 rounded-sm" style={{ backgroundColor: suggestion }} />
                      {t('contrast.useSuggestion', { hex: suggestion })}
                    </Button>
                  </div>
                )}
              </div>
            </div>
          </Card>

          <Card title={t('preset.title')} description={t('preset.description')}>
            <input type="hidden" name="preset" value={preset} />
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={t('preset.title')}>
              {PRESETS.map((p) => (
                <button
                  key={p}
                  type="button"
                  role="radio"
                  aria-checked={preset === p}
                  onClick={() => setPreset(p)}
                  className={cn(
                    'flex flex-col items-start gap-1.5 rounded-md border px-3 py-2.5 text-left transition-colors',
                    preset === p ? 'border-accent bg-accent-soft' : 'border-border hover:bg-surface-2',
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      'text-xl leading-none',
                      p === 'editorial' && 'font-serif font-light',
                      p === 'industrial' && 'font-sans font-semibold tracking-[-0.03em]',
                      p === 'technical' && 'font-mono text-base font-medium',
                    )}
                  >
                    Aa
                  </span>
                  <span className="text-xs font-medium">{t(`preset.${p}`)}</span>
                  <span className="text-[11px] leading-snug text-muted">{t(`preset.${p}Hint`)}</span>
                </button>
              ))}
            </div>
          </Card>

          <Card title={t('content.title')} description={t('content.description')}>
            <div className="flex flex-col gap-4">
              <Field label={t('content.tagline')} htmlFor="brand-tagline" error={fe?.tagline}>
                <Input
                  id="brand-tagline"
                  name="tagline"
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  maxLength={120}
                />
              </Field>
              <Field label={t('content.taglineZh')} htmlFor="brand-tagline-zh" error={fe?.taglineZh}>
                <Input
                  id="brand-tagline-zh"
                  name="taglineZh"
                  lang="zh-CN"
                  value={taglineZh}
                  onChange={(e) => setTaglineZh(e.target.value)}
                  maxLength={60}
                />
              </Field>
              <Field
                label={t('content.contactEmail')}
                htmlFor="brand-contact"
                hint={t('content.contactHint')}
                error={fe?.contactEmail}
              >
                <Input
                  id="brand-contact"
                  name="contactEmail"
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  autoComplete="off"
                />
              </Field>
              <div className="flex flex-col gap-1.5 border-t border-border pt-4">
                <Checkbox
                  id="brand-credit"
                  name="showPlatformCredit"
                  checked={showCredit}
                  onChange={(e) => setShowCredit(e.currentTarget.checked)}
                  label={t('content.credit')}
                  description={t('content.creditHint')}
                />
                {!showCredit && <p className="ml-7 text-xs text-muted">{t('content.creditOffNote')}</p>}
              </div>
            </div>
          </Card>
        </fieldset>

        {canManage && (
          <div className="flex flex-col gap-3">
            {!state.ok && <FormMessage state={state} />}
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-muted">{t('saveNote')}</p>
              <SubmitButton disabled={!derived.passes || !normaliseHex(accentInput)}>{t('save')}</SubmitButton>
            </div>
          </div>
        )}
      </div>

      {/* ── Live preview ─────────────────────────────────────────── */}
      <div className="flex flex-col gap-3 xl:sticky xl:top-6 xl:self-start">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-medium">{t('preview.title')}</h2>
            <Badge tone="neutral">{t('preview.live')}</Badge>
          </div>
          <div className="flex items-center gap-2">
            <Segmented
              label={t('preview.language')}
              value={lang}
              onChange={setLang}
              items={[
                { value: 'en', label: 'EN' },
                { value: 'zh-CN', label: '中文' },
              ]}
            />
            <Segmented
              label={t('preview.theme')}
              value={theme}
              onChange={setTheme}
              items={[
                { value: 'light', label: <Sun className="size-3.5" aria-label={t('preview.light')} /> },
                { value: 'dark', label: <Moon className="size-3.5" aria-label={t('preview.dark')} /> },
              ]}
            />
          </div>
        </div>
        <PassportPreview
          copy={copy[lang]}
          lang={lang}
          theme={theme}
          preset={preset}
          brand={derived}
          logo={theme === 'dark' ? (logoSrc(dark) ?? logoSrc(light)) : logoSrc(light)}
          tenantName={lang === 'zh-CN' && tenant.nameZh ? tenant.nameZh : tenant.name}
          tagline={lang === 'zh-CN' ? taglineZh || tagline : tagline || taglineZh}
          contactEmail={contactEmail}
          showCredit={showCredit}
          product={product}
        />
        <p className="text-xs text-muted">{t('preview.note')}</p>
      </div>
    </form>
  )
}

function Segmented<V extends string>({
  label,
  value,
  onChange,
  items,
}: {
  label: string
  value: V
  onChange: (v: V) => void
  items: { value: V; label: ReactNode }[]
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex rounded-md border border-border bg-surface-2 p-0.5"
    >
      {items.map((it) => (
        <button
          key={it.value}
          type="button"
          role="radio"
          aria-checked={value === it.value}
          onClick={() => onChange(it.value)}
          className={cn(
            'flex h-6 min-w-8 items-center justify-center rounded px-2 text-xs font-medium transition-colors',
            value === it.value ? 'bg-surface text-fg shadow-sm' : 'text-muted hover:text-fg',
          )}
        >
          {it.label}
        </button>
      ))}
    </div>
  )
}

function PassportPreview({
  copy,
  lang,
  theme,
  preset,
  brand,
  logo,
  tenantName,
  tagline,
  contactEmail,
  showCredit,
  product,
}: {
  copy: PreviewCopy
  lang: 'en' | 'zh-CN'
  theme: 'light' | 'dark'
  preset: BrandPreset
  brand: ReturnType<typeof deriveBrand>
  logo: string | null
  tenantName: string
  tagline: string
  contactEmail: string
  showCredit: boolean
  product: BrandDesignerProps['product']
}) {
  const style = {
    '--brand': brand.brand,
    '--brand-ink': theme === 'dark' ? brand.brand : brand.brandInk,
    '--on-brand': brand.onBrand,
  } as CSSProperties
  const productTitle = product
    ? lang === 'zh-CN' && product.nameZh
      ? product.nameZh
      : product.name
    : copy.productFallback
  const initials = tenantName
    .trim()
    .slice(0, lang === 'zh-CN' ? 1 : 2)
    .toUpperCase()

  const titleClass = cn(
    preset === 'editorial' && 'font-serif text-[30px] leading-[1.05] font-light tracking-[-0.025em]',
    preset === 'industrial' && 'font-sans text-[28px] leading-[1.05] font-semibold tracking-[-0.03em]',
    preset === 'technical' && 'font-sans text-2xl leading-tight font-medium tracking-[-0.01em]',
    lang === 'zh-CN' && 'tracking-normal',
  )
  const sectionHeadClass = cn(
    preset === 'editorial' && 'font-serif text-lg font-normal',
    preset === 'industrial' && 'text-base font-semibold tracking-[-0.01em]',
    preset === 'technical' && 'font-mono text-xs font-medium tracking-wider uppercase',
  )
  const density = preset === 'technical' ? 'gap-2 py-1.5' : preset === 'industrial' ? 'gap-2.5 py-2' : 'gap-3 py-2.5'

  return (
    <div
      lang={lang}
      data-theme={theme}
      className="overflow-hidden rounded-lg border border-border shadow-sm"
      style={style}
    >
      {/* browser chrome */}
      <div className="flex items-center gap-2 border-b border-border bg-surface-2 px-3 py-2">
        <span aria-hidden className="flex gap-1">
          <span className="size-2 rounded-full bg-strong" />
          <span className="size-2 rounded-full bg-strong" />
          <span className="size-2 rounded-full bg-strong" />
        </span>
        <span className="mx-auto truncate rounded bg-surface px-3 py-0.5 font-mono text-[11px] text-muted">/p/…</span>
      </div>

      <div className="bg-canvas text-fg">
        {/* tenant header band */}
        <div className="h-1 bg-[var(--brand)]" />
        <header className="flex items-center justify-between gap-4 border-b border-border bg-surface px-6 py-4">
          <div className="flex min-w-0 items-center gap-3">
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element -- tenant upload or local blob preview
              <img src={logo} alt="" className="h-8 max-w-40 object-contain" />
            ) : (
              <span
                aria-hidden
                className="flex size-8 items-center justify-center rounded-md bg-[var(--brand)] text-sm font-semibold text-[var(--on-brand)]"
              >
                {initials}
              </span>
            )}
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-sm font-semibold">{tenantName}</span>
              {tagline && <span className="truncate text-xs text-muted">{tagline}</span>}
            </div>
          </div>
          {showCredit && (
            <span className="hidden shrink-0 rounded-full border border-border px-2 py-0.5 text-[10px] text-muted sm:inline">
              {copy.headerCredit}
            </span>
          )}
        </header>

        <div className="flex flex-col gap-5 px-6 py-6">
          {/* title */}
          <div className="flex flex-col gap-2">
            <span
              className={cn(
                'text-[11px] font-medium text-[var(--brand-ink)]',
                preset === 'technical'
                  ? 'font-mono tracking-wider uppercase'
                  : lang === 'en' && 'tracking-wide uppercase',
              )}
            >
              {copy.overline}
              {product && (
                <>
                  {' '}
                  · <span className="font-mono normal-case">{product.grade}</span>
                </>
              )}
            </span>
            <h3 className={titleClass}>{productTitle}</h3>
          </div>

          {/* trust strip */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-md border border-border bg-surface px-3 py-2 text-xs">
            <span className="flex items-center gap-1.5 font-medium text-success">
              <ShieldCheck className="size-4" aria-hidden />
              {copy.verified}
            </span>
            <span className="text-muted">{copy.issuedBy.replace('{issuer}', tenantName)}</span>
            <span className="text-muted">{copy.version}</span>
          </div>

          {/* section card */}
          <section className="rounded-lg border border-border bg-surface">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <h4 className={sectionHeadClass}>{copy.sectionTitle}</h4>
              <span aria-hidden className="h-1.5 w-10 rounded-full bg-[var(--brand)]" />
            </div>
            <dl className="flex flex-col px-4 py-1">
              {[copy.rowPcf, copy.rowClass, copy.rowMethod].map((row, i) => (
                <div
                  key={row}
                  className={cn('flex items-center justify-between border-b border-border last:border-0', density)}
                >
                  <dt className="text-sm text-muted">{row}</dt>
                  <dd
                    aria-hidden
                    className={cn('h-3 rounded-sm bg-surface-2', i === 0 ? 'w-24' : i === 1 ? 'w-10' : 'w-32')}
                  />
                </div>
              ))}
            </dl>
            <div className="flex flex-wrap items-center gap-3 px-4 pt-2 pb-4">
              <span className="inline-flex h-8 items-center rounded-md bg-[var(--brand)] px-3 text-xs font-medium text-[var(--on-brand)]">
                {copy.cta}
              </span>
              <span className="text-xs font-medium text-[var(--brand-ink)] underline underline-offset-2">
                {copy.link}
              </span>
            </div>
          </section>

          {contactEmail && (
            <p className="flex items-center gap-1.5 text-xs text-muted">
              <Mail className="size-3.5" aria-hidden />
              {copy.contact}: <span className="text-[var(--brand-ink)]">{contactEmail}</span>
            </p>
          )}
        </div>

        <footer className="border-t border-border px-6 py-3 text-[10px] text-muted">{copy.footerCredit}</footer>
      </div>
    </div>
  )
}
