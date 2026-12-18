'use client'

import { Compass } from 'lucide-react'
import { startTour } from '@/components/guide/store'
import type { TourId } from '@/domain/tours'

/** Starts a GUIDE tour from the dashboard checklist. */
export function TourButton({ tour, label }: { tour: TourId; label: string }) {
  return (
    <button
      type="button"
      onClick={() => startTour(tour)}
      className="inline-flex items-center gap-1.5 rounded-control px-1.5 py-1 text-caption font-medium text-accent transition-colors hover:bg-accent-soft"
    >
      <Compass className="size-3.5" aria-hidden />
      {label}
    </button>
  )
}
