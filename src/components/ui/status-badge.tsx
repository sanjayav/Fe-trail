import {
  BadgeCheck,
  Ban,
  CheckCircle2,
  Circle,
  CircleDashed,
  CircleDot,
  Clock,
  FileEdit,
  Hourglass,
  Mail,
  MessageCircle,
  PauseCircle,
  Rocket,
  Send,
  ShieldCheck,
  Sparkles,
  Target,
  UserCheck,
  XCircle,
  type LucideIcon,
} from 'lucide-react'
import { useTranslations } from 'next-intl'
import { Badge, type Tone } from './badge'

/**
 * Every lifecycle state in the schema → tone + icon. Labels come from
 * `common.status.<state>`. Status is never colour-only: icon + text always.
 */
export const STATUS_STYLE: Record<string, { tone: Tone; icon: LucideIcon }> = {
  // passports (PassportState)
  draft: { tone: 'neutral', icon: FileEdit },
  in_review: { tone: 'warning', icon: Clock },
  approved: { tone: 'info', icon: CheckCircle2 },
  published: { tone: 'success', icon: BadgeCheck },
  suspended: { tone: 'warning', icon: PauseCircle },
  revoked: { tone: 'danger', icon: Ban },
  // tasks (TaskStatus)
  open: { tone: 'accent', icon: CircleDot },
  submitted: { tone: 'info', icon: Send },
  accepted: { tone: 'success', icon: CheckCircle2 },
  rejected: { tone: 'danger', icon: XCircle },
  // parties (PartyStatus)
  invited: { tone: 'neutral', icon: Mail },
  onboarding: { tone: 'info', icon: Hourglass },
  active: { tone: 'success', icon: CheckCircle2 },
  // leads (LeadStatus)
  new: { tone: 'accent', icon: Sparkles },
  contacted: { tone: 'info', icon: MessageCircle },
  qualified: { tone: 'info', icon: Target },
  trial_provisioned: { tone: 'success', icon: Rocket },
  converted: { tone: 'success', icon: BadgeCheck },
  lost: { tone: 'neutral', icon: XCircle },
  // data verification (Verification)
  unverified: { tone: 'neutral', icon: CircleDashed },
  self_declared: { tone: 'info', icon: UserCheck },
  reviewed: { tone: 'success', icon: CheckCircle2 },
  third_party_verified: { tone: 'success', icon: ShieldCheck },
  // generic
  pending: { tone: 'warning', icon: Hourglass },
  expired: { tone: 'neutral', icon: Clock },
  inactive: { tone: 'neutral', icon: Circle },
  archived: { tone: 'neutral', icon: Circle },
  trial: { tone: 'warning', icon: Hourglass },
  full: { tone: 'success', icon: BadgeCheck },
}

function humanize(s: string): string {
  const t = s.replace(/[_-]+/g, ' ').trim()
  return t.charAt(0).toUpperCase() + t.slice(1)
}

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const t = useTranslations('common.status')
  const style = STATUS_STYLE[status] ?? { tone: 'neutral' as const, icon: Circle }
  const label = t.has(status) ? t(status) : humanize(status)
  return (
    <Badge tone={style.tone} icon={style.icon} className={className}>
      {label}
    </Badge>
  )
}
