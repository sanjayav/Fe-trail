'use client'

import { useRouter } from 'next/navigation'
import { useState, type ReactNode } from 'react'
import { Sheet } from '@/components/ui'

/** Route-driven sheet: opened by `?dp=<id>`, closing navigates back to the list URL. */
export function LineageSheet({
  title,
  description,
  closeHref,
  children,
}: {
  title: ReactNode
  description?: ReactNode
  closeHref: string
  children: ReactNode
}) {
  const router = useRouter()
  const [open, setOpen] = useState(true)
  return (
    <Sheet
      open={open}
      size="lg"
      title={title}
      description={description}
      onOpenChange={(o) => {
        setOpen(o)
        if (!o) router.push(closeHref, { scroll: false })
      }}
    >
      {children}
    </Sheet>
  )
}
