/**
 * @name d1-client.test.ts
 * @description D1 客户端回归测试：JOIN 同名列（如两个 status）必须按列顺序映射，避免移位。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'

import { eq } from 'drizzle-orm'
import { afterEach, describe, expect, it } from 'vitest'

import { holaSessions, users } from '@common/database/schema.sqlite.js'
import { db } from '@worker/d1-client.js'

interface LooseQuery {
  select(fields: Record<string, unknown>): LooseQuery
  from(table: unknown): LooseQuery
  innerJoin(table: unknown, on: unknown): LooseQuery
  limit(count: number): Promise<Array<Record<string, unknown>>>
}

afterEach(() => {
  globalThis.colaxD1Binding = undefined
})

function createSqliteD1() {
  const sqlite = new DatabaseSync(':memory:')
  const schemaUrl = new URL('../../../d1/schema.sql', import.meta.url)
  sqlite.exec(readFileSync(fileURLToPath(schemaUrl), 'utf8'))
  sqlite.exec(`
    INSERT INTO core_users (id, email, password_hash, display_name, status)
      VALUES ('u1', 'owner@example.com', 'x', 'Owner', 'disabled');
    INSERT INTO hola_sessions (id, owner_id, title, status)
      VALUES ('s1', 'u1', 'Join test', 'active');
  `)

  const makeStatement = (sql: string, args: unknown[]) => ({
    bind(...values: unknown[]) {
      return makeStatement(sql, values)
    },
    async all() {
      return { results: sqlite.prepare(sql).all(...(args as never[])) }
    },
    async raw() {
      const statement = sqlite.prepare(sql)
      statement.setReturnArrays(true)
      return statement.all(...(args as never[]))
    },
    async run() {
      sqlite.prepare(sql).run(...(args as never[]))
      return { success: true }
    },
  })

  return {
    prepare(sql: string) {
      return makeStatement(sql, [])
    },
  }
}

describe('d1-client sqlite proxy', () => {
  it('keeps duplicate column names aligned in joined selects', async () => {
    globalThis.colaxD1Binding = createSqliteD1() as unknown as NonNullable<
      typeof globalThis.colaxD1Binding
    >
    const sqliteDb = db as unknown as LooseQuery
    const rows = await sqliteDb
      .select({
        sessionStatus: holaSessions.status,
        userStatus: users.status,
        title: holaSessions.title,
        createdAt: holaSessions.createdAt,
      })
      .from(holaSessions)
      .innerJoin(users, eq(holaSessions.ownerId, users.id))
      .limit(1)

    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      sessionStatus: 'active',
      userStatus: 'disabled',
      title: 'Join test',
    })
    const createdAt = rows[0]?.createdAt
    expect(createdAt).toBeInstanceOf(Date)
    expect(Number.isNaN((createdAt as Date).getTime())).toBe(false)
  })
})
