import { closeDatabase, runMigrations } from './migrate.js'

try {
  await runMigrations()
  console.log('[db] migrations applied')
} finally {
  await closeDatabase()
}
