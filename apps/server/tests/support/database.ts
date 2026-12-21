/**
 * @name database.ts
 * @description Per-file preparation. Migrations are idempotent and cheap once applied; the
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { buildApp } from '../../src/servers/biz/app.js'
import {
  applyMigrations,
  closeDatabase,
  withSchemaLock,
} from '../../src/servers/common/database/migrate.js'
import { seedDatabase } from '../../src/servers/common/database/seed.js'

/**
 * Per-file preparation. Migrations are idempotent and cheap once applied; the
 * seed runs once in `global-setup.ts`, because re-seeding inside every test file
 * wipes and re-inserts role permissions while other workers are reading them
 * (manager requests then fail with 403).
 */
export async function prepareDatabase(): Promise<void> {
  await withSchemaLock(applyMigrations)
}

/** Run once before the whole test run: migrate + seed the shared test database. */
export async function seedTestDatabase(): Promise<void> {
  await withSchemaLock(async () => {
    await applyMigrations()
    await seedDatabase()
  })
}

/**
 * Kept for existing `afterAll` hooks. The pool is a module singleton shared by
 * every test file in a worker; ending it here makes whatever runs next fail with
 * random "pool is closed"/404 results. Let the worker process exit release it.
 */
export async function closeTestDatabase(): Promise<void> {
  void closeDatabase
}

export async function buildTestApp() {
  return buildApp()
}
