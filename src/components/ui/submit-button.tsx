'use client'

import type { ReactNode } from 'react'
import { useFormStatus } from 'react-dom'
import { Button, type ButtonProps } from './button'

export interface SubmitButtonProps extends Omit<ButtonProps, 'type' | 'loading'> {
  /** label shown while the form action is pending */
  pendingLabel?: ReactNode
}

export function SubmitButton({ children, pendingLabel, disabled, ...rest }: SubmitButtonProps) {
  const { pending } = useFormStatus()
  return (
    <Button type="submit" loading={pending} disabled={disabled} {...rest}>
      {pending && pendingLabel ? pendingLabel : children}
    </Button>
  )
}
