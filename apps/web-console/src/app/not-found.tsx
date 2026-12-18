import Link from 'next/link'

/** Root 404 — keeps unknown routes on the obsidian theme instead of Next's white default. */
export default function NotFound() {
  return (
    <main className="page mx-auto grid min-h-[70vh] place-items-center text-center">
      <div>
        <p className="page-eyebrow">404</p>
        <h1 className="page-title mt-2">Page not found</h1>
        <p className="page-lede mx-auto">The link may be out of date, or you may not have access.</p>
        <div className="mt-6 flex justify-center gap-2">
          <Link href="/console/overview" className="btn-primary">
            Go to the console
          </Link>
          <Link href="/" className="btn-ghost">
            Home
          </Link>
        </div>
      </div>
    </main>
  )
}
