import { BadgeCheck, ClipboardList, FileBadge2, Home, Network, QrCode, Sigma } from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import { FeMark } from '@/components/brand/fe-mark'
import { TiltCard } from '@/components/motion/tilt-card'
import { Sparkline } from '@/components/ui/sparkline'
import { cn } from '@/lib/cn'

/*
 * Browser-framed product visual for the landing hero (Front / Twenty pattern).
 * Pure markup — no screenshot asset — so it stays crisp, themable and bilingual.
 * Figures are illustrative and never read from a tenant.
 */
const SERIES = {
  published: [4, 5, 5, 7, 8, 8, 10, 12, 13, 15, 17, 18, 21, 24],
  scans: [12, 18, 15, 22, 30, 26, 34, 41, 38, 47, 52, 49, 61, 68],
  suppliers: [3, 3, 4, 4, 5, 6, 6, 7, 7, 8, 9, 9, 10, 11],
}
const CLASSES = ['A', 'B', 'C', 'D', 'E'] as const

export async function ProductPreview() {
  const t = await getTranslations('landing.preview')
  const nav = [
    { key: 'home', icon: Home, active: true },
    { key: 'passports', icon: FileBadge2 },
    { key: 'suppliers', icon: Network },
    { key: 'tasks', icon: ClipboardList },
    { key: 'cbam', icon: Sigma },
  ] as const
  const kpis = [
    { key: 'published', value: '24', tone: 'accent' },
    { key: 'scans', value: '1,284', tone: 'success' },
    { key: 'suppliers', value: '11', tone: 'info' },
  ] as const

  return (
    <TiltCard max={4} className="rounded-[18px]">
      <figure
        aria-label={t('label')}
        className="overflow-hidden rounded-[18px] border border-border bg-surface shadow-xl"
      >
        {/* window chrome */}
        <div className="flex h-10 items-center gap-3 border-b border-border bg-surface-2/70 px-4">
          <span className="flex gap-1.5" aria-hidden>
            <span className="size-2.5 rounded-full bg-danger/60" />
            <span className="size-2.5 rounded-full bg-warning/60" />
            <span className="size-2.5 rounded-full bg-success/60" />
          </span>
          <span className="mx-auto flex h-6 min-w-0 items-center gap-1.5 rounded-md border border-border bg-surface px-3 text-[11.5px] text-subtle">
            <span className="size-1.5 shrink-0 rounded-full bg-success" aria-hidden />
            <span className="truncate">{t('address')}</span>
          </span>
          <span className="w-[42px]" aria-hidden />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[176px_1fr]">
          {/* rail */}
          <div data-theme="dark" className="hidden flex-col gap-1 bg-canvas p-3 text-fg md:flex">
            <div className="mb-3 flex items-center gap-2 px-1.5 pt-1">
              <FeMark size={20} />
              <span className="text-[12.5px] font-semibold">Fe Trail</span>
            </div>
            {nav.map(({ key, icon: Icon, ...rest }) => (
              <span
                key={key}
                className={cn(
                  'flex h-7 items-center gap-2 rounded-md px-2 text-[12px]',
                  'active' in rest && rest.active
                    ? 'bg-white/[0.08] text-fg shadow-[inset_2px_0_0_var(--accent)]'
                    : 'text-muted',
                )}
              >
                <Icon className="size-3.5" strokeWidth={1.75} aria-hidden />
                {t(`nav.${key}`)}
              </span>
            ))}
          </div>

          {/* content */}
          <div className="flex flex-col gap-4 bg-canvas p-4 sm:p-5">
            <div>
              <p className="font-serif text-[22px] leading-tight tracking-[-0.01em] text-fg">{t('greeting')}</p>
              <p className="mt-0.5 text-[12px] text-muted">{t('subtitle')}</p>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {kpis.map((k) => (
                <div
                  key={k.key}
                  className="flex flex-col gap-1 rounded-[10px] border border-border bg-surface p-2.5 shadow-xs"
                >
                  <span className="truncate text-[10.5px] text-muted">{t(`kpi.${k.key}`)}</span>
                  <span className="text-[18px] font-semibold tracking-[-0.02em] text-fg tabular-nums">{k.value}</span>
                  <Sparkline data={SERIES[k.key]} tone={k.tone} height={22} />
                </div>
              ))}
            </div>

            {/* passport card */}
            <div className="grid gap-3 rounded-[12px] border border-border bg-surface p-3.5 shadow-sm sm:grid-cols-[1fr_auto]">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="eyebrow">{t('passport')}</span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-1.5 py-px text-[10.5px] font-medium text-success">
                    <BadgeCheck className="size-3" aria-hidden />
                    {t('signed')}
                  </span>
                </div>
                <p className="mt-1.5 truncate font-mono text-[12px] text-fg">FT-AEI-H263K1187-05523</p>
                <dl className="mt-3 grid grid-cols-3 gap-2 text-[11px]">
                  <Fact label={t('grade')} value="S355JR" />
                  <Fact label={t('pcf')} value="1.42 t" />
                  <Fact label={t('recycled')} value="18%" />
                </dl>
              </div>
              <div className="flex items-end gap-3">
                <div className="flex flex-col gap-[3px]" aria-hidden>
                  {CLASSES.map((c, i) => (
                    <span
                      key={c}
                      className={cn(
                        'flex h-[13px] items-center pl-1 text-[8.5px] font-semibold',
                        i === 1 ? 'text-white' : 'text-fg',
                      )}
                      style={{
                        width: `${30 + i * 7}px`,
                        background:
                          i === 1
                            ? 'linear-gradient(90deg, var(--accent-hi), var(--accent))'
                            : `color-mix(in oklab, var(--accent) ${[34, 0, 22, 14, 8][i] ?? 8}%, var(--surface-2))`,
                        clipPath: 'polygon(0 0, calc(100% - 5px) 0, 100% 50%, calc(100% - 5px) 100%, 0 100%)',
                      }}
                    >
                      {c}
                    </span>
                  ))}
                </div>
                <span className="grid size-[64px] place-items-center rounded-[10px] border border-border bg-surface-2">
                  <QrCode className="size-9 text-fg" strokeWidth={1.25} aria-hidden />
                </span>
              </div>
            </div>
          </div>
        </div>
      </figure>
    </TiltCard>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="truncate text-subtle">{label}</dt>
      <dd className="mt-0.5 font-medium text-fg tabular-nums">{value}</dd>
    </div>
  )
}
