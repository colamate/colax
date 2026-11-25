import { buildApp } from '../app.js'
import { closeDatabase, runMigrations } from '../db/migrate.js'
import { seedDatabase } from '../db/seed.js'

export async function prepareDatabase(): Promise<void> {
  await runMigrations()
  await seedDatabase()
}

export async function closeTestDatabase(): Promise<void> {
  await closeDatabase()
}

export async function buildTestApp() {
  return buildApp()
}
