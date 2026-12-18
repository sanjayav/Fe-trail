'use client'

import { Factory, Mountain, Recycle, Ship, type LucideIcon } from 'lucide-react'
import { useRef, type RefObject } from 'react'
import { AnimatedBeam } from '@/components/motion/animated-beam'
import { cn } from '@/lib/cn'

export interface NetworkBeamsProps {
  labels: { ore: string; pellets: string; scrap: string; mill: string; buyer: string }
}

/** Landing bento: suppliers → mill → buyer, joined by animated beams. Illustrative only. */
export function NetworkBeams({ labels }: NetworkBeamsProps) {
  const container = useRef<HTMLDivElement>(null)
  const left = useRef<(HTMLDivElement | null)[]>([])
  const mill = useRef<HTMLDivElement>(null)
  const buyer = useRef<HTMLDivElement>(null)

  const refOf = (i: number): RefObject<HTMLDivElement | null> => ({
    get current() {
      return left.current[i] ?? null
    },
  })

  const sources: { key: string; label: string; icon: LucideIcon }[] = [
    { key: 'ore', label: labels.ore, icon: Mountain },
    { key: 'pellets', label: labels.pellets, icon: Factory },
    { key: 'scrap', label: labels.scrap, icon: Recycle },
  ]

  return (
    <div ref={container} className="relative grid grid-cols-[1fr_auto_1fr] items-center gap-6 py-2">
      {sources.map((s, i) => (
        <AnimatedBeam
          key={s.key}
          containerRef={container}
          fromRef={refOf(i)}
          toRef={mill}
          curvature={(i - 1) * -26}
          delay={i * 0.5}
        />
      ))}
      <AnimatedBeam containerRef={container} fromRef={mill} toRef={buyer} delay={1.5} duration={2.6} />

      <div className="flex flex-col gap-3">
        {sources.map((s, i) => (
          <div
            key={s.key}
            ref={(el) => {
              left.current[i] = el
            }}
            className="relative z-10 flex w-fit items-center gap-2 rounded-[10px] border border-border bg-surface px-2.5 py-1.5 shadow-xs"
          >
            <s.icon className="size-3.5 text-muted" strokeWidth={1.75} aria-hidden />
            <span className="text-[12.5px] whitespace-nowrap text-fg">{s.label}</span>
          </div>
        ))}
      </div>

      <Node ref={mill} icon={Factory} label={labels.mill} strong />

      <div className="flex justify-end">
        <Node ref={buyer} icon={Ship} label={labels.buyer} />
      </div>
    </div>
  )
}

function Node({
  ref,
  icon: Icon,
  label,
  strong,
}: {
  ref: RefObject<HTMLDivElement | null>
  icon: LucideIcon
  label: string
  strong?: boolean
}) {
  return (
    <div ref={ref} className="relative z-10 flex flex-col items-center gap-2">
      <span
        className={cn(
          'grid place-items-center rounded-[14px] border shadow-sm',
          strong
            ? 'size-14 border-accent/40 bg-[linear-gradient(180deg,var(--accent-hi),var(--accent))] text-white shadow-[var(--elev-glow)]'
            : 'size-11 border-border bg-surface text-fg',
        )}
      >
        <Icon className={strong ? 'size-6' : 'size-[18px]'} strokeWidth={1.6} aria-hidden />
      </span>
      <span className="text-[12px] font-medium whitespace-nowrap text-muted">{label}</span>
    </div>
  )
}
