'use client'

import { useActionState, useEffect, useState, useTransition, type ReactNode } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { KeyRound, Pencil, Plus, Upload, X } from 'lucide-react'
import { Button, Field, FormMessage, Input, Select, Sheet } from '@/components/ui'
import { pick } from '@/lib/i18n-text'
import { initialActionState, type ActionResult } from '@/lib/action'
import { countryName, SUPPLIER_COUNTRIES } from '@/app/console/suppliers/_components/flag'
import { mintBpnsAction, revokeStewardAction, saveMaterialAction, saveSiteAction } from '../actions'

export interface Option {
  id: string
  name: string
  nameZh: string | null
}

type FormAction = (prev: ActionResult, fd: FormData) => Promise<ActionResult>

/** Trigger + sheet + form wired to a server action; closes and toasts on success. */
function FormSheet({
  trigger,
  title,
  description,
  action,
  formId,
  submitLabel,
  children,
}: {
  trigger: (open: () => void) => ReactNode
  title: string
  description?: string
  action: FormAction
  formId: string
  submitLabel: string
  children: (state: ActionResult) => ReactNode
}) {
  const t = useTranslations('masterdata')
  const [open, setOpen] = useState(false)
  const [state, formAction, pending] = useActionState<ActionResult, FormData>(action, initialActionState)
  useEffect(() => {
    if (state.ok && state.message) {
      toast.success(state.message)
      setOpen(false)
    }
  }, [state])
  return (
    <>
      {trigger(() => setOpen(true))}
      <Sheet
        open={open}
        onOpenChange={setOpen}
        title={title}
        description={description}
        footer={
          <div className="flex w-full justify-end gap-2">
            <Button variant="ghost" type="button" onClick={() => setOpen(false)}>
              {t('actions.cancel')}
            </Button>
            <Button type="submit" form={formId} loading={pending}>
              {submitLabel}
            </Button>
          </div>
        }
      >
        <form id={formId} action={formAction} className="flex flex-col gap-4">
          {children(state)}
          {!state.ok && <FormMessage state={state} />}
        </form>
      </Sheet>
    </>
  )
}

function TriggerButton({ edit, label, onClick }: { edit: boolean; label: string; onClick: () => void }) {
  return edit ? (
    <Button variant="ghost" size="sm" onClick={onClick} aria-label={label} title={label}>
      <Pencil className="size-4" aria-hidden />
    </Button>
  ) : (
    <Button onClick={onClick}>
      <Plus className="size-4" aria-hidden />
      {label}
    </Button>
  )
}

const fe = (s: ActionResult, k: string) => (s.ok ? undefined : s.fieldErrors?.[k])

// ─── Site ────────────────────────────────────────────────────────────────────

export interface SiteValues {
  id: string
  name: string
  nameZh: string | null
  function: string
  city: string | null
  country: string
  cbamInstallationId: string | null
  partyId: string | null
  bpns: string | null
}

