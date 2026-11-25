import { resolve } from 'node:path'

import { migrate } from 'drizzle-orm/mysql2/migrator'

import { db, pool } from './client.js'

export const MIGRATIONS_FOLDER = resolve(import.meta.dirname, '../../drizzle')

export async function runMigrations(): Promise<void> {
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER })
}

export async function closeDatabase(): Promise<void> {
  await pool.end()
}
