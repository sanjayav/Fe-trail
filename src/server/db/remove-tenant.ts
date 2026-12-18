/* eslint-disable no-console -- CLI script: progress output is the point */
/**
 * Remove one tenant and everything it owns, by slug. Dry run unless `--confirm`.
 *
 *   tsx --conditions=react-server --env-file=.env.local src/server/db/remove-tenant.ts <slug>            # preview
 *   tsx --conditions=react-server --env-file=.env.local src/server/db/remove-tenant.ts <slug> --confirm  # delete
 *
 * Deletes every row in every table with a `tenant_id` (discovered at run time), the
 * tenant's audit chain, users whose only membership was this tenant (never platform
 * staff) and the tenant row. Leads are unlinked, platform events are kept.
 * See src/server/demo/purge.ts.
 */
import { previewPurge, purgeTenant, type PurgeReport } from '@/server/demo/purge'

function print(r: PurgeReport): void {
  const entries = Object.entries(r.rows)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
  const total = entries.reduce((a, [, n]) => a + n, 0)
  const width = Math.max(10, ...entries.map(([t]) => t.length))
  for (const [table, n] of entries) console.log(`  ${table.padEnd(width)}  ${String(n).padStart(7)}`)
  console.log(`  ${'─'.repeat(width)}  ${'─'.repeat(7)}`)
  console.log(`  ${'rows'.padEnd(width)}  ${String(total).padStart(7)}`)
  console.log(`  users removed (only member of this tenant): ${r.users.length}`)
  for (const u of r.users) console.log(`    ${u.email}`)
  console.log(`  leads unlinked: ${r.leadsUnlinked}`)
}

async function main(): Promise<number> {
  const args = process.argv.slice(2)
  const confirm = args.includes('--confirm')
  const slug = args.find((a) => !a.startsWith('--'))
  if (!slug) {
    console.error('usage: remove-tenant <slug> [--confirm]')
    return 2
  }
  const preview = await previewPurge({ slug })
  if (!preview.tenant) {
    console.error(`✗ no tenant with slug "${slug}"`)
    return 1
  }
  const { tenant } = preview
  console.log(
    `${confirm ? 'Removing' : 'Dry run for'} tenant ${tenant.slug} · ${tenant.name} (${tenant.kind}) · ${tenant.id}`,
  )
  if (!confirm) {
    print(preview)
    console.log('\nNothing was deleted. Re-run with --confirm to remove this tenant.')
    return 0
  }
  const done = await purgeTenant({ id: tenant.id })
  print(done)
  console.log(`\n✓ tenant ${tenant.slug} removed`)
  return 0
}

main()
  .then((code) => process.exit(code))
  .catch((err: unknown) => {
    console.error('✗ remove-tenant failed:', err)
    process.exit(1)
  })
