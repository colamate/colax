/**
 * @name migrate-cli.ts
 * @description Server servers/common/database/migrate-cli.ts 的代码实现
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { closeDatabase, runMigrations } from '@common/database/migrate.js'

try {
  await runMigrations()
  console.log('[db] migrations applied')
} finally {
  await closeDatabase()
}
