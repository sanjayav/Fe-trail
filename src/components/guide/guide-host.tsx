'use client'

import { useEffect, useId } from 'react'
import { isTypingTarget } from './dom'
import { GuidePanel } from './guide-panel'
import { openGuide, useGuide, useHostClaim, useHydrateGuide } from './store'
import { TourRunner } from './tour-runner'
import { useGuideContext } from './use-guide-context'
import { WelcomeModal } from './welcome-modal'

/**
 * Singletons shared by every guide entry point (palette, launcher): the guide
 * panel, the tour runner, the first-visit welcome modal and the "?" shortcut. Whichever guide
 * component mounts first hosts them, so mounting any one of them is enough.
 */
export function GuideHost() {
  const id = useId()
  useHydrateGuide()
  const isHost = useHostClaim(id)
  return isHost ? <HostContent /> : null
}

function HostContent() {
  const ctx = useGuideContext()
  const blocked = useGuide((s) => s.paletteOpen || s.panelOpen || s.tour !== null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (blocked || e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return
      if (e.key === '?') {
        if (document.querySelector('[aria-modal="true"]')) return
        e.preventDefault()
        openGuide('page')
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [blocked])

  return (
    <>
      <GuidePanel ctx={ctx} />
      <TourRunner ctx={ctx} />
      <WelcomeModal ctx={ctx} />
    </>
  )
}
