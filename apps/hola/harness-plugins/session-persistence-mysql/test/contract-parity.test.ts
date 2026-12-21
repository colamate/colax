/**
 * @name contract-parity.test.ts
 * @description 自动化测试：mysql persistence contract parity (no DB)
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Context } from '@deepseek-ai/cordis'
import type { SessionEvent, SessionId } from '@deepseek-ai/dsh-session'
import {
  SessionAlreadyExistsError,
  SessionAlreadyOwnedError,
  SessionOwnershipLostError,
} from '@deepseek-ai/dsh-session-persistence'
import { describe, expect, it } from 'vitest'

import { MysqlSessionPersistence } from '../src/index.js'

/**
 * 上游持久化契约在本仓库的锁定测试（无需 MySQL）。
 *
 * 真实 DB 用例在 `persistence.test.ts`（无 `TEST_DATABASE_URL` 时跳过）；
 * 本文件用假 Pool 把最容易回归的三条契约钉死：作用域隔离、幂等建会、
 * seq 连续性与租约丢失。失败时优先怀疑本仓改动，而非上游行为变更。
 */

function seedEvent(seq: number): SessionEvent {
  return { type: 'session/end-seed', seq, time: Date.now(), data: {} } as unknown as SessionEvent
}

function validHeader(id: string) {
  return {
    version: 4,
    id,
    createdAt: Date.now(),
    cwd: '/tmp',
    isSeeded: false,
  } as never
}

/** 记录 SQL 并可按需注入失败的最小 Pool 替身。 */
function fakePool(behavior: {
  onExecute?: (sql: string, params: unknown[]) => unknown
  connectionExecute?: (sql: string) => { affectedRows?: number }
  failCommitOnce?: boolean
}) {
  let commitFailed = false
  const queries: string[] = []
  const connection = {
    beginTransaction: async () => undefined,
    query: async () => undefined,
    execute: async (sql: string) => {
      queries.push(sql)
      if (behavior.failCommitOnce === true && !commitFailed && sql.includes('UPDATE')) {
        commitFailed = true
        throw new Error('transient commit failure')
      }
      return [behavior.connectionExecute?.(sql) ?? { affectedRows: 1 }]
    },
    commit: async () => undefined,
    rollback: async () => undefined,
    release: () => undefined,
  }
  const pool = {
    execute: async (sql: string, params: unknown[]) => {
      queries.push(sql)
      if (behavior.onExecute !== undefined) {
        return behavior.onExecute(sql, params)
      }
      return [[], undefined]
    },
    getConnection: async () => connection,
    query: async () => undefined,
  }
  return { pool: pool as never, queries }
}

describe('mysql persistence contract parity (no DB)', () => {
  it('未配置 userScope 时拒绝建会，且不碰数据库', async () => {
    const { pool, queries } = fakePool({})
    const backend = new MysqlSessionPersistence(new Context(), pool, 60, 64, '')
    await expect(backend.create(validHeader('scope-test'))).rejects.toThrow(/no user scope/)
    expect(queries).toEqual([])
  })

  it('主键冲突映射为 SessionAlreadyExistsError，而不是透出驱动错误', async () => {
    const { pool } = fakePool({
      onExecute: () => {
        throw Object.assign(new Error('Duplicate entry'), { code: 'ER_DUP_ENTRY' })
      },
    })
    const backend = new MysqlSessionPersistence(new Context(), pool, 60, 64, 'user-a')
    await expect(backend.create(validHeader('dup-id'))).rejects.toBeInstanceOf(
      SessionAlreadyExistsError,
    )
  })

  it('同一进程内重复 open(write) 直接报已被占用', async () => {
    const row = {
      id: 'lease-id',
      header: JSON.stringify(validHeader('lease-id')),
      inherited_event_count: 0,
      event_count: 0,
      revision: 1,
      owner_id: null,
    }
    const { pool } = fakePool({
      onExecute: (sql) => {
        if (sql.includes('UPDATE')) return [{ affectedRows: 1 }]
        if (sql.includes('MAX(seq)')) return [[{ next: 0 }]]
        return [[row]]
      },
    })
    const backend = new MysqlSessionPersistence(new Context(), pool, 60, 64, 'user-a')
    await backend.open('lease-id' as SessionId, 'write')
    await expect(backend.open('lease-id' as SessionId, 'write')).rejects.toBeInstanceOf(
      SessionAlreadyOwnedError,
    )
  })

  it('seq 断裂时 append 拒绝，保持 cursor 不前移', async () => {
    const { pool } = fakePool({})
    const backend = new MysqlSessionPersistence(new Context(), pool, 60, 64, 'user-a')
    const { MysqlSessionHandle } = await import('../src/index.js')
    const handle = new MysqlSessionHandle(
      backend as never,
      pool,
      'owner-1',
      60,
      64,
      'seq-id' as SessionId,
      validHeader('seq-id'),
      0 as never,
      'write',
      0,
      true,
    )
    await expect(handle.append([seedEvent(1)])).rejects.toThrow()
    // cursor 仍为 0，后续补 seq=0 可以成功排队（提交走假连接成功）。
    await expect(handle.append([seedEvent(0)])).resolves.toBeUndefined()
  })

  it('失去租约时提交报 SessionOwnershipLostError，而不是静默交错', async () => {
    const { pool } = fakePool({
      connectionExecute: () => ({ affectedRows: 0 }),
    })
    const backend = new MysqlSessionPersistence(new Context(), pool, 60, 64, 'user-a')
    const { MysqlSessionHandle } = await import('../src/index.js')
    const handle = new MysqlSessionHandle(
      backend as never,
      pool,
      'owner-1',
      60,
      64,
      'lost-id' as SessionId,
      validHeader('lost-id'),
      0 as never,
      'write',
      0,
      true,
    )
    await expect(handle.append([seedEvent(0)])).rejects.toBeInstanceOf(SessionOwnershipLostError)
  })
})
