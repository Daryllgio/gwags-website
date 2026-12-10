/* Applies pending database migrations to PRODUCTION as the first step of a
   Vercel production build, so new code never goes live against a database
   that hasn't been updated for it.

   - Runs only when VERCEL_ENV is "production". Local builds and Vercel
     preview deployments skip it.
   - If a migration fails, the build fails and Vercel keeps the current
     version live.
   - Uses the same drizzle.__drizzle_migrations table as `npm run
     db:migrate:prod`, so manual and automatic runs stay in sync.
   - Never prints the connection string, only the host. */
import { neon } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-http'
import { migrate } from 'drizzle-orm/neon-http/migrator'

if (process.env.VERCEL_ENV !== 'production') {
  console.log('[migrate-on-deploy] Not a Vercel production build: skipping migrations.')
  process.exit(0)
}

// Neon's direct (unpooled) URL is preferred for schema changes.
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL
if (!url) {
  console.error('[migrate-on-deploy] No DATABASE_URL_UNPOOLED or DATABASE_URL in the production environment. Failing the build.')
  process.exit(1)
}

// Same safeguard as drizzle.config.prod.ts: never treat the dev branch as production.
if (url.includes('ep-restless-tooth-b8ftpe2l')) {
  console.error('[migrate-on-deploy] The production DATABASE_URL points at the DEVELOPMENT branch. Failing the build.')
  process.exit(1)
}

const host = url.replace(/^postgres(ql)?:\/\/[^@]*@/, '').replace(/[/?].*$/, '')
console.log(`[migrate-on-deploy] Applying pending migrations to ${host} ...`)

try {
  await migrate(drizzle(neon(url)), { migrationsFolder: './drizzle' })
  console.log('[migrate-on-deploy] Database is up to date.')
} catch (err) {
  console.error('[migrate-on-deploy] Migration failed. The deploy is stopped and the current version stays live.')
  console.error(err instanceof Error ? err.message : err)
  process.exit(1)
}
