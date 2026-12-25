/**
 * @name client.ts
 * @description 数据库客户端：按 STORAGE_DRIVER 选择云端 MySQL 或本地 SQLite。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

import mysql from 'mysql2/promise'
import { sql } from 'drizzle-orm'
import { drizzle as mysqlDrizzle } from 'drizzle-orm/mysql2'
import { drizzle as sqliteDrizzle } from 'drizzle-orm/sqlite-proxy'

import { env } from '@common/libs/env.js'
import * as activeSchema from '@common/database/schema.js'
import * as mysqlSchema from '@common/database/schema.mysql.js'
import * as sqliteSchema from '@common/database/schema.sqlite.js'
import { SQLITE_SCHEMA_STATEMENTS } from '@common/database/sqlite-schema.js'
import { migrateLegacySqliteNames } from '@common/database/sqlite-legacy-migration.js'

/** 当前进程使用的存储驱动。 */
export const storageDriver = env.STORAGE_DRIVER
/** 本地 SQLite 驱动下为 true；MySQL 与 D1 驱动下为 false。 */
export const isSqliteStorage = env.STORAGE_DRIVER === 'sqlite'
/** 使用 SQLite SQL 方言（本地 SQLite 或 Cloudflare D1）时为 true。 */
export const isSqliteDialect = env.STORAGE_DRIVER === 'sqlite' || env.STORAGE_DRIVER === 'd1'

function resolveSqlitePath(): string {
  if (env.SQLITE_PATH !== '') {
    return resolve(env.SQLITE_PATH)
  }
  return resolve(import.meta.dirname, '../../../../../../.dsh/hola.sqlite')
}

/** 本地 SQLite 数据库文件绝对路径；MySQL 模式下为空字符串。 */
export const sqliteFilePath = isSqliteStorage ? resolveSqlitePath() : ''

/** 本地 SQLite 连接；MySQL 模式下为 undefined。 */
export const sqlite: DatabaseSync | undefined = isSqliteStorage
  ? (() => {
      const path = sqliteFilePath
      mkdirSync(dirname(path), { recursive: true })
      const database = new DatabaseSync(path)
      database.exec('PRAGMA journal_mode = WAL')
      database.exec('PRAGMA foreign_keys = ON')
      database.exec('PRAGMA busy_timeout = 5000')
      migrateLegacySqliteNames(database)
      for (const statement of SQLITE_SCHEMA_STATEMENTS) {
        database.exec(statement)
      }
      return database
    })()
  : undefined

type SqliteParam = null | number | bigint | string | NodeJS.ArrayBufferView

function normalizeSqliteParam(value: unknown): SqliteParam {
  if (value === undefined || value === null) return null
  if (value instanceof Date) return value.getTime()
  if (typeof value === 'boolean') return value ? 1 : 0
  if (typeof value === 'bigint') return Number(value)
  if (typeof value === 'string' || typeof value === 'number') return value
  if (value instanceof Uint8Array) return value
  return String(value)
}

const sqliteProxyDb = sqliteDrizzle(
  async (statement, params, method) => {
    if (sqlite === undefined) {
      return { rows: [] }
    }
    const prepared = sqlite.prepare(statement)
    prepared.setReturnArrays(true)
    const args = params.map(normalizeSqliteParam)
    if (method === 'run') {
      prepared.run(...args)
      return { rows: [] }
    }
    if (method === 'get') {
      const row = prepared.get(...args)
      return { rows: row as unknown as unknown[] }
    }
    const rows = prepared.all(...args)
    return { rows: rows as unknown[] }
  },
  { schema: sqliteSchema },
)

const mysqlPool = isSqliteStorage
  ? undefined
  : mysql.createPool({
      uri: env.DATABASE_URL,
      waitForConnections: true,
      connectionLimit: 10,
    })

const mysqlDb = isSqliteStorage
  ? undefined
  : mysqlDrizzle(mysqlPool!, { schema: mysqlSchema, mode: 'default' })

/** MySQL 连接池；SQLite 模式下为 undefined。 */
export const pool = mysqlPool

/**
 * 统一查询对象。MySQL 模式为 mysql2 Drizzle 实例；SQLite 模式为兼容
 * Drizzle 查询构建器的 sqlite-proxy 实例，业务查询代码保持同一份。
 */
export const db = (isSqliteStorage ? sqliteProxyDb : mysqlDb) as unknown as NonNullable<
  typeof mysqlDb
>
export type Database = typeof db
export { activeSchema }

/**
 * 执行一条原始只读 SQL 并返回行数组，屏蔽 MySQL 与 SQLite 的返回结构差异。
 *
 * @param text 参数化 SQL 文本（SQLite 使用 `?`，MySQL 也使用 `?`）
 * @param params 参数列表
 * @returns 查询结果行
 */
export async function queryRows<T extends Record<string, unknown>>(
  text: string,
  params: readonly unknown[] = [],
): Promise<T[]> {
  if (isSqliteStorage) {
    if (sqlite === undefined) return []
    const args = params.map(normalizeSqliteParam)
    return sqlite.prepare(text).all(...args) as T[]
  }
  if (pool === undefined) return []
  const [rows] = await pool.query(text, params as unknown[])
  return rows as T[]
}

/**
 * 执行一条原始写入 SQL（仅 SQLite 模式使用），用于 MySQL 专属语法替代。
 *
 * @param text 参数化 SQL 文本
 * @param params 参数列表
 */
export function sqliteRun(text: string, params: readonly unknown[] = []): void {
  if (sqlite === undefined) {
    throw new Error('sqliteRun is only available when STORAGE_DRIVER=sqlite')
  }
  sqlite.prepare(text).run(...params.map(normalizeSqliteParam))
}

/**
 * 数据库可用性探测。
 *
 * @throws 数据库不可用时抛出底层错误
 */
export async function pingDatabase(): Promise<void> {
  if (isSqliteStorage) {
    if (sqlite === undefined) {
      throw new Error('SQLite database is not initialized')
    }
    sqlite.prepare('SELECT 1').get()
    return
  }
  await db.execute(sql`SELECT 1`)
}
