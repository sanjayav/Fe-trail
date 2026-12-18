'use client'

import { BadgeCheck, Factory, Mountain, QrCode, Truck } from 'lucide-react'
import Link from 'next/link'
import { useRef, type ReactNode, type RefObject } from 'react'
import { AnimatedBeam } from '@/components/motion/animated-beam'
import { cn } from '@/lib/cn'

export interface MapNode {
  id: string
  name: string
  sub: string
}

export interface SupplyMapProps {
  tier2: MapNode[]
  tier1: MapNode[]
  mill: MapNode
  passport: { upi: string; href: string } | null
  labels: { tier2: string; tier1: string; mill: string; passport: string; signed: string; noPassport: string }
}

/**
 * Live supply-chain mini map for the dashboard: tier 2 → tier 1 → mill → passport,
 * joined by animated beams (Magic UI pattern). Names are the tenant's real parties.
 */
export function SupplyMap({ tier2, tier1, mill, passport, labels }: SupplyMapProps) {
  const container = useRef<HTMLDivElement>(null)
  const t2 = useRef<(HTMLDivElement | null)[]>([])
  const t1 = useRef<(HTMLDivElement | null)[]>([])
  const millRef = useRef<HTMLDivElement>(null)
  const ppRef = useRef<HTMLDivElement>(null)

  const refOf = (arr: RefObject<(HTMLDivElement | null)[]>, i: number): RefObject<HTMLDivElement | null> => ({
    get current() {
      return arr.current[i] ?? null
    },
  })

  return (
    <div ref={container} className="relative grid grid-cols-4 items-center gap-3 sm:gap-6">
      {tier2.map((_, i) =>
        tier1.length ? (
          <AnimatedBeam
            key={`b2-${i}`}
            containerRef={container}
            fromRef={refOf(t2, i)}
            toRef={refOf(t1, i % tier1.length)}
            curvature={i % 2 ? -18 : 18}
            delay={i * 0.6}
          />
        ) : null,
      )}
      {tier1.map((_, i) => (
        <AnimatedBeam
          key={`b1-${i}`}
          containerRef={container}
          fromRef={refOf(t1, i)}
          toRef={millRef}
          curvature={(i - (tier1.length - 1) / 2) * -22}
          delay={0.4 + i * 0.5}
        />
      ))}
      <AnimatedBeam containerRef={container} fromRef={millRef} toRef={ppRef} delay={1.4} duration={2.6} />

      <Column label={labels.tier2}>
        {tier2.map((n, i) => (
          <Node key={n.id} innerRef={(el) => void (t2.current[i] = el)} icon={<Mountain />} node={n} />
        ))}
      </Column>
      <Column label={labels.tier1}>
        {tier1.map((n, i) => (
          <Node key={n.id} innerRef={(el) => void (t1.current[i] = el)} icon={<Truck />} node={n} />
        ))}
      </Column>
      <Column label={labels.mill}>
        <Node innerRef={(el) => void (millRef.current = el)} icon={<Factory />} node={mill} strong />
      </Column>
      <Column label={labels.passport}>
        <div
          ref={ppRef}
          className="relative z-10 rounded-[12px] bg-[linear-gradient(160deg,color-mix(in_oklab,var(--accent)_26%,var(--surface)),var(--surface))] p-2.5 shadow-[0_0_32px_-8px_var(--glow)] ring-1 ring-accent/40 sm:p-3"
        >
          <span className="mb-2 grid size-8 place-items-center rounded-[9px] bg-accent text-accent-fg shadow-[0_0_16px_var(--glow)] [&_svg]:size-4">
            <QrCode aria-hidden />
          </span>
          {passport ? (
            <Link href={passport.href} className="block min-w-0 hover:underline">
              <span className="block truncate font-mono text-[11px] text-fg sm:text-[11.5px]">{passport.upi}</span>
            </Link>
          ) : (
            <span className="block truncate text-[11.5px] text-muted">{labels.noPassport}</span>
          )}
          {passport ? (
            <span className="mt-1 hidden items-center gap-1 text-[11px] font-medium text-success sm:inline-flex">
              <BadgeCheck className="size-3" aria-hidden />
              {labels.signed}
            </span>
          ) : null}
        </div>
      </Column>
    </div>
  )
}

function Column({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col justify-center gap-3">
      <p className="truncate text-[10.5px] font-semibold tracking-[0.08em] text-subtle uppercase">{label}</p>
      {children}
    </div>
  )
}

function Node({
  node,
  icon,
  innerRef,
  strong,
}: {
  node: MapNode
  icon: ReactNode
  innerRef: (el: HTMLDivElement | null) => void
  strong?: boolean
}) {
  return (
    <div
      ref={innerRef}
      className={cn(
        'relative z-10 flex min-w-0 flex-col items-start gap-1.5 rounded-[11px] bg-surface-2/90 p-2 ring-1 ring-border backdrop-blur sm:flex-row sm:items-center sm:gap-2.5 sm:p-2.5',
        strong && 'shadow-[0_0_24px_-10px_var(--glow)] ring-strong',
      )}
    >
      <span
        className={cn(
          'grid size-7 shrink-0 place-items-center rounded-[8px] ring-1 ring-border sm:size-8 [&_svg]:size-3.5',
          strong ? 'bg-accent-soft text-accent' : 'bg-surface text-muted',
        )}
        aria-hidden
      >
        {icon}
      </span>
      <span className="block w-full min-w-0">
        <span className="block truncate text-[11px] leading-4 font-medium text-fg sm:text-[12.5px]">{node.name}</span>
        <span className="hidden truncate text-[11px] leading-4 text-subtle sm:block">{node.sub}</span>
      </span>
    </div>
  )
}
