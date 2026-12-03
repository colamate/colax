/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { closeDatabase, runMigrations } from './migrate.js'

try {
  await runMigrations()
  console.log('[db] migrations applied')
} finally {
  await closeDatabase()
}
