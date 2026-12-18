/* eslint-disable no-console -- CLI script: progress output is the point */
/**
 * Wipe every Fe Trail table (TRUNCATE … RESTART IDENTITY CASCADE).
 * Run: tsx --conditions=react-server --env-file=.env.local src/server/db/reset.ts
 */
import { getTableName, is, sql } from 'drizzle-orm'
import { PgTable } from 'drizzle-orm/pg-core'
import { db } from './client'
import * as schema from './schema'

async function main() {
  const names: string[] = []
  for (const v of Object.values(schema) as unknown[]) {
    if (is(v, PgTable)) names.push(getTableName(v))
  }
  if (!names.length) throw new Error('no tables found in schema')
  const list = names.map((n) => `"${n.replace(/"/g, '""')}"`).join(', ')
  await db.execute(sql.raw(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`))
  console.log(`✓ truncated ${names.length} tables: ${names.join(', ')}`)
}

main()
  .catch((err: unknown) => {
    console.error('✗ reset failed', err)
    process.exitCode = 1
  })
  .finally(async () => {
    await db.$client.end({ timeout: 5 })
  })
