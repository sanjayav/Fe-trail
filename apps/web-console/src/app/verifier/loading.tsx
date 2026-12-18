/** Verifier loading skeleton. Static blocks shaped like the page (header, KPI
 *  strip, panel) so the swap to real content doesn't jump. No shimmer — the
 *  surface stays calm while data loads. */
export default function VerifierLoading() {
  return (
    <div className="page" aria-busy="true" aria-label="Loading">
      <div className="mb-6">
        <div className="h-7 w-48 rounded-[var(--radius-md)] bg-[var(--surface-recessed)]" />
        <div className="mt-2.5 h-3.5 w-[420px] max-w-full rounded-[var(--radius-sm)] bg-[var(--surface-recessed)]" />
      </div>
      <div className="kpi-strip mb-6 max-lg:!grid-flow-row max-lg:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="kpi">
            <div className="h-3 w-24 rounded-[var(--radius-sm)] bg-[var(--surface-recessed)]" />
            <div className="mt-3 h-6 w-20 rounded-[var(--radius-sm)] bg-[var(--surface-recessed)]" />
          </div>
        ))}
      </div>
      <div className="panel overflow-hidden">
        <div className="h-[49px] border-b border-[var(--surface-divider)]" />
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="flex h-12 items-center gap-4 border-b border-[var(--surface-divider)] px-[18px] last:border-0">
            <div className="h-3 w-1/4 rounded-[var(--radius-sm)] bg-[var(--surface-recessed)]" />
            <div className="h-3 w-1/6 rounded-[var(--radius-sm)] bg-[var(--surface-recessed)]" />
            <div className="ml-auto h-3 w-16 rounded-[var(--radius-sm)] bg-[var(--surface-recessed)]" />
          </div>
        ))}
      </div>
    </div>
  )
}
