import './copilot.css'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { ArrowRight, ScanLine, Sparkles } from 'lucide-react'
import { buttonClasses } from '@/components/ui'

/** "CBAM Copilot · Beta" promo strip for the CBAM overview page. */
export async function CopilotPromo() {
  const t = await getTranslations('copilot')
  return (
    <section
      data-theme="dark"
      className="cp-beam relative mb-6 overflow-hidden rounded-[14px] bg-canvas text-fg shadow-md"
      aria-labelledby="copilot-promo-title"
    >
      <div aria-hidden className="cp-grid absolute inset-0" />
      <div aria-hidden className="cp-aurora opacity-60" />
      <div className="relative flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex min-w-0 items-start gap-3.5">
          <span className="cp-glow-accent mt-0.5 grid size-9 shrink-0 place-items-center rounded-control bg-accent-soft text-accent">
            <ScanLine aria-hidden className="size-[18px]" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="copilot-promo-title" className="cp-title heading-md">
                {t('promo.title')}
              </h2>
              <span className="inline-flex h-5 items-center gap-1 rounded-full bg-accent-soft px-2 font-mono text-[10px] font-medium tracking-[0.08em] text-accent uppercase">
                <Sparkles aria-hidden className="size-2.5" />
                {t('beta')}
              </span>
            </div>
            <p className="mt-0.5 max-w-2xl text-caption text-muted">{t('promo.body')}</p>
          </div>
        </div>
        <Link
          href="/console/cbam/copilot"
          className={buttonClasses({ className: 'cp-glow-accent self-start sm:self-center' })}
        >
          {t('promo.cta')}
          <ArrowRight aria-hidden />
        </Link>
      </div>
    </section>
  )
}
