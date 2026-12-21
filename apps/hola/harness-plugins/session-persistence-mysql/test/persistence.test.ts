/**
 * @name persistence.test.ts
 * @description These tests talk to a real MySQL server; set `TEST_DATABASE_URL`
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { randomUUID } from 'node:crypto'
import { Context } from '@deepseek-ai/cordis'
import type { SessionEvent, SessionId } from '@deepseek-ai/dsh-session'
import { createPool, type Pool } from 'mysql2/promise'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { ensureSchema, MysqlSessionPersistence, type MysqlSessionHandle } from '../src/index.js'

/**
 * These tests talk to a real MySQL server; set `TEST_DATABASE_URL`
 * (`mysql://user:pass@host:port/db`) to run them. Without it the suite skips,
 * so `pnpm -r test` still works in environments without a database.
 */
const url = process.env.TEST_DATABASE_URL ?? ''

const LEASE_SECONDS = 60
const SEED_PREFIX = 'session-mysql-test-'
const SCOPE_A = 'test-user-a'
const SCOPE_B = 'test-user-b'

/** One harmless known event, whatever the harness vocabulary. */
function seedEvent(seq: number): SessionEvent {
  return { type: 'session/end-seed', seq, time: Date.now(), data: {} } as unknown as SessionEvent
}

describe.skipIf(url === '')('@colax/session-persistence-mysql', () => {
  let pool: Pool
  let owner: MysqlSessionPersistence
  let rival: MysqlSessionPersistence
  let outsider: MysqlSessionPersistence
  let unscoped: MysqlSessionPersistence
  const contexts = [new Context(), new Context(), new Context(), new Context()]

  beforeAll(async () => {
    pool = createPool({ uri: url, connectionLimit: 4 })
    await ensureSchema(pool)
    const [ownerCtx, rivalCtx, outsiderCtx, unscopedCtx] = contexts as [
      Context,
      Context,
      Context,
      Context,
    ]
    owner = new MysqlSessionPersistence(ownerCtx, pool, LEASE_SECONDS, 64, SCOPE_A)
    rival = new MysqlSessionPersistence(rivalCtx, pool, LEASE_SECONDS, 64, SCOPE_A)
    outsider = new MysqlSessionPersistence(outsiderCtx, pool, LEASE_SECONDS, 64, SCOPE_B)
    unscoped = new MysqlSessionPersistence(unscopedCtx, pool, LEASE_SECONDS, 64)
  })

  afterAll(async () => {
    await pool.execute(`DELETE FROM dsh_sessions WHERE id LIKE '${SEED_PREFIX}%'`)
    await pool.end()
  })

  async function createSession(): Promise<MysqlSessionHandle> {
    const id = `${SEED_PREFIX}${randomUUID()}`
    const handle = await owner.create({
      version: 4,
      id: id as SessionId,
      createdAt: Date.now(),
      cwd: '/tmp',
      isSeeded: false,
    } as never)
    return handle as MysqlSessionHandle
  }

  it('commits buffered live events as one transaction per checkpoint', async () => {
    const handle = await createSession()
    const errors: unknown[] = []

    handle.enqueueLive(seedEvent(0), (error) => errors.push(error))
    handle.enqueueLive(seedEvent(1), (error) => errors.push(error))
    handle.enqueueLive(seedEvent(2), (error) => errors.push(error))
    await handle.drain()

    expect(errors).toEqual([])
    const snapshot = await owner.stat(handle.id)
    expect(snapshot?.eventCount).toBe(3)

    // One create (revision 1) plus exactly one commit for three events.
    const [rows] = await pool.execute('SELECT revision FROM dsh_sessions WHERE id = ?', [handle.id])
    expect((rows as Array<{ revision: number }>)[0]?.revision).toBe(2)
    await handle.close()
  })

  it('refuses a second writer while the lease is held', async () => {
    const handle = await createSession()

    await expect(rival.open(handle.id, 'write')).rejects.toThrow(/already/i)
    await handle.close()
  })

  it('takes over an expired lease and fences the displaced writer', async () => {
    const handle = await createSession()
    await handle.append([seedEvent(0)])

    // Simulate a crashed process: its lease stops being refreshed.
    await pool.execute(
      `UPDATE dsh_sessions SET owner_locked_at = NOW(3) - INTERVAL ${LEASE_SECONDS + 60} SECOND
        WHERE id = ?`,
      [handle.id],
    )

    const takeover = await rival.open(handle.id, 'write')
    expect(takeover.access).toBe('write')

    // The displaced writer must not interleave with the new owner.
    await expect(handle.append([seedEvent(1)])).rejects.toThrow(/ownership|owned/i)

    await takeover.append([seedEvent(1)])
    await takeover.close()
    await handle.close()
  })

  it('refuses to read a log that lost an event', async () => {
    const handle = await createSession()
    await handle.append([seedEvent(0), seedEvent(1), seedEvent(2)])
    await pool.execute('DELETE FROM dsh_session_events WHERE session_id = ? AND seq = 1', [
      handle.id,
    ])

    await expect(handle.read(0)).rejects.toThrow(/seq mismatch/i)
    await handle.close()
  })

  it('hides one user scope from another through list, stat, and open', async () => {
    const handle = await createSession()
    await handle.append([seedEvent(0)])

    const mine = await owner.list()
    expect(mine.some((snapshot) => snapshot.header.id === handle.id)).toBe(true)

    const theirs = await outsider.list()
    expect(theirs.some((snapshot) => snapshot.header.id === handle.id)).toBe(false)

    // A session outside the scope is indistinguishable from a missing one.
    expect(await outsider.stat(handle.id)).toBeUndefined()
    await expect(outsider.open(handle.id, 'read')).rejects.toThrow(/not found|missing/i)
    await expect(outsider.open(handle.id, 'write')).rejects.toThrow(/not found|missing/i)

    await handle.close()
  })

  it('serves nothing and refuses new sessions without a scope', async () => {
    const handle = await createSession()

    expect(await unscoped.list()).toEqual([])
    expect(await unscoped.stat(handle.id)).toBeUndefined()
    await expect(unscoped.open(handle.id, 'read')).rejects.toThrow(/not found|missing/i)
    await expect(
      unscoped.create({
        version: 4,
        id: `${SEED_PREFIX}${randomUUID()}` as SessionId,
        createdAt: Date.now(),
        cwd: '/tmp',
        isSeeded: false,
      } as never),
    ).rejects.toThrow(/user scope/i)

    await handle.close()
  })
})
