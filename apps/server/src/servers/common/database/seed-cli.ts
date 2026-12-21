/**
 * @name seed-cli.ts
 * @description Server servers/common/database/seed-cli.ts 的代码实现
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { applyMigrations, closeDatabase, withSchemaLock } from '@common/database/migrate.js'
import { seedDatabase } from '@common/database/seed.js'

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
