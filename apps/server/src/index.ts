/**
 * @name index.ts
 * @description Server index.ts 的代码实现
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { buildApp } from '@biz/app.js'
import { isSqliteStorage } from '@common/database/client.js'
import { seedDatabase } from '@common/database/seed.js'
import { env } from '@common/libs/env.js'

if (isSqliteStorage) {
  // 本地版本首次启动时自动补齐角色与权限种子，保证云端账号映射到本地后可用。
  await seedDatabase()
}

const app = await buildApp()

async function shutdown(signal: string): Promise<void> {
  app.log.info({ signal }, 'shutting down')
  await app.close()
  process.exit(0)
}

process.on('SIGINT', (signal) => void shutdown(signal))
process.on('SIGTERM', (signal) => void shutdown(signal))

try {
  await app.listen({ host: env.HOST, port: env.PORT })
} catch (error) {
  app.log.error(error)
  process.exit(1)
}
