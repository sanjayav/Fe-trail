import 'server-only'
import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import * as schema from './schema'

const url = process.env.DATABASE_URL
if (!url) throw new Error('DATABASE_URL is not set')

// One pooled client per server instance. `prepare: false` keeps us compatible
// with transaction-mode poolers (Neon pooler today, Supavisor later).
const globalForDb = globalThis as unknown as { __feTrailSql?: ReturnType<typeof postgres> }
const sqlClient = globalForDb.__feTrailSql ?? postgres(url, { prepare: false, max: 5, idle_timeout: 20 })
if (process.env.NODE_ENV !== 'production') globalForDb.__feTrailSql = sqlClient

export const db = drizzle(sqlClient, { schema })
export type Db = typeof db
export { schema }
