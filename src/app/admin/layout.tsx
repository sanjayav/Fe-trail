import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'
import { AdminShell } from '@/components/shell/admin-shell'
import { requirePlatform } from '@/server/auth/session'

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await requirePlatform()
  const t = await getTranslations('shell.admin')
  const isOwner = user.platformRole === 'owner'
  return (
    <AdminShell
      user={{ name: user.name, email: user.email }}
      label={isOwner ? t('owner') : t('partner')}
      sublabel={isOwner ? t('ownerSub') : t('partnerSub')}
    >
      {children}
    </AdminShell>
  )
}