export function SiteSheet({
  site,
  functions,
  parties,
  ownPartyId = null,
}: {
  site?: SiteValues
  functions: readonly string[]
  parties: Option[]
  /** the producer's own party, if the tenant has one */
  ownPartyId?: string | null
}) {
  const t = useTranslations('masterdata')
  const locale = useLocale()
  const formId = site ? `site-${site.id}` : 'site-new'
  return (
    <FormSheet
      trigger={(open) => (
        <TriggerButton edit={Boolean(site)} label={site ? t('sites.edit') : t('sites.add')} onClick={open} />
      )}
      title={site ? t('sites.edit') : t('sites.add')}
      description={t('sites.sheetBody')}
      action={saveSiteAction}
      formId={formId}
      submitLabel={t('actions.save')}
    >
      {(s) => (
        <>
          <input type="hidden" name="id" value={site?.id ?? ''} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label={t('fields.name')} htmlFor={`${formId}-name`} required error={fe(s, 'name')}>
              <Input
                id={`${formId}-name`}
                name="name"
                defaultValue={site?.name}
                required
                minLength={2}
                maxLength={160}
              />
            </Field>
            <Field label={t('fields.nameZh')} htmlFor={`${formId}-namezh`}>
              <Input
                id={`${formId}-namezh`}
                name="nameZh"
                defaultValue={site?.nameZh ?? ''}
                maxLength={160}
                lang="zh-CN"
              />
            </Field>
          </div>
          <Field label={t('fields.function')} htmlFor={`${formId}-fn`} required error={fe(s, 'function')}>
            <Select id={`${formId}-fn`} name="function" defaultValue={site?.function ?? 'eaf_shop'} required>
              {functions.map((f) => (
                <option key={f} value={f}>
                  {t(`functions.${f}`)}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label={t('fields.city')} htmlFor={`${formId}-city`}>
              <Input id={`${formId}-city`} name="city" defaultValue={site?.city ?? ''} maxLength={120} />
            </Field>
            <Field label={t('fields.country')} htmlFor={`${formId}-country`} required>
              <Select id={`${formId}-country`} name="country" defaultValue={site?.country ?? 'CN'}>
                {SUPPLIER_COUNTRIES.map((c) => (
                  <option key={c} value={c}>
                    {countryName(c, locale)}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label={t('fields.party')} htmlFor={`${formId}-party`} hint={t('hints.party')}>
            <Select id={`${formId}-party`} name="partyId" defaultValue={site?.partyId ?? ownPartyId ?? ''}>
              <option value={ownPartyId ?? ''}>{t('sites.ownSite')}</option>
              {parties.map((p) => (
                <option key={p.id} value={p.id}>
                  {pick(locale, p.name, p.nameZh)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('fields.cbamInstallationId')} htmlFor={`${formId}-cbam`} hint={t('hints.cbam')}>
            <Input
              id={`${formId}-cbam`}
              name="cbamInstallationId"
              defaultValue={site?.cbamInstallationId ?? ''}
              maxLength={80}
              className="font-mono"
            />
          </Field>
          <Field label={t('fields.bpns')} htmlFor={`${formId}-bpns`} hint={t('hints.bpns')} error={fe(s, 'bpns')}>
            <Input
              id={`${formId}-bpns`}
              name="bpns"
              defaultValue={site?.bpns ?? ''}
              maxLength={16}
              placeholder="BPNS…"
              spellCheck={false}
              autoComplete="off"
              className="font-mono uppercase"
            />
          </Field>
        </>
      )}
    </FormSheet>
  )
}

export function MintBpnsButton({ siteId }: { siteId: string }) {
  const t = useTranslations('masterdata')
  const [pending, start] = useTransition()
  return (
    <Button
      variant="secondary"
      size="sm"
      loading={pending}
      onClick={() =>
        start(async () => {
          const res = await mintBpnsAction(siteId)
          if (res.ok) toast.success(res.message ?? '')
          else toast.error(res.error)
        })
      }
    >
      <KeyRound className="size-3.5" aria-hidden />
      {t('sites.mint')}
    </Button>
  )
}

// ─── Material ────────────────────────────────────────────────────────────────

export interface MaterialValues {
  id: string
  name: string
  nameZh: string | null
  category: string
  supplierPartyId: string | null
}

export function MaterialSheet({
  material,
  categories,
  suppliers,
}: {
  material?: MaterialValues
  categories: readonly string[]
  suppliers: Option[]
}) {
  const t = useTranslations('masterdata')
  const locale = useLocale()
  const formId = material ? `mat-${material.id}` : 'mat-new'
  return (
    <FormSheet
      trigger={(open) => (
        <TriggerButton
          edit={Boolean(material)}
          label={material ? t('materials.edit') : t('materials.add')}
          onClick={open}
        />
      )}
      title={material ? t('materials.edit') : t('materials.add')}
      description={t('materials.sheetBody')}
      action={saveMaterialAction}
      formId={formId}
      submitLabel={t('actions.save')}
    >
      {(s) => (
        <>
          <input type="hidden" name="id" value={material?.id ?? ''} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label={t('fields.name')} htmlFor={`${formId}-name`} required error={fe(s, 'name')}>
              <Input
                id={`${formId}-name`}
                name="name"
                defaultValue={material?.name}
                required
                minLength={2}
                maxLength={160}
              />
            </Field>
            <Field label={t('fields.nameZh')} htmlFor={`${formId}-namezh`}>
              <Input
                id={`${formId}-namezh`}
                name="nameZh"
                defaultValue={material?.nameZh ?? ''}
                maxLength={160}
                lang="zh-CN"
              />
            </Field>
          </div>
          <Field label={t('fields.category')} htmlFor={`${formId}-cat`} required>
            <Select id={`${formId}-cat`} name="category" defaultValue={material?.category ?? 'scrap'}>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {t(`categories.${c}`)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('fields.supplier')} htmlFor={`${formId}-sup`} hint={t('hints.supplier')}>
            <Select id={`${formId}-sup`} name="supplierPartyId" defaultValue={material?.supplierPartyId ?? ''}>
              <option value="">{t('materials.noSupplier')}</option>
              {suppliers.map((p) => (
                <option key={p.id} value={p.id}>
                  {pick(locale, p.name, p.nameZh)}
                </option>
              ))}
            </Select>
          </Field>
        </>
      )}
    </FormSheet>
  )
}

// ─── Certificate (console and portal) ───────────────────────────────────────

export interface CertSubjects {
  sites: Option[]
  products: Option[]
  parties: Option[]
}

export function CertificateSheet({
  action,
  kinds,
  subjects,
  fixedSubject,
}: {
  action: FormAction
  kinds: readonly string[]
  /** omit with fixedSubject for the supplier portal */
  subjects?: CertSubjects
  fixedSubject?: { type: 'party' | 'tenant'; id: string | null }
}) {
  const t = useTranslations('masterdata')
  const locale = useLocale()
  const [subjectType, setSubjectType] = useState<'tenant' | 'site' | 'product' | 'party'>(
    fixedSubject?.type ?? 'tenant',
  )
  const formId = 'cert-new'
  const subjectList =
    subjectType === 'site'
      ? subjects?.sites
      : subjectType === 'product'
        ? subjects?.products
        : subjectType === 'party'
          ? subjects?.parties
          : undefined
  return (
    <FormSheet
      trigger={(open) => (
        <Button onClick={open}>
          <Upload className="size-4" aria-hidden />
          {t('certificates.add')}
        </Button>
      )}
      title={t('certificates.add')}
      description={t('certificates.sheetBody')}
      action={action}
      formId={formId}
      submitLabel={t('certificates.save')}
    >
      {(s) => (
        <>
          {fixedSubject ? (
            <>
              <input type="hidden" name="subjectType" value={fixedSubject.type} />
              <input type="hidden" name="subjectId" value={fixedSubject.id ?? ''} />
            </>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label={t('fields.subjectType')} htmlFor="cert-st" required>
                <Select
                  id="cert-st"
                  name="subjectType"
                  value={subjectType}
                  onChange={(e) => setSubjectType(e.target.value as typeof subjectType)}
                >
                  {(['tenant', 'site', 'product', 'party'] as const).map((st) => (
                    <option key={st} value={st}>
                      {t(`subjects.${st}`)}
                    </option>
                  ))}
                </Select>
              </Field>
              {subjectType === 'tenant' ? (
                <input type="hidden" name="subjectId" value="" />
              ) : (
                <Field label={t('fields.subject')} htmlFor="cert-sid" required error={fe(s, 'subjectId')}>
                  <Select id="cert-sid" name="subjectId" required defaultValue="" key={subjectType}>
                    <option value="" disabled>
                      {t('certificates.pickSubject')}
                    </option>
                    {(subjectList ?? []).map((o) => (
                      <option key={o.id} value={o.id}>
                        {pick(locale, o.name, o.nameZh)}
                      </option>
                    ))}
                  </Select>
                </Field>
              )}
            </div>
          )}
          <Field label={t('fields.kind')} htmlFor="cert-kind" required>
            <Select id="cert-kind" name="kind" defaultValue={kinds[0]}>
              {kinds.map((k) => (
                <option key={k} value={k}>
                  {t(`kinds.${k}`)}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label={t('fields.reference')} htmlFor="cert-ref" required error={fe(s, 'reference')}>
              <Input id="cert-ref" name="reference" required maxLength={160} className="font-mono" />
            </Field>
            <Field label={t('fields.issuer')} htmlFor="cert-issuer">
              <Input id="cert-issuer" name="issuer" maxLength={160} placeholder={t('placeholders.issuer')} />
            </Field>
            <Field label={t('fields.validFrom')} htmlFor="cert-from">
              <Input id="cert-from" name="validFrom" type="date" />
            </Field>
            <Field label={t('fields.validUntil')} htmlFor="cert-until" error={fe(s, 'validUntil')}>
              <Input id="cert-until" name="validUntil" type="date" />
            </Field>
          </div>
          <Field label={t('fields.file')} htmlFor="cert-file" hint={t('hints.file')} error={fe(s, 'file')}>
            <Input
              id="cert-file"
              name="file"
              type="file"
              accept="application/pdf,image/png,image/jpeg"
              className="file:mr-3 file:rounded-md file:border-0 file:bg-surface-2 file:px-2.5 file:py-1 file:text-sm file:text-fg"
            />
          </Field>
        </>
      )}
    </FormSheet>
  )
}

// ─── Steward revoke ─────────────────────────────────────────────────────────

export function RevokeStewardButton({
  assignmentId,
  area,
  name,
}: {
  assignmentId: string
  area: string
  name: string
}) {
  const t = useTranslations('masterdata')
  const [pending, start] = useTransition()
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await revokeStewardAction(assignmentId, area)
          if (res.ok) toast.success(res.message ?? '')
          else toast.error(res.error)
        })
      }
      className="grid size-6 place-items-center rounded-md text-subtle transition-colors hover:bg-surface-2 hover:text-danger disabled:opacity-50"
      aria-label={t('stewards.revoke', { name })}
      title={t('stewards.revoke', { name })}
    >
      <X className="size-3.5" aria-hidden />
    </button>
  )
}
