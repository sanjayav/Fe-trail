'use client'

import { MotionConfig } from 'motion/react'
import type { ReactNode } from 'react'
import { Toaster } from 'sonner'

export function Providers({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      {children}
      <Toaster
        position="bottom-right"
        closeButton
        gap={10}
        toastOptions={{
          style: {
            background: 'var(--glass-bg)',
            backdropFilter: 'blur(16px) saturate(1.5)',
            WebkitBackdropFilter: 'blur(16px) saturate(1.5)',
            color: 'var(--fg)',
            border: '1px solid var(--border)',
            borderRadius: '12px',
            boxShadow: 'var(--highlight), var(--elev-lg)',
            fontFamily: 'var(--font-sans-stack)',
            fontSize: '13.5px',
            padding: '12px 14px',
          },
          classNames: {
            description: '!text-muted',
            success: '[&_[data-icon]]:!text-success',
            error: '[&_[data-icon]]:!text-danger',
            warning: '[&_[data-icon]]:!text-warning',
            info: '[&_[data-icon]]:!text-info',
          },
        }}
      />
    </MotionConfig>
  )
}
