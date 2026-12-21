/**
 * @name client.ts
 * @description Server servers/common/database/client.ts 的代码实现
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import mysql from 'mysql2/promise'
import { drizzle } from 'drizzle-orm/mysql2'

import { env } from '@common/libs/env.js'
import * as schema from '@common/database/schema.js'

export const pool = mysql.createPool({
  uri: env.DATABASE_URL,
  waitForConnections: true,
  connectionLimit: 10,
})

export const db = drizzle(pool, { schema, mode: 'default' })

export type Database = typeof db
