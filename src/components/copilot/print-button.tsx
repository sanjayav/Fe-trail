'use client'

import { useEffect } from 'react'
import { Printer } from 'lucide-react'
import { Button } from '@/components/ui'

/** Print / save-as-PDF button; `auto` opens the print dialog once on load (from "Download report"). */
export function PrintButton({ label, auto = false }: { label: string; auto?: boolean }) {
  useEffect(() => {
    if (!auto) return
    const id = window.setTimeout(() => window.print(), 600)
    return () => window.clearTimeout(id)
  }, [auto])
  return (
    <Button onClick={() => window.print()}>
      <Printer aria-hidden />
      {label}
    </Button>
  )
}
