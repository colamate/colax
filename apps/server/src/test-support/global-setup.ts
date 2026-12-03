import { seedTestDatabase } from './database.js'

/**
 * vitest global setup: seed once, before any worker starts. Kept out of
 * per-file setup so parallel workers never re-seed concurrently.
 */
export async function setup(): Promise<void> {
  await seedTestDatabase()
}
