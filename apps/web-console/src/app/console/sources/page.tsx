import { listPresets } from '@/lib/api'
import { FirePresetButton } from '@/components/console/FirePresetButton'
import { PageHeader } from '@/components/console/PageHeader'
import { fmtPcf, presetFacts } from '@/components/console/presetFacts'

/**
 * Sources tab · Simulator sub-tab landing.
 * Card grid of HZL-anchored presets per SDD §5.1.5. Click "Fire event" to
 * issue a live DPP via the canonical pipeline.
 */
export default async function SourcesPage() {
  const presets = await listPresets()
  return (
    <div className="page">
      <PageHeader
        title="Data sources"
        lede="Simulator presets seeded with verified HZL values (DNV CFP, IZA Zinc Mark, Serentica 530 MW renewables PDA, EPD-IES-0006472). Firing a preset runs the real pipeline and publishes a passport you can open in Passports and the public viewer."
        actions={
          presets.length > 0 ? (
            <span className="chip chip-success">
              {presets.length} preset{presets.length === 1 ? '' : 's'} · auto-publish on
            </span>
          ) : null
        }
      />

      {presets.length === 0 ? (
        <div className="panel px-6 py-14 text-center">
          <p className="text-[14px] font-medium text-[var(--fg-default)]">No presets loaded</p>
          <p className="mx-auto mt-1 max-w-md text-[13px] text-[var(--fg-subtle)]">
            The API is unreachable. Run <code className="ident">pnpm infra:up</code> then{' '}
            <code className="ident">pnpm api:dev</code>.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {presets.map((p) => {
            const f = presetFacts(p)
            const delta =
              f.pcfKgPerKg !== null && f.industryKgPerKg
                ? Math.round((f.pcfKgPerKg / f.industryKgPerKg - 1) * 100)
                : null
            return (
              <article key={p.id} className="panel flex flex-col">
                <div className="flex-1 px-[18px] pb-4 pt-4">
                  <p className="text-[12px] text-[var(--fg-subtle)]">
                    {f.name} · {f.form}
                  </p>
                  <h2 className="mt-1 text-[15px] font-semibold leading-snug text-[var(--fg-default)]">
                    {p.label}
                  </h2>
                  <p className="mt-2 line-clamp-4 text-[13px] leading-[1.55] text-[var(--fg-muted)]">
                    {p.summary}
                  </p>
                </div>
                <dl className="grid grid-cols-3 border-t border-[var(--surface-divider)]">
                  <Fact label="Carbon">
                    {fmtPcf(f.pcfKgPerKg)}
                    <span className="ml-1 text-[11px] font-normal text-[var(--fg-subtle)]">
                      kg CO₂e/kg
                    </span>
                  </Fact>
                  <Fact label="vs industry">
                    {delta === null ? (
                      '—'
                    ) : (
                      <span
                        className={
                          delta < 0
                            ? 'text-[var(--status-success-fg)]'
                            : delta > 0
                              ? 'text-[var(--status-warn-fg)]'
                              : undefined
                        }
                      >
                        {delta > 0 ? '+' : delta < 0 ? '−' : ''}
                        {Math.abs(delta)}%
                      </span>
                    )}
                  </Fact>
                  <Fact label="Recycled">
                    {f.recycledPct === null ? '—' : `${f.recycledPct}%`}
                  </Fact>
                </dl>
                <div className="flex items-center border-t border-[var(--surface-divider)] px-[18px] py-3">
                  <FirePresetButton presetId={p.id} size="sm" />
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="px-[18px] py-3 [&+&]:border-l [&+&]:border-[var(--surface-divider)]">
      <dt className="text-[12px] text-[var(--fg-subtle)]">{label}</dt>
      <dd className="tabular mt-0.5 whitespace-nowrap text-[15px] font-semibold text-[var(--fg-default)]">
        {children}
      </dd>
    </div>
  )
}
