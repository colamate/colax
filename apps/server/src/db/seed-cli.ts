/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { applyMigrations, closeDatabase, withSchemaLock } from './migrate.js'
import { seedDatabase } from './seed.js'

try {
  const summary = await withSchemaLock(async () => {
    await applyMigrations()
    return seedDatabase()
  })
  console.log(
    `[db] seeded ${summary.roles} roles, ${summary.permissions} permissions; admin ${summary.managerEmail} (${
      summary.managerCreated ? 'created' : 'existing'
    })`,
  )
} finally {
  await closeDatabase()
}
