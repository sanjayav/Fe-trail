'use client'

import { useActionState, useEffect, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { Flame, Plus } from 'lucide-react'
import { Button, Field, FormMessage, Input, Select, Sheet, SubmitButton } from '@/components/ui'
import { initialActionState, type ActionResult } from '@/lib/action'
import { recordHeatAction } from '../actions'

export interface HeatFormOptions {
  products: { id: string; name: string; nameZh: string | null }[]
  sites: { id: string; name: string; nameZh: string | null; function: string }[]
}

function pad(n: number) {
  return String(n).padStart(2, '0')
}

export function RecordHeatButton({ options, suggestedCode }: { options: HeatFormOptions; suggestedCode: string }) {
  const t = useTranslations('production')
  const locale = useLocale()
  const L = (en: string, zh: string | null) => (locale === 'zh-CN' && zh ? zh : en)
  const [open, setOpen] = useState(false)
  const [state, action] = useActionState<ActionResult, FormData>(recordHeatAction, initialActionState)
  const fe = state.ok ? undefined : state.fieldErrors
  const [code, setCode] = useState(suggestedCode)
  const [slabs, setSlabs] = useState(2)
  const [coils, setCoils] = useState(1)
  const today = new Date()
  const todayStr = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`

  useEffect(() => {
    if (state.ok && state.message) {
      toast.success(state.message)
      setOpen(false)
    }
  }, [state])

  const c = code.trim().toUpperCase() || 'H…'
  const preview: string[] = []
  let coilNo = 1
  for (let s = 1; s <= Math.min(slabs, 3); s++) {
    preview.push(`${c}-S${pad(s)}`)
    for (let k = 0; k < Math.min(coils, 2); k++) preview.push(`  └ ${c}-C${pad(coilNo++)}`)
  }

  return (
    <>
      <Button onClick={() => setOpen(true)} disabled={options.products.length === 0}>
        <Plus aria-hidden />
        {t('record.button')}
      </Button>
      <Sheet open={open} onOpenChange={setOpen} title={t('record.title')} description={t('record.description')}>
        <form action={action} className="flex flex-col gap-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field
              label={t('fields.heatCode')}
              htmlFor="heat-code"
              required
              error={fe?.code}
              hint={t('record.codeHint')}
            >
              <Input
                id="heat-code"
                name="code"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                required
                autoComplete="off"
                spellCheck={false}
                className="font-mono"
              />
            </Field>
            <Field label={t('fields.producedAt')} htmlFor="heat-date" required error={fe?.producedAt}>
              <Input
                id="heat-date"
                name="producedAt"
                type="date"
                defaultValue={todayStr}
                required
                className="tabular-nums"
              />
            </Field>
          </div>
          <Field label={t('fields.product')} htmlFor="heat-product" required error={fe?.productId}>
            <Select id="heat-product" name="productId" defaultValue={options.products[0]?.id}>
              {options.products.map((p) => (
                <option key={p.id} value={p.id}>
                  {L(p.name, p.nameZh)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('fields.site')} htmlFor="heat-site" error={fe?.siteId} hint={t('record.siteHint')}>
            <Select id="heat-site" name="siteId" defaultValue={options.sites[0]?.id ?? ''}>
              <option value="">{t('record.noSite')}</option>
              {options.sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {L(s.name, s.nameZh)}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-3 gap-4">
            <Field label={t('fields.tonnage')} htmlFor="heat-t" required error={fe?.quantityT}>
              <div className="relative">
                <Input
                  id="heat-t"
                  name="quantityT"
                  type="number"
                  step="0.1"
                  min="0.1"
                  defaultValue="120"
                  required
                  className="pr-8 tabular-nums"
                />
                <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-caption text-subtle">
                  t
                </span>
              </div>
            </Field>
            <Field label={t('fields.slabs')} htmlFor="heat-slabs" error={fe?.slabs}>
              <Input
                id="heat-slabs"
                name="slabs"
                type="number"
                min={0}
                max={20}
                value={slabs}
                onChange={(e) => setSlabs(Math.max(0, Math.min(20, Number(e.target.value) || 0)))}
                className="tabular-nums"
              />
            </Field>
            <Field label={t('fields.coilsPerSlab')} htmlFor="heat-coils" error={fe?.coilsPerSlab}>
              <Input
                id="heat-coils"
                name="coilsPerSlab"
                type="number"
                min={0}
                max={10}
                value={coils}
                onChange={(e) => setCoils(Math.max(0, Math.min(10, Number(e.target.value) || 0)))}
                className="tabular-nums"
              />
            </Field>
          </div>
          <div className="rounded-card border border-border bg-surface-2 p-4">
            <p className="mb-2 flex items-center gap-1.5 text-caption font-medium text-fg">
              <Flame className="size-3.5 text-subtle" aria-hidden />
              {t('record.preview', { slabs, coils: slabs * coils })}
            </p>
            <pre className="font-mono text-[12px] leading-5 whitespace-pre text-muted">
              {c}
              {'\n'}
              {preview.map((p) => `  ${p}`).join('\n')}
              {slabs > 3 ? '\n  …' : ''}
            </pre>
          </div>
          <FormMessage state={state.ok ? null : state} />
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              {t('cancel')}
            </Button>
            <SubmitButton pendingLabel={t('record.saving')}>{t('record.submit')}</SubmitButton>
          </div>
        </form>
      </Sheet>
    </>
  )
}
