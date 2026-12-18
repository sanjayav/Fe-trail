'use client'

import { useMemo, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Check, Lock } from 'lucide-react'
import { Field, Select } from '@/components/ui'
import { cn } from '@/lib/cn'
import type { RoleKey, ScopeType } from '@/server/db/schema'
import { grantKey, type Grantable, type PickerOptions, type PickerRole } from './types'

export interface RoleScopeFieldsProps {
  roles: PickerRole[]
  options: PickerOptions
  grantable: Grantable
  /** For external members a party-scoped role is always granted on their own party. */
  fixedPartyId: string | null
  /** Prefix for element ids, so two pickers can live on one page. */
  idPrefix: string
}

/** Role picker + scope picker driven by the role's allowed scopes. Emits hidden role / scopeType / scopeId inputs. */
export function RoleScopeFields({ roles, options, grantable, fixedPartyId, idPrefix }: RoleScopeFieldsProps) {
  const t = useTranslations('team')
  const keySet = useMemo(() => new Set(grantable.keys), [grantable.keys])

  const allowed = (role: RoleKey, type: ScopeType, id: string | null) =>
    grantable.all || keySet.has(grantKey(role, type, id))
  const roleAllowed = (r: PickerRole) => grantable.all || grantable.keys.some((k) => k.startsWith(`${r.key}|`))

  const targetsFor = (role: RoleKey, type: ScopeType): { id: string | null; label: string; group?: string }[] => {
    switch (type) {
      case 'org':
        return [{ id: null, label: t('scopeTypes.org') }]
      case 'product':
        return options.products.map((p) => ({ id: p.id, label: p.label }))
      case 'masterdata':
        return options.areas.map((a) => ({ id: a.id, label: a.label }))
      case 'step':
        return options.steps.map((s) => ({ id: s.id, label: s.label, group: s.productId }))
      case 'party':
        return fixedPartyId
          ? options.parties.filter((p) => p.id === fixedPartyId).map((p) => ({ id: p.id, label: p.label }))
          : options.parties.map((p) => ({ id: p.id, label: p.label }))
      case 'passport':
        return options.passports.map((p) => ({ id: p.id, label: p.label }))
    }
  }
  const typeAllowed = (role: RoleKey, type: ScopeType) => targetsFor(role, type).some((x) => allowed(role, type, x.id))

  // Least privilege by default: preselect a contributor role, never the owner.
  const SAFE_DEFAULTS: RoleKey[] = ['contributor', 'supplier_contributor']
  const firstAllowedRole = roles.find((r) => SAFE_DEFAULTS.includes(r.key) && roleAllowed(r)) ?? roles.find(roleAllowed)
  const [roleKey, setRoleKey] = useState<RoleKey | null>(firstAllowedRole?.key ?? null)
  const role = roles.find((r) => r.key === roleKey) ?? null

  const pickType = (r: PickerRole | null): ScopeType | null =>
    r ? (r.scopes.find((s) => typeAllowed(r.key, s)) ?? r.scopes[0] ?? null) : null
  const [scopeType, setScopeType] = useState<ScopeType | null>(() => pickType(role))

  const pickTarget = (r: PickerRole | null, type: ScopeType | null): string | null => {
    if (!r || !type || type === 'org') return null
    return targetsFor(r.key, type).find((x) => allowed(r.key, type, x.id))?.id ?? null
  }
  const [scopeId, setScopeId] = useState<string | null>(() => pickTarget(role, scopeType))
  const [stepProduct, setStepProduct] = useState<string | null>(() => {
    const step = options.steps.find((s) => s.id === scopeId)
    return step?.productId ?? options.products[0]?.id ?? null
  })

  const selectRole = (r: PickerRole) => {
    setRoleKey(r.key)
    const type = pickType(r)
    setScopeType(type)
    const target = pickTarget(r, type)
    setScopeId(target)
    if (type === 'step')
      setStepProduct(options.steps.find((s) => s.id === target)?.productId ?? options.products[0]?.id ?? null)
  }
  const selectType = (type: ScopeType) => {
    setScopeType(type)
    const target = pickTarget(role, type)
    setScopeId(target)
    if (type === 'step')
      setStepProduct(options.steps.find((s) => s.id === target)?.productId ?? options.products[0]?.id ?? null)
  }

  const valid =
    !!role &&
    !!scopeType &&
    (scopeType === 'org' || !!scopeId) &&
    allowed(role.key, scopeType, scopeType === 'org' ? null : scopeId)

  const sideLabel = roles[0] ? t(`sides.${roles[0].side}`) : ''

  return (
    <div className="flex flex-col gap-5">
      <input type="hidden" name="role" value={roleKey ?? ''} />
      <input type="hidden" name="scopeType" value={scopeType ?? ''} />
      <input type="hidden" name="scopeId" value={scopeType === 'org' ? '' : (scopeId ?? '')} />

      {/* Role picker */}
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 flex w-full items-baseline justify-between text-sm font-medium">
          <span>{t('picker.role')}</span>
          <span className="text-xs font-normal text-muted">{sideLabel}</span>
        </legend>
        {roles.length === 0 && <p className="text-sm text-muted">{t('picker.noRoles')}</p>}
        <div className="flex flex-col gap-1.5" role="radiogroup">
          {roles.map((r) => {
            const enabled = roleAllowed(r)
            const selected = r.key === roleKey
            return (
              <label
                key={r.key}
                title={enabled ? undefined : t('delegation.roleDisabled')}
                className={cn(
                  'group flex cursor-pointer items-start gap-3 rounded-md border px-3 py-2.5 transition-colors',
                  selected ? 'border-accent bg-accent-soft' : 'border-border hover:bg-surface-2',
                  !enabled && 'cursor-not-allowed opacity-55 hover:bg-transparent',
                )}
              >
                <input
                  type="radio"
                  name={`${idPrefix}-role`}
                  className="sr-only"
                  checked={selected}
                  disabled={!enabled}
                  onChange={() => selectRole(r)}
                />
                <span
                  aria-hidden
                  className={cn(
                    'mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border',
                    selected ? 'border-accent bg-accent text-accent-fg' : 'border-strong',
                  )}
                >
                  {selected && <Check className="size-3" strokeWidth={3} />}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-center gap-2 text-sm font-medium">
                    {r.label}
                    {!enabled && <Lock className="size-3.5 text-muted" aria-label={t('delegation.roleDisabled')} />}
                  </span>
                  <span className="text-xs leading-relaxed text-muted">{r.description}</span>
                  <span className="mt-1 flex flex-wrap gap-1">
                    {r.scopes.map((s) => (
                      <span key={s} className="rounded-sm border border-border px-1.5 py-px text-[11px] text-muted">
                        {t(`scopeTypes.${s}`)}
                      </span>
                    ))}
                  </span>
                </span>
              </label>
            )
          })}
        </div>
      </fieldset>

      {/* Scope picker */}
      {role && (
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-sm font-medium">{t('picker.scope')}</legend>
          {role.scopes.length > 1 && (
            <div
              className="inline-flex w-fit flex-wrap gap-1 rounded-md border border-border bg-surface-2 p-1"
              role="radiogroup"
            >
              {role.scopes.map((s) => {
                const enabled = typeAllowed(role.key, s)
                const selected = s === scopeType
                return (
                  <button
                    key={s}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={!enabled}
                    title={enabled ? undefined : t('delegation.scopeDisabled')}
                    onClick={() => selectType(s)}
                    className={cn(
                      'rounded px-2.5 py-1 text-xs font-medium transition-colors',
                      selected ? 'bg-surface text-fg shadow-sm' : 'text-muted hover:text-fg',
                      !enabled && 'cursor-not-allowed opacity-50 hover:text-muted',
                    )}
                  >
                    {t(`scopeTypes.${s}`)}
                  </button>
                )
              })}
            </div>
          )}

          {scopeType === 'org' && <p className="text-sm text-muted">{t('picker.orgScope')}</p>}

          {scopeType === 'product' && (
            <Field label={t('scopeTypes.product')} htmlFor={`${idPrefix}-product`}>
              <TargetSelect
                id={`${idPrefix}-product`}
                value={scopeId}
                onChange={setScopeId}
                items={targetsFor(role.key, 'product')}
                isAllowed={(id) => allowed(role.key, 'product', id)}
                empty={t('picker.noProducts')}
                disabledSuffix={t('delegation.optionSuffix')}
              />
            </Field>
          )}

          {scopeType === 'masterdata' && (
            <Field label={t('picker.area')} htmlFor={`${idPrefix}-area`}>
              <TargetSelect
                id={`${idPrefix}-area`}
                value={scopeId}
                onChange={setScopeId}
                items={targetsFor(role.key, 'masterdata')}
                isAllowed={(id) => allowed(role.key, 'masterdata', id)}
                empty=""
                disabledSuffix={t('delegation.optionSuffix')}
              />
            </Field>
          )}

          {scopeType === 'step' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label={t('scopeTypes.product')} htmlFor={`${idPrefix}-step-product`}>
                <Select
                  id={`${idPrefix}-step-product`}
                  value={stepProduct ?? ''}
                  onChange={(e) => {
                    const pid = e.target.value || null
                    setStepProduct(pid)
                    const first = options.steps.find((s) => s.productId === pid && allowed(role.key, 'step', s.id))
                    setScopeId(first?.id ?? null)
                  }}
                >
                  {options.products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t('scopeTypes.step')} htmlFor={`${idPrefix}-step`}>
                <TargetSelect
                  id={`${idPrefix}-step`}
                  value={scopeId}
                  onChange={setScopeId}
                  items={targetsFor(role.key, 'step').filter((s) => s.group === stepProduct)}
                  isAllowed={(id) => allowed(role.key, 'step', id)}
                  empty={t('picker.noSteps')}
                  disabledSuffix={t('delegation.optionSuffix')}
                />
              </Field>
            </div>
          )}

          {scopeType === 'party' && (
            <Field
              label={t('scopeTypes.party')}
              htmlFor={`${idPrefix}-party`}
              hint={fixedPartyId ? t('picker.ownParty') : undefined}
            >
              <TargetSelect
                id={`${idPrefix}-party`}
                value={scopeId}
                onChange={setScopeId}
                items={targetsFor(role.key, 'party')}
                isAllowed={(id) => allowed(role.key, 'party', id)}
                empty={t('picker.noParties')}
                disabledSuffix={t('delegation.optionSuffix')}
                disabled={!!fixedPartyId}
              />
            </Field>
          )}

          {scopeType === 'passport' && (
            <Field label={t('scopeTypes.passport')} htmlFor={`${idPrefix}-passport`}>
              <TargetSelect
                id={`${idPrefix}-passport`}
                value={scopeId}
                onChange={setScopeId}
                items={targetsFor(role.key, 'passport')}
                isAllowed={(id) => allowed(role.key, 'passport', id)}
                empty={t('picker.noPassports')}
                disabledSuffix={t('delegation.optionSuffix')}
                mono
              />
            </Field>
          )}

          {!valid && scopeType && (
            <p className="flex items-center gap-1.5 text-xs text-warning">
              <Lock className="size-3.5" aria-hidden />
              {t('delegation.scopeDisabled')}
            </p>
          )}
        </fieldset>
      )}
    </div>
  )
}

function TargetSelect({
  id,
  value,
  onChange,
  items,
  isAllowed,
  empty,
  disabledSuffix,
  disabled,
  mono,
}: {
  id: string
  value: string | null
  onChange: (v: string | null) => void
  items: { id: string | null; label: string }[]
  isAllowed: (id: string | null) => boolean
  empty: string
  disabledSuffix: string
  disabled?: boolean
  mono?: boolean
}) {
  if (items.length === 0) return <p className="text-sm text-muted">{empty}</p>
  return (
    <Select
      id={id}
      value={value ?? ''}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value || null)}
      className={mono ? 'font-mono' : undefined}
    >
      {!value && <option value="">—</option>}
      {items.map((it) => {
        const ok = isAllowed(it.id)
        return (
          <option key={it.id ?? 'org'} value={it.id ?? ''} disabled={!ok}>
            {ok ? it.label : `${it.label} — ${disabledSuffix}`}
          </option>
        )
      })}
    </Select>
  )
}
