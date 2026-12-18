'use client'

import './copilot.css'
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { toast } from 'sonner'
import { ArrowLeft, ArrowRight, Check, FileText, Info, Lock, RotateCcw, ScanLine, Sparkles, Zap } from 'lucide-react'
import { buttonClasses } from '@/components/ui'
import { cn } from '@/lib/cn'
import { pick } from '@/lib/i18n-text'
import { CHECK_IDS, COPILOT_MODEL, type CopilotReport } from '@/domain/copilot-script'
import type { ProductForm, Route } from '@/server/db/schema'
import { runCopilotCheckAction } from '@/app/console/cbam/copilot/actions'
import { ScoreRing } from './score-ring'
import { StatusIcon, STATUS_TEXT, type LiveStatus } from './status-icon'
import { ExposureCard, ReportFindings } from './report-view'
import { useCopilotText } from './use-copilot-text'

export interface CopilotProductOption {
  id: string
  name: string
  nameZh: string | null
  gradeEn: string
  gradeGb: string | null
  cnCode: string | null
  route: Route
  form: ProductForm
}

export interface CopilotUsageProps {
  used: number
  limit: number
  remaining: number
  singleProduct: boolean
  lockedProductId: string | null
}

type Phase = 'intro' | 'connecting' | 'scanning' | 'results'

// ── Scan timeline (ms) ────────────────────────────────────────────────────
const CHECK_START = 500
const CHECK_GAP = 780
const CHECK_RUN = 560
const LAST_DONE = CHECK_START + (CHECK_IDS.length - 1) * CHECK_GAP + CHECK_RUN
const TOTAL = LAST_DONE + 650
const STREAM_FROM = 150
const STREAM_TO = LAST_DONE - 150

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
const easeOut = (v: number) => 1 - Math.pow(1 - v, 3)

