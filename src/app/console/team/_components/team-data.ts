import 'server-only'
import { getTranslations } from 'next-intl/server'
import { ROLES } from '@/domain/roles'
import { pick } from '@/lib/i18n-text'
import type { ScopeType } from '@/server/db/schema'
import type { TenantCtx } from '@/server/auth/session'
import { getScopeOptions, grantableKeys, type ScopeOptions } from '@/server/services/team'
import type { Grantable, PickerOptions, PickerRole } from './types'

export type ScopeLabeler = (scopeType: ScopeType, scopeId: string | null) => { label: string; detail: string | null }

/** Localised scope labels: "HR coil S355JR", "Suppliers", "Steelmaking (BOF)" (with its product as detail), … */
export async function makeScopeLabeler(options: ScopeOptions, locale: string): Promise<ScopeLabeler> {
  const t = await getTranslations('team')
  const productName = new Map(options.products.map((p) => [p.id, pick(locale, p.name, p.nameZh)]))
  const stepById = new Map(options.steps.map((s) => [s.id, s]))
  const partyName = new Map(options.parties.map((p) => [p.id, pick(locale, p.name, p.nameZh)]))
  const passportById = new Map(options.passports.map((p) => [p.id, p]))
  const unknown = t('scope.unknown')

  return (scopeType, scopeId) => {
    switch (scopeType) {
      case 'org':
        return { label: t('scope.org'), detail: null }
      case 'product':
        return { label: (scopeId && productName.get(scopeId)) || unknown, detail: null }
      case 'masterdata':
        return {
          label: scopeId && (options.areas as string[]).includes(scopeId) ? t(`areas.${scopeId}`) : unknown,
          detail: null,
        }
      case 'step': {
        const s = scopeId ? stepById.get(scopeId) : undefined
        return {
          label: s ? pick(locale, s.name, s.nameZh) : unknown,
          detail: s ? (productName.get(s.productId) ?? null) : null,
        }
      }
      case 'party':
        return { label: (scopeId && partyName.get(scopeId)) || unknown, detail: null }
      case 'passport': {
        const p = scopeId ? passportById.get(scopeId) : undefined
        return { label: p?.upi ?? unknown, detail: p ? (productName.get(p.productId) ?? null) : null }
      }
    }
  }
}

export async function buildPickerData(
  ctx: TenantCtx,
  locale: string,
): Promise<{ roles: PickerRole[]; options: PickerOptions; grantable: Grantable; raw: ScopeOptions }> {
  const t = await getTranslations('team')
  const raw = await getScopeOptions(ctx.tenantId)
  const productName = new Map(raw.products.map((p) => [p.id, pick(locale, p.name, p.nameZh)]))

  const roles: PickerRole[] = ROLES.map((r) => ({
    key: r.key,
    label: pick(locale, r.label, r.labelZh),
    description: pick(locale, r.description, r.descriptionZh),
    side: r.side,
    scopes: r.scopes,
  }))

  const options: PickerOptions = {
    products: raw.products.map((p) => ({ id: p.id, label: pick(locale, p.name, p.nameZh) })),
    steps: raw.steps
      .filter((s) => s.active)
      .map((s) => ({ id: s.id, productId: s.productId, label: `${s.position}. ${pick(locale, s.name, s.nameZh)}` })),
    parties: raw.parties.map((p) => ({ id: p.id, label: pick(locale, p.name, p.nameZh), kind: p.kind, tier: p.tier })),
    passports: raw.passports.map((p) => ({
      id: p.id,
      label: `${p.upi} · ${productName.get(p.productId) ?? ''}`,
      productId: p.productId,
    })),
    areas: raw.areas.map((a) => ({ id: a, label: t(`areas.${a}`) })),
  }

  const grantable = grantableKeys(ctx, { ...raw, steps: raw.steps.filter((s) => s.active) }, ROLES)
  return { roles, options, grantable, raw }
}
