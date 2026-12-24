/**
 * @name persistence.test.ts
 * @description SQLite 会话持久化契约测试：事件序列、批量提交、租约与用户隔离。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'

import { Context } from '@deepseek-ai/cordis'
import type { SessionEvent, SessionId } from '@deepseek-ai/dsh-session'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { SqliteSessionPersistence, SqliteSessionStore, type SqliteSessionHandle } from '@/index.js'

const SCOPE_A = 'test-user-a'
const SCOPE_B = 'test-user-b'

function seedEvent(seq: number): SessionEvent {
  return { type: 'session/end-seed', seq, time: Date.now(), data: {} } as unknown as SessionEvent
}

describe('@colax/session-persistence-sqlite', () => {
  let dir: string
  let store: SqliteSessionStore
  let owner: SqliteSessionPersistence
  let rival: SqliteSessionPersistence
  let outsider: SqliteSessionPersistence

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'colax-sqlite-persistence-'))
    store = new SqliteSessionStore(join(dir, 'sessions.sqlite'))
    owner = new SqliteSessionPersistence(new Context(), store, 60, 64, SCOPE_A)
    rival = new SqliteSessionPersistence(new Context(), store, 60, 64, SCOPE_A)
    outsider = new SqliteSessionPersistence(new Context(), store, 60, 64, SCOPE_B)
  })

  afterAll(() => {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  })

  async function createSession(): Promise<SqliteSessionHandle> {
    const id = `session-sqlite-test-${randomUUID()}`
    const handle = await owner.create({
      version: 4,
      id: id as SessionId,
      createdAt: Date.now(),
      cwd: '/tmp',
      isSeeded: false,
    } as never)
    return handle as SqliteSessionHandle
  }

  it('commits buffered live events as one checkpoint and reads them back', async () => {
    const handle = await createSession()
    const errors: unknown[] = []
    handle.enqueueLive(seedEvent(0), (error) => errors.push(error))
    handle.enqueueLive(seedEvent(1), (error) => errors.push(error))
    handle.enqueueLive(seedEvent(2), (error) => errors.push(error))
    await handle.flush()
    expect(errors).toEqual([])

    const result = await handle.read(0)
    expect(result.events.map((event) => event.seq)).toEqual([0, 1, 2])
    const snapshot = await owner.stat(handle.id)
    expect(snapshot?.eventCount).toBe(3)
    await handle.close()

    const reopened = await owner.open(handle.id, 'read')
    expect((await reopened.read(1, 1)).events.map((event) => event.seq)).toEqual([1])
    await reopened.close()
  })

  it('isolates sessions by user scope', async () => {
    const handle = await createSession()
    await handle.close()
    expect(await owner.stat(handle.id)).toBeDefined()
    expect(await outsider.stat(handle.id)).toBeUndefined()
    expect((await outsider.list()).some((item) => item.header.id === handle.id)).toBe(false)
    expect((await owner.list()).some((item) => item.header.id === handle.id)).toBe(true)
  })

  it('rejects a second writer while the lease is held', async () => {
    const handle = await createSession()
    await expect(rival.open(handle.id, 'write')).rejects.toThrow()
    await handle.close()
    const reopened = await rival.open(handle.id, 'write')
    await reopened.close()
  })
})
