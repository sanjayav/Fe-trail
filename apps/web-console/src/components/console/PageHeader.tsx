/**
 * Console page header · title, one-line lede, right-aligned actions.
 * Mirrors the Overview reference (`.page-title` / `.page-lede`).
 */
export function PageHeader({
  title,
  lede,
  actions,
  eyebrow,
}: {
  title: React.ReactNode
  lede?: React.ReactNode
  actions?: React.ReactNode
  eyebrow?: React.ReactNode
}) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow ? <p className="page-eyebrow mb-1">{eyebrow}</p> : null}
        <h1 className="page-title">{title}</h1>
        {lede ? <p className="page-lede">{lede}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  )
}