export function CopilotExperience({
  products,
  usage,
  lastScores,
  initialProductId,
}: {
  products: CopilotProductOption[]
  usage: CopilotUsageProps
  /** latest score per product id */
  lastScores: Record<string, number>
  initialProductId: string | null
}) {
  const t = useTranslations('copilot')
  const reduced = useReducedMotion() ?? false

  const isLocked = (id: string) => usage.singleProduct && usage.lockedProductId !== null && usage.lockedProductId !== id
  const firstPick =
    (initialProductId && products.find((p) => p.id === initialProductId && !isLocked(p.id))?.id) ??
    usage.lockedProductId ??
    products[0]?.id ??
    null

  const [selected, setSelected] = useState<string | null>(firstPick)
  const [phase, setPhase] = useState<Phase>('intro')
  const [report, setReport] = useState<CopilotReport | null>(null)
  const [runId, setRunId] = useState<string | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const panelRef = useRef<HTMLElement>(null)

  // Scan clock: one rAF loop drives every staged element.
  useEffect(() => {
    if (phase !== 'scanning') return
    let raf = 0
    const start = performance.now()
    const tick = (now: number) => {
      const e = now - start
      setElapsed(e)
      if (e >= TOTAL) {
        setPhase('results')
        return
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [phase])

  const product = products.find((p) => p.id === selected) ?? null
  const canRun = !!product && !isLocked(product.id) && usage.remaining > 0

  async function run(productId: string) {
    setPhase('connecting')
    setReport(null)
    setRunId(null)
    setElapsed(0)
    panelRef.current?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' })
    let res: Awaited<ReturnType<typeof runCopilotCheckAction>>
    try {
      res = await runCopilotCheckAction(productId)
    } catch {
      toast.error(t('errors.generic'))
      setPhase('intro')
      return
    }
    if (!res.ok || !res.data) {
      toast.error(res.ok ? t('errors.generic') : res.error)
      setPhase('intro')
      return
    }
    setReport(res.data.report)
    setRunId(res.data.runId)
    if (reduced) {
      setElapsed(TOTAL)
      setPhase('results')
    } else {
      setPhase('scanning')
    }
  }

  const live = phase === 'connecting' || phase === 'scanning'

  return (
    <div className="grid gap-8">
      <section
        ref={panelRef}
        data-theme="dark"
        data-fast={live ? 'true' : 'false'}
        aria-busy={live}
        className="cp-beam relative scroll-mt-6 overflow-hidden rounded-[16px] bg-canvas text-fg shadow-lg"
      >
        <div aria-hidden className="cp-grid absolute inset-0" />
        <div aria-hidden className="cp-aurora" />
        <div className="relative grid gap-7 p-6 sm:p-8">
          <Header usage={usage} compact={phase !== 'intro'} />

          <AnimatePresence mode="wait" initial={false}>
            {phase === 'intro' ? (
              <motion.div
                key="intro"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              >
                <Picker
                  products={products}
                  selected={selected}
                  onSelect={setSelected}
                  isLocked={isLocked}
                  lastScores={lastScores}
                />
                <div className="mt-6 flex flex-col gap-4 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
                  <p className="flex max-w-xl items-start gap-2 text-label leading-5 text-subtle">
                    <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" />
                    {t('disclaimer')}
                  </p>
                  {usage.remaining === 0 ? (
                    <Link
                      href="/console/upgrade"
                      className={buttonClasses({ size: 'lg', className: 'cp-glow-accent' })}
                    >
                      <Zap aria-hidden />
                      {t('picker.upgrade')}
                    </Link>
                  ) : (
                    <button
                      type="button"
                      disabled={!canRun}
                      onClick={() => product && run(product.id)}
                      className={buttonClasses({ size: 'lg', className: 'cp-glow-accent' })}
                    >
                      <ScanLine aria-hidden />
                      {t('run')}
                      <ArrowRight aria-hidden />
                    </button>
                  )}
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="scan"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              >
                <ScanStage
                  phase={phase}
                  elapsed={phase === 'results' ? TOTAL : elapsed}
                  report={report}
                  product={product}
                  runId={runId}
                  canRunAgain={!!product && !isLocked(product.id) && usage.remaining > 0}
                  onRunAgain={() => product && run(product.id)}
                  onBack={() => setPhase('intro')}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>

      {phase === 'results' && report ? (
        <motion.section
          initial={reduced ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
          aria-labelledby="copilot-findings"
          className="grid gap-4"
        >
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="copilot-findings" className="heading-md text-fg">
                {t('results.title')}
              </h2>
              <p className="mt-0.5 text-caption text-muted">{t('results.description')}</p>
            </div>
          </div>
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <ReportFindings report={report} />
            </div>
            <div className="lg:col-span-4">
              <div className="lg:sticky lg:top-6">
                <ExposureCard report={report} />
              </div>
            </div>
          </div>
        </motion.section>
      ) : null}
    </div>
  )
}

// ── Header ────────────────────────────────────────────────────────────────
function Header({ usage, compact }: { usage: CopilotUsageProps; compact: boolean }) {
  const t = useTranslations('copilot')
  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
      <div className="min-w-0">
        <Link
          href="/console/cbam"
          className="inline-flex items-center gap-1.5 text-label text-subtle transition-colors hover:text-fg"
        >
          <ArrowLeft aria-hidden className="size-3.5" />
          {t('backToCbam')}
        </Link>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <h1
            className={cn(
              'cp-title font-sans font-medium tracking-[-0.03em] transition-[font-size] duration-300',
              compact ? 'text-[28px] leading-9' : 'text-[40px] leading-[48px]',
            )}
          >
            {t('title')}
          </h1>
          <span className="cp-glow-accent inline-flex h-6 items-center gap-1 rounded-full bg-accent-soft px-2.5 font-mono text-[11px] font-medium tracking-[0.08em] text-accent uppercase">
            <Sparkles aria-hidden className="size-3" />
            {t('beta')}
          </span>
        </div>
        <p className="mt-2 max-w-xl text-[15px] leading-6 text-muted">{t('tagline')}</p>
        <dl className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 font-mono text-[11px] text-subtle">
          <Tele k={t('telemetry.model')} v={COPILOT_MODEL} />
          <Tele k={t('telemetry.regime')} v={t('telemetry.regimeValue')} />
          <Tele k={t('telemetry.checks')} v={String(CHECK_IDS.length)} />
          <Tele k={t('telemetry.ref')} v="(EU) 2023/956" />
        </dl>
      </div>
      <UsageMeter usage={usage} />
    </div>
  )
}

function Tele({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <dt className="text-subtle/80">{k}</dt>
      <dd className="text-muted">{v}</dd>
    </div>
  )
}

function UsageMeter({ usage }: { usage: CopilotUsageProps }) {
  const t = useTranslations('copilot')
  return (
    <div className="cp-glass w-full shrink-0 rounded-card p-4 lg:w-[280px]">
      <div className="flex items-center justify-between gap-2">
        <p className="text-label text-subtle">{t('usage.label')}</p>
        <span className="font-mono text-[11px] text-subtle tabular-nums">
          {usage.used}/{usage.limit}
        </span>
      </div>
      <p className="mt-1.5 text-body font-medium text-fg tabular-nums">
        {usage.remaining > 0 ? t('usage.left', { remaining: usage.remaining, limit: usage.limit }) : t('usage.none')}
      </p>
      <div className="mt-3 grid grid-cols-10 gap-1" aria-hidden>
        {Array.from({ length: usage.limit }, (_, i) => (
          <span
            key={i}
            className={cn(
              'h-1.5 rounded-full',
              i < usage.remaining ? 'bg-accent shadow-[0_0_8px_var(--accent)]' : 'bg-fg/10',
            )}
          />
        ))}
      </div>
      {usage.singleProduct ? <p className="mt-3 text-label leading-4 text-subtle">{t('usage.singleProduct')}</p> : null}
    </div>
  )
}

// ── Product picker ────────────────────────────────────────────────────────
function Picker({
  products,
  selected,
  onSelect,
  isLocked,
  lastScores,
}: {
  products: CopilotProductOption[]
  selected: string | null
  onSelect: (id: string) => void
  isLocked: (id: string) => boolean
  lastScores: Record<string, number>
}) {
  const t = useTranslations('copilot')
  const tc = useTranslations('common')
  const locale = useLocale()

  if (products.length === 0) {
    return (
      <div className="cp-glass grid place-items-center gap-2 rounded-card px-6 py-10 text-center">
        <p className="heading-sm text-fg">{t('picker.empty')}</p>
        <p className="text-caption text-muted">{t('picker.emptyHint')}</p>
        <Link
          href="/console/products"
          className={buttonClasses({ variant: 'secondary', size: 'sm', className: 'mt-2' })}
        >
          {t('picker.addProduct')}
        </Link>
      </div>
    )
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="heading-sm text-fg">{t('picker.title')}</h2>
        <p className="text-label text-subtle">{t('picker.description')}</p>
      </div>
      <div
        role="radiogroup"
        aria-label={t('picker.title')}
        className="grid max-h-[380px] gap-3 overflow-y-auto p-0.5 sm:grid-cols-2 xl:grid-cols-3"
      >
        {products.map((p) => {
          const locked = isLocked(p.id)
          const active = selected === p.id && !locked
          const score = lastScores[p.id]
          return (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={active}
              aria-disabled={locked || undefined}
              onClick={() => (locked ? undefined : onSelect(p.id))}
              className={cn(
                'group relative grid gap-3 rounded-card p-4 text-left transition-[box-shadow,background-color,opacity] duration-200 ease-forge',
                'cp-glass hover:bg-surface-2/80',
                active && 'cp-glow-accent bg-surface-2/90',
                locked && 'cursor-not-allowed opacity-60 hover:bg-transparent',
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-body font-medium text-fg">{pick(locale, p.name, p.nameZh)}</p>
                  <p className="mt-0.5 font-mono text-[12px] text-muted">
                    {[p.gradeEn, p.gradeGb].filter(Boolean).join(' / ')}
                  </p>
                </div>
                <span
                  className={cn(
                    'grid size-5 shrink-0 place-items-center rounded-full border transition-colors',
                    active ? 'border-accent bg-accent text-accent-fg' : 'border-strong',
                  )}
                  aria-hidden
                >
                  {active ? (
                    <Check className="size-3" strokeWidth={3} />
                  ) : locked ? (
                    <Lock className="size-2.5" />
                  ) : null}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-subtle">
                <span>{p.cnCode ? t('picker.cn', { cn: p.cnCode }) : t('picker.noCn')}</span>
                <span aria-hidden>·</span>
                <span>{tc(`routes.${p.route}`)}</span>
                {score !== undefined && !locked ? (
                  <>
                    <span aria-hidden>·</span>
                    <span className="text-accent">{t('picker.lastScore', { score })}</span>
                  </>
                ) : null}
              </div>
              {locked ? (
                <div className="flex items-center justify-between gap-2 border-t border-border pt-2.5">
                  <span className="inline-flex items-center gap-1.5 text-label text-muted">
                    <Lock aria-hidden className="size-3" />
                    {t('picker.locked')}
                  </span>
                  <Link
                    href="/console/upgrade"
                    onClick={(e) => e.stopPropagation()}
                    className="text-label font-medium text-accent hover:underline"
                  >
                    {t('picker.upgrade')}
                  </Link>
                </div>
              ) : null}
            </button>
          )
        })}
      </div>
    </div>
  )
}

// ── Scan stage ────────────────────────────────────────────────────────────
function ScanStage({
  phase,
  elapsed,
  report,
  product,
  runId,
  canRunAgain,
  onRunAgain,
  onBack,
}: {
  phase: Phase
  elapsed: number
  report: CopilotReport | null
  product: CopilotProductOption | null
  runId: string | null
  canRunAgain: boolean
  onRunAgain: () => void
  onBack: () => void
}) {
  const t = useTranslations('copilot')
  const done = phase === 'results'
  const scanning = phase === 'scanning' || phase === 'connecting'

  const states: LiveStatus[] = CHECK_IDS.map((id, i) => {
    if (!report || phase === 'connecting') return 'pending'
    const start = CHECK_START + i * CHECK_GAP
    if (elapsed < start) return 'pending'
    if (elapsed < start + CHECK_RUN) return 'running'
    return report.checks.find((c) => c.id === id)?.status ?? 'pass'
  })
  const finished = states.filter((s) => s === 'pass' || s === 'warning' || s === 'fail').length
  const progress = report ? easeOut(clamp01((elapsed - CHECK_START) / (LAST_DONE - CHECK_START))) : 0

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span
            className={cn(
              'cp-dot-live size-2 rounded-full',
              done ? 'bg-success text-success' : 'bg-accent text-accent',
            )}
            aria-hidden
          />
          <p className={cn('text-body font-medium', done ? 'text-fg' : 'cp-shimmer')} aria-live="polite">
            {done
              ? `${t('scan.done')} · ${report ? t('results.summary', report.counts) : ''}`
              : phase === 'connecting'
                ? t('scan.reading')
                : t('scan.stage')}
          </p>
        </div>
        <div className="flex items-center gap-3 font-mono text-[11px] text-subtle tabular-nums">
          <span>{t('scan.progress', { done: finished, total: CHECK_IDS.length })}</span>
          <div className="h-1 w-40 overflow-hidden rounded-full bg-fg/10">
            <div
              className="h-full rounded-full bg-accent shadow-[0_0_10px_var(--accent)]"
              style={{ width: `${(finished / CHECK_IDS.length) * 100}%`, transition: 'width 300ms var(--ease-fe)' }}
            />
          </div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="grid content-start gap-5 lg:col-span-5">
          <PassportCard product={product} report={report} scanning={scanning} done={done} />
          <div className="grid grid-cols-[auto_1fr] gap-3">
            <div className="cp-glass grid place-items-center gap-1.5 rounded-card px-4 py-3">
              <ScoreRing value={(report?.score ?? 0) * progress} size={104} stroke={7} label={t('scan.score')} glow />
              <p className="text-label text-subtle">{t('scan.score')}</p>
            </div>
            <ExposureMini report={report} progress={progress} />
          </div>
          {report ? <Reasoning report={report} elapsed={elapsed} done={done} /> : <ReasoningSkeleton />}
        </div>

        <div className="lg:col-span-7">
          <div className="cp-glass rounded-card">
            <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
              <p className="text-label font-medium text-muted">{t('scan.checksTitle')}</p>
              <p className="font-mono text-[11px] text-subtle">Reg. (EU) 2023/956 · 2023/1773</p>
            </div>
            <ol className="divide-y divide-border/70">
              {CHECK_IDS.map((id, i) => (
                <CheckRow key={id} index={i} id={id} state={states[i] ?? 'pending'} report={report} />
              ))}
            </ol>
          </div>
        </div>
      </div>

      {done && report ? (
        <div className="flex flex-col gap-3 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 self-start text-caption text-muted transition-colors hover:text-fg"
          >
            <ArrowLeft aria-hidden className="size-3.5" />
            {t('newCheck')}
          </button>
          <div className="flex flex-wrap items-center gap-2">
            {canRunAgain ? (
              <button type="button" onClick={onRunAgain} className={buttonClasses({ variant: 'secondary' })}>
                <RotateCcw aria-hidden />
                {t('runAgain')}
              </button>
            ) : null}
            {runId ? (
              <Link
                href={`/console/cbam/copilot/report/${runId}?print=1`}
                target="_blank"
                className={buttonClasses({ className: 'cp-glow-accent' })}
              >
                <FileText aria-hidden />
                {t('results.download')}
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}

function CheckRow({
  index,
  id,
  state,
  report,
}: {
  index: number
  id: (typeof CHECK_IDS)[number]
  state: LiveStatus
  report: CopilotReport | null
}) {
  const t = useTranslations('copilot')
  const settled = state === 'pass' || state === 'warning' || state === 'fail'
  const check = report?.checks.find((c) => c.id === id) ?? null
  return (
    <li
      className={cn(
        'relative grid grid-cols-[22px_18px_1fr_auto] items-start gap-x-2.5 px-4 py-2.5 transition-colors duration-300',
        state === 'running' && 'bg-accent-soft',
      )}
    >
      <span className="pt-px font-mono text-[11px] text-subtle/70 tabular-nums">
        {String(index + 1).padStart(2, '0')}
      </span>
      <StatusIcon status={state} className="mt-0.5" />
      <div className="min-w-0">
        <p className={cn('truncate text-[13px] leading-5', state === 'pending' ? 'text-subtle' : 'text-fg')}>
          {t(`checks.${id}.title`)}
        </p>
        <p
          className={cn(
            'h-4 truncate font-mono text-[11px] leading-4 text-subtle transition-opacity duration-300',
            settled ? 'opacity-100' : 'opacity-0',
          )}
        >
          {settled && check && report ? <Evidence report={report} checkId={id} /> : '·'}
        </p>
      </div>
      <span
        className={cn(
          'pt-px text-label font-medium',
          settled ? STATUS_TEXT[state] : state === 'running' ? 'text-accent' : 'text-subtle/70',
        )}
      >
        {t(`scan.status.${state}`)}
      </span>
    </li>
  )
}

function Evidence({ report, checkId }: { report: CopilotReport; checkId: (typeof CHECK_IDS)[number] }) {
  const tx = useCopilotText(report)
  const c = report.checks.find((x) => x.id === checkId)
  return <>{c ? tx.evidence(c) : null}</>
}

function PassportCard({
  product,
  report,
  scanning,
  done,
}: {
  product: CopilotProductOption | null
  report: CopilotReport | null
  scanning: boolean
  done: boolean
}) {
  const t = useTranslations('copilot')
  const tc = useTranslations('common')
  const locale = useLocale()
  const seed = useMemo(() => hashCells(product?.id ?? 'fe-trail'), [product?.id])
  if (!product) return null
  const lines: [string, string][] = [
    ['grade', [product.gradeEn, product.gradeGb].filter(Boolean).join(' / ')],
    ['cn', product.cnCode ?? '—'],
    ['route', tc(`routes.${product.route}`)],
    ['installation', report?.product.installationId ?? '········'],
  ]
  return (
    <div className="cp-glass relative overflow-hidden rounded-card p-4">
      {scanning ? <div aria-hidden className="cp-scanline" /> : null}
      <div className="relative flex gap-4">
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[10px] tracking-[0.12em] text-subtle uppercase">{t('scan.document')}</p>
          <p className="mt-1 truncate text-body font-medium text-fg">{pick(locale, product.name, product.nameZh)}</p>
          <dl className="mt-3 grid gap-1">
            {lines.map(([k, v]) => (
              <div key={k} className="grid grid-cols-[92px_1fr] gap-2 font-mono text-[11px] leading-4">
                <dt className="truncate text-subtle">{t(`report.${k}`)}</dt>
                <dd className="truncate text-muted">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="relative grid size-[76px] shrink-0 grid-cols-7 gap-[2px] self-center rounded-[6px] bg-fg/[0.04] p-1.5">
          {seed.map((on, i) => (
            <span key={i} className={cn('rounded-[1px]', on ? 'bg-fg/70' : 'bg-transparent')} />
          ))}
          {done ? (
            <span className="absolute -right-1.5 -bottom-1.5 grid size-6 place-items-center rounded-full bg-success text-canvas shadow-[0_0_12px_var(--success)]">
              <Check className="size-3.5" strokeWidth={3} aria-hidden />
            </span>
          ) : null}
        </div>
      </div>
    </div>
  )
}

/** Deterministic 7×7 QR-like pattern from a string (decorative). */
function hashCells(s: string): boolean[] {
  let h = 2166136261
  const out: boolean[] = []
  for (let i = 0; i < 49; i++) {
    h ^= s.charCodeAt(i % s.length) + i
    h = Math.imul(h, 16777619)
    const r = Math.floor(i / 7)
    const c = i % 7
    const finder = (r < 2 && c < 2) || (r < 2 && c > 4) || (r > 4 && c < 2)
    out.push(finder || ((h >>> 0) & 3) === 0 || ((h >>> 0) & 5) === 1)
  }
  return out
}

function ExposureMini({ report, progress }: { report: CopilotReport | null; progress: number }) {
  const t = useTranslations('copilot')
  const locale = useLocale()
  const eur = (v: number) =>
    new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(v)
  const net = report ? report.exposure.netEur * progress : 0
  const tons = report ? report.exposure.totalEmbeddedT * progress : 0
  return (
    <div className="cp-glass grid content-between gap-2 rounded-card p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-label text-subtle">{t('scan.exposure')}</p>
        <span className="rounded-full border border-warning/30 px-1.5 font-mono text-[10px] leading-4 text-warning">
          {t('scan.illustrative')}
        </span>
      </div>
      <p className="text-[26px] leading-8 font-medium tracking-tight text-fg tabular-nums">{eur(net)}</p>
      <p className="font-mono text-[11px] text-subtle tabular-nums">
        {new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(tons)} t CO₂e
        {report ? ` · €${report.exposure.certPriceEur}/t` : ''}
      </p>
    </div>
  )
}

function Reasoning({ report, elapsed, done }: { report: CopilotReport; elapsed: number; done: boolean }) {
  const t = useTranslations('copilot')
  const tx = useCopilotText(report)
  const lines = tx.reasoning()
  const totalChars = lines.reduce((s, l) => s + l.length, 0)
  const shown = done
    ? totalChars
    : Math.floor(totalChars * clamp01((elapsed - STREAM_FROM) / (STREAM_TO - STREAM_FROM)))

  let budget = shown
  const visible: { text: string; full: boolean }[] = []
  for (const l of lines) {
    if (budget <= 0) break
    const take = Math.min(l.length, budget)
    visible.push({ text: l.slice(0, take), full: take === l.length })
    budget -= take
  }

  return (
    <div className="cp-glass rounded-card">
      <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
        <p className="inline-flex items-center gap-1.5 text-label font-medium text-muted">
          <Sparkles aria-hidden className="size-3.5 text-accent" />
          {t('scan.reasoning')}
        </p>
        <span className="font-mono text-[10px] text-subtle">{t('scan.simulated')}</span>
      </div>
      <ol className="grid min-h-[150px] gap-1.5 px-4 py-3 text-[12.5px] leading-5 text-muted" aria-hidden={!done}>
        {visible.map((v, i) => {
          const last = i === visible.length - 1
          return (
            <li key={i} className="grid grid-cols-[14px_1fr] gap-1.5">
              <span className="font-mono text-[11px] text-accent/80">›</span>
              <span className={cn(v.full && !last ? 'text-subtle' : 'text-fg/90')}>
                {v.text}
                {last && !done ? <span className="cp-caret" aria-hidden /> : null}
              </span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

function ReasoningSkeleton() {
  const t = useTranslations('copilot')
  return (
    <div className="cp-glass rounded-card">
      <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
        <p className="inline-flex items-center gap-1.5 text-label font-medium text-muted">
          <Sparkles aria-hidden className="size-3.5 text-accent" />
          {t('scan.reasoning')}
        </p>
        <span className="font-mono text-[10px] text-subtle">{t('scan.simulated')}</span>
      </div>
      <div className="grid min-h-[150px] content-start gap-2 px-4 py-3">
        <span className="cp-shimmer text-[12.5px]">{t('scan.reading')}…</span>
        <span className="cp-caret" aria-hidden />
      </div>
    </div>
  )
}
