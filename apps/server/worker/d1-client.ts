/**
 * @name d1-client.ts
 * @description Cloudflare Worker 的 D1 数据库客户端：复用 SQLite schema 与 Drizzle 查询接口。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { drizzle as sqliteDrizzle } from 'drizzle-orm/sqlite-proxy'

import * as sqliteSchema from '@common/database/schema.sqlite.js'
import { env } from '@common/libs/env.js'

interface D1Result<T> {
  results?: T[]
}

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>
  /** D1 按列顺序返回数组行；JOIN 出现同名列时必须用它避免对象键覆盖。 */
  raw?<T = unknown[]>(): Promise<T[]>
  run(): Promise<unknown>
}

export interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatement
}

declare global {
  // 由 Worker 入口在每次请求前注入 D1 绑定，业务模块通过此全局读取。
  var colaxD1Binding: D1DatabaseLike | undefined
}

/** 当前 Worker 使用的存储驱动。 */
export const storageDriver = env.STORAGE_DRIVER
/** D1 不是桌面本地 SQLite 模式。 */
export const isSqliteStorage = false
/** D1 与本地 SQLite 共用 SQLite SQL 方言。 */
export const isSqliteDialect = true
export const sqliteFilePath = ''
export const sqlite = undefined
export const pool = undefined

function binding(): D1DatabaseLike {
  const database = globalThis.colaxD1Binding
  if (database === undefined) {
    throw new Error('D1 binding DB is not initialized for this request')
  }
  return database
}

function normalizeParam(value: unknown): unknown {
  if (value === undefined || value === null) return null
  if (value instanceof Date) return value.getTime()
  if (typeof value === 'boolean') return value ? 1 : 0
  if (typeof value === 'bigint') return Number(value)
  if (value instanceof Uint8Array) return value
  if (typeof value === 'string' || typeof value === 'number') return value
  return JSON.stringify(value)
}

function prepare(statement: string, params: readonly unknown[]): D1PreparedStatement {
  const stmt = binding().prepare(statement)
  const args = params.map(normalizeParam)
  return args.length === 0 ? stmt : stmt.bind(...args)
}

/**
 * Drizzle sqlite-proxy 回调：D1 返回对象行，sqlite-proxy 需要按列顺序的数组行。
 */
const sqliteProxyDb = sqliteDrizzle(
  async (statement, params, method) => {
    // D1 单条语句即事务；显式事务控制语句忽略，让 drizzle transaction 回调顺序执行。
    if (/^\s*(?:begin|commit|rollback|savepoint|release\s+savepoint)\b/i.test(statement)) {
      return { rows: [] }
    }
    const stmt = prepare(statement, params)
    if (method === 'run') {
      await stmt.run()
      return { rows: [] }
    }
    if (typeof stmt.raw === 'function') {
      const rawRows = await stmt.raw<unknown[]>()
      if (method === 'get') {
        return { rows: (rawRows[0] ?? undefined) as never }
      }
      return { rows: rawRows as never }
    }
    const { results = [] } = await stmt.all<Record<string, unknown>>()
    if (method === 'get') {
      const first = results[0]
      return { rows: (first === undefined ? undefined : Object.values(first)) as never }
    }
    return { rows: results.map((row) => Object.values(row)) }
  },
  { schema: sqliteSchema },
)

/** 与 Node 客户端保持同形的 db 导出，业务服务代码无需分支。 */
export const db = sqliteProxyDb as unknown as typeof import('@common/database/client.js').db

/**
 * 执行一条原始只读 SQL 并返回对象行数组。
 *
 * @param text 参数化 SQL（`?` 占位）
 * @param params 参数列表
 * @returns 查询结果行
 */
export async function queryRows<T extends Record<string, unknown>>(
  text: string,
  params: readonly unknown[] = [],
): Promise<T[]> {
  const { results = [] } = await prepare(text, params).all<T>()
  return results
}

/** 同步 SQLite 写入只在桌面本地模式提供；边缘不暴露该能力。 */
export function sqliteRun(_text: string, _params: readonly unknown[] = []): void {
  throw new Error('sqliteRun is not available when STORAGE_DRIVER=d1')
}

/** 数据库可用性探测。 */
export async function pingDatabase(): Promise<void> {
  await prepare('SELECT 1', []).all()
}
