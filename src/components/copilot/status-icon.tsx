import { AlertTriangle, CheckCircle2, Circle, Loader2, XCircle } from 'lucide-react'
import { cn } from '@/lib/cn'
import type { CheckStatus } from '@/domain/copilot-script'

export type LiveStatus = CheckStatus | 'pending' | 'running'

export const STATUS_TEXT: Record<CheckStatus, string> = {
  pass: 'text-success',
  warning: 'text-warning',
  fail: 'text-danger',
}
export const STATUS_SOFT: Record<CheckStatus, string> = {
  pass: 'bg-success-soft border-success/25 text-success',
  warning: 'bg-warning-soft border-warning/30 text-warning',
  fail: 'bg-danger-soft border-danger/30 text-danger',
}

export function StatusIcon({ status, className }: { status: LiveStatus; className?: string }) {
  const cls = cn('size-4 shrink-0', className)
  switch (status) {
    case 'pending':
      return <Circle className={cn(cls, 'text-subtle/60')} strokeWidth={1.75} aria-hidden />
    case 'running':
      return <Loader2 className={cn(cls, 'animate-spin text-accent')} aria-hidden />
    case 'pass':
      return <CheckCircle2 className={cn(cls, 'text-success')} aria-hidden />
    case 'warning':
      return <AlertTriangle className={cn(cls, 'text-warning')} aria-hidden />
    case 'fail':
      return <XCircle className={cn(cls, 'text-danger')} aria-hidden />
  }
}
