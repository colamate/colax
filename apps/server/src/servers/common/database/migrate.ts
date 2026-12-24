/**
 * @name migrate.ts
 * @description Run a schema/seed step while holding a MySQL advisory lock.
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { resolve } from 'node:path'

import type { RowDataPacket } from 'mysql2'
import { migrate } from 'drizzle-orm/mysql2/migrator'

import { db, isSqliteStorage, pool, sqlite } from '@common/database/client.js'

export const MIGRATIONS_FOLDER = resolve(import.meta.dirname, '../../../../drizzle')

const SCHEMA_LOCK = 'colax_schema_migrations'

/**
 * Run a schema/seed step while holding a MySQL advisory lock.
 *
 * MySQL DDL is not transactional with the drizzle journal insert, so two
 * concurrent calls can leave the schema half-applied. Seeding also writes the
 * same role/permission rows, which deadlocks when several test files do it at
 * once. Both are serialized through this lock; it is held on a dedicated
 * connection because `GET_LOCK` is per connection.
 */
export async function withSchemaLock<T>(task: () => Promise<T>): Promise<T> {
  if (isSqliteStorage) {
    // SQLite 为本地单进程文件库，DDL 事务由驱动串行执行，不需要跨进程咨询锁。
    return task()
  }
  const connection = await pool!.getConnection()
  try {
    const [rows] = await connection.query<RowDataPacket[]>('SELECT GET_LOCK(?, 120) AS acquired', [
      SCHEMA_LOCK,
    ])
    if (rows[0]?.acquired !== 1) {
      throw new Error('Timed out waiting for the Colax schema migration lock')
    }
    try {
      return await task()
    } finally {
      await connection.query('SELECT RELEASE_LOCK(?)', [SCHEMA_LOCK])
    }
  } finally {
    connection.release()
  }
}

/** Apply pending migrations. Callers that also seed should use `withSchemaLock`. */
export async function applyMigrations(): Promise<void> {
  if (isSqliteStorage) {
    // SQLite 建表语句已在 database/client.ts 初始化时幂等执行。
    return
  }
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER })
}

export async function runMigrations(): Promise<void> {
  await withSchemaLock(applyMigrations)
}

export async function closeDatabase(): Promise<void> {
  if (isSqliteStorage) {
    sqlite?.close()
    return
  }
  await pool?.end()
}
