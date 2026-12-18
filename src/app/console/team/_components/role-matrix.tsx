import { getLocale, getTranslations } from 'next-intl/server'
import { Check } from 'lucide-react'
import { Card } from '@/components/ui'
import { cn } from '@/lib/cn'
import { ROLES, type Permission, type RoleDef } from '@/domain/roles'
import enTeam from '@messages/en/team.json'
import zhTeam from '@messages/zh-CN/team.json'

/** Column groups for the matrix (every permission appears exactly once). */
export const PERMISSION_GROUPS: {
  key: 'organisation' | 'catalogue' | 'data' | 'passports' | 'oversight'
  perms: Permission[]
}[] = [
  { key: 'organisation', perms: ['org.manage', 'team.manage', 'brand.manage'] },
  {
    key: 'catalogue',
    perms: ['product.manage', 'masterdata.edit', 'process.edit', 'supplier.invite', 'supplier.delegate'],
  },
  { key: 'data', perms: ['task.assign', 'data.submit', 'data.review', 'production.record'] },
  { key: 'passports', perms: ['passport.create', 'passport.approve', 'passport.publish'] },
  { key: 'oversight', perms: ['compliance.view', 'audit.read'] },
]

const SIDES: RoleDef['side'][] = ['producer', 'supplier', 'third_party', 'customer']

/** Permission labels are nested in messages (`permissions.org.manage`) because next-intl reserves '.' for nesting. */
function flatten(tree: Record<string, Record<string, string>>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [ns, leaves] of Object.entries(tree)) {
    for (const [leaf, label] of Object.entries(leaves)) out[`${ns}.${leaf}`] = label
  }
  return out
}
const enPerms = flatten(enTeam.permissions)
const zhPerms = flatten(zhTeam.permissions)

