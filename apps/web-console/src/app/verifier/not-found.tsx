import type { Route } from 'next'
import Link from 'next/link'

import { BlockEmpty, Panel } from '@/components/portal/PageParts'

/**
 * Not-found boundary for the verifier surface (e.g. a credential id that
 * isn't yours). Without it `notFound()` bubbles to Next's default 404, which
 * paints a white page outside the obsidian shell.
 */
export default function VerifierNotFound() {
  return (
    <div className="page">
      <Panel>
        <BlockEmpty
          title="Credential not found"
          hint="It may have been issued under a different verifier DID, or the link is out of date."
          action={
            <Link href={'/verifier/credentials' as Route} className="btn-ghost">
              Back to my credentials
            </Link>
          }
        />
      </Panel>
    </div>
  )
}
