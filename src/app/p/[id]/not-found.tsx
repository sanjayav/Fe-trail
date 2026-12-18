/** Unknown or unpublished UPI — bilingual, so whoever scanned the code can read it. */
import { SearchX } from 'lucide-react'
import { platformBaseUrl } from '@/lib/site'
import { passportT } from '../i18n'

export default function PassportNotFound() {
  const langs = [
    { locale: 'zh-CN' as const, t: passportT('zh-CN') },
    { locale: 'en' as const, t: passportT('en') },
  ]
  return (
    <main className="pp-root mx-auto flex min-h-dvh max-w-[560px] flex-col justify-center gap-10 px-6 py-16">
      <SearchX aria-hidden size={28} className="text-subtle" />
      {langs.map(({ locale, t }, i) => (
        <section key={locale} lang={locale} className="grid gap-3">
          {i === 0 ? (
            <h1 className="display-md text-fg">{t('notFound.title')}</h1>
          ) : (
            <h2 className="display-md text-fg">{t('notFound.title')}</h2>
          )}
          <p className="text-body text-muted">{t('notFound.body')}</p>
        </section>
      ))}
      <a
        href={`${platformBaseUrl()}/`}
        className="text-caption font-medium text-accent underline decoration-1 underline-offset-4"
      >
        Fe Trail →
      </a>
    </main>
  )
}