export async function RoleMatrix() {
  const [t, locale] = await Promise.all([getTranslations('team'), getLocale()])
  const zh = locale === 'zh-CN'
  const permLabel = (p: Permission) => (zh ? zhPerms[p] : enPerms[p]) ?? p
  const altPermLabel = (p: Permission) => (zh ? enPerms[p] : zhPerms[p]) ?? p
  const columns = PERMISSION_GROUPS.flatMap((g) => g.perms.map((p, i) => ({ perm: p, groupStart: i === 0 })))

  return (
    <div className="flex flex-col gap-6">
      <Card title={t('matrix.title')} description={t('matrix.description')} padded={false}>
        <div className="relative overflow-x-auto">
          <table className="w-full border-separate border-spacing-0 text-sm">
            <thead>
              <tr>
                <th
                  scope="col"
                  rowSpan={2}
                  className="sticky left-0 z-10 min-w-56 border-b border-border bg-surface px-5 pb-2 text-left align-bottom text-xs font-medium text-muted"
                >
                  {t('matrix.role')}
                </th>
                {PERMISSION_GROUPS.map((g) => (
                  <th
                    key={g.key}
                    scope="colgroup"
                    colSpan={g.perms.length}
                    className="border-b border-l border-border px-2 py-2 text-center text-[11px] font-semibold tracking-wide text-muted uppercase"
                  >
                    {t(`matrix.groups.${g.key}`)}
                  </th>
                ))}
              </tr>
              <tr>
                {columns.map(({ perm, groupStart }) => (
                  <th
                    key={perm}
                    scope="col"
                    title={`${perm} — ${permLabel(perm)} / ${altPermLabel(perm)}`}
                    className={cn(
                      'h-48 border-b border-border px-1 pb-2 align-bottom font-normal',
                      groupStart && 'border-l',
                    )}
                  >
                    <span
                      className={cn(
                        'mx-auto block text-xs whitespace-nowrap text-fg [writing-mode:vertical-rl]',
                        !zh && 'rotate-180',
                      )}
                    >
                      {permLabel(perm)}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {SIDES.map((side) => {
                const roles = ROLES.filter((r) => r.side === side)
                if (roles.length === 0) return null
                return [
                  <tr key={`${side}-head`}>
                    <th
                      scope="rowgroup"
                      colSpan={columns.length + 1}
                      className="sticky left-0 border-b border-border bg-surface-2 px-5 py-1.5 text-left text-[11px] font-semibold tracking-wide text-muted uppercase"
                    >
                      {t(`sides.${side}`)}
                    </th>
                  </tr>,
                  ...roles.map((r) => {
                    const has = new Set<Permission>(r.permissions)
                    return (
                      <tr key={r.key} className="group">
                        <th
                          scope="row"
                          className="sticky left-0 z-10 border-b border-border bg-surface px-5 py-2 text-left font-normal group-hover:bg-surface-2"
                        >
                          <div className="flex flex-col">
                            <span className="font-medium">{zh ? r.labelZh : r.label}</span>
                            <span className="text-xs text-muted">
                              {zh ? r.label : r.labelZh}
                              <span aria-hidden> · </span>
                              {r.scopes.map((s) => t(`scopeTypes.${s}`)).join(' / ')}
                            </span>
                          </div>
                        </th>
                        {columns.map(({ perm, groupStart }) => (
                          <td
                            key={perm}
                            className={cn(
                              'border-b border-border px-1 py-2 text-center group-hover:bg-surface-2',
                              groupStart && 'border-l',
                            )}
                          >
                            {has.has(perm) ? (
                              <span className="mx-auto flex size-5 items-center justify-center rounded-full bg-fg text-surface">
                                <Check className="size-3" strokeWidth={3} aria-hidden />
                                <span className="sr-only">{t('matrix.granted')}</span>
                              </span>
                            ) : (
                              <span
                                className="mx-auto block size-1 rounded-full bg-strong"
                                aria-label={t('matrix.notGranted')}
                              />
                            )}
                          </td>
                        ))}
                      </tr>
                    )
                  }),
                ]
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <ScopeInheritance />

        {/* Bilingual legend */}
        <Card title={t('matrix.legend')} description={t('matrix.legendDescription')}>
          <div className="flex flex-col gap-4">
            {PERMISSION_GROUPS.map((g) => (
              <div key={g.key} className="flex flex-col gap-1.5">
                <div className="text-[11px] font-semibold tracking-wide text-muted uppercase">
                  {enTeam.matrix.groups[g.key]} · {zhTeam.matrix.groups[g.key]}
                </div>
                <dl className="grid grid-cols-[auto_1fr_1fr] gap-x-4 gap-y-1 text-sm">
                  {g.perms.map((p) => (
                    <div key={p} className="contents">
                      <dt className="font-mono text-xs text-muted">{p}</dt>
                      <dd>{enPerms[p] ?? p}</dd>
                      <dd lang="zh-CN">{zhPerms[p] ?? p}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
            <div className="flex items-center gap-4 border-t border-border pt-3 text-xs text-muted">
              <span className="flex items-center gap-1.5">
                <span className="flex size-4 items-center justify-center rounded-full bg-fg text-surface">
                  <Check className="size-2.5" strokeWidth={3} aria-hidden />
                </span>
                {enTeam.matrix.granted} · {zhTeam.matrix.granted}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="block size-1 rounded-full bg-strong" aria-hidden />
                {enTeam.matrix.notGranted} · {zhTeam.matrix.notGranted}
              </span>
            </div>
          </div>
        </Card>
      </div>
    </div>
  )
}

/** Small div-built diagram: org → product → step / passport, plus the side scopes. */
async function ScopeInheritance() {
  const t = await getTranslations('team')
  const node = (label: string, hint: string, strong?: boolean) => (
    <div
      className={cn(
        'flex min-w-0 flex-col rounded-md border px-3 py-2',
        strong ? 'border-fg/30 bg-surface shadow-sm' : 'border-border bg-surface',
      )}
    >
      <span className="text-sm font-medium">{label}</span>
      <span className="text-xs text-muted">{hint}</span>
    </div>
  )
  return (
    <Card title={t('inheritance.title')} description={t('inheritance.description')}>
      <div className="flex flex-col gap-5">
        <div className="flex flex-col items-stretch rounded-lg border border-dashed border-border bg-surface-2 p-4">
          {node(t('scopeTypes.org'), t('inheritance.org'), true)}
          <div className="ml-6 flex flex-col border-l border-strong pt-3 pl-5">
            <div className="relative">
              <span aria-hidden className="absolute top-1/2 -left-5 h-px w-5 bg-strong" />
              {node(t('scopeTypes.product'), t('inheritance.product'), true)}
            </div>
            <div className="ml-6 grid grid-cols-1 gap-2 border-l border-strong pt-3 pl-5 sm:grid-cols-2">
              <div className="relative">
                <span aria-hidden className="absolute top-1/2 -left-5 h-px w-5 bg-strong" />
                {node(t('scopeTypes.step'), t('inheritance.step'))}
              </div>
              <div className="relative">
                <span aria-hidden className="absolute top-1/2 -left-5 h-px w-5 bg-strong max-sm:hidden" />
                {node(t('scopeTypes.passport'), t('inheritance.passport'))}
              </div>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="relative">
                <span aria-hidden className="absolute top-1/2 -left-5 h-px w-5 bg-strong" />
                {node(t('scopeTypes.masterdata'), t('inheritance.masterdata'))}
              </div>
              <div className="relative">{node(t('scopeTypes.party'), t('inheritance.party'))}</div>
            </div>
          </div>
        </div>
        <ul className="flex flex-col gap-2 text-sm text-muted">
          <li>{t('inheritance.rule1')}</li>
          <li>{t('inheritance.rule2')}</li>
          <li>{t('inheritance.rule3')}</li>
        </ul>
      </div>
    </Card>
  )
}
