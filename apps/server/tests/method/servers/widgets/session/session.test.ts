/**
 * @name session.test.ts
 * @description 自动化测试：/sessions owner isolation
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { existsSync } from 'node:fs'
import { randomUUID } from 'node:crypto'

import { eq, like } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { db } from '../../../../../src/servers/common/database/client.js'
import { holaSessions, users } from '../../../../../src/servers/common/database/schema.js'
import { buildTestApp, closeTestDatabase, prepareDatabase } from '../../../../support/database.js'

const TEST_EMAIL_DOMAIN = '@colax.sessions.test'
let app: FastifyInstance

function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}${TEST_EMAIL_DOMAIN}`
}

async function register(prefix: string): Promise<string> {
  const response = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: { email: uniqueEmail(prefix), password: 'password-123', displayName: prefix },
  })
  expect(response.statusCode).toBe(201)
  return response.json().tokens.accessToken as string
}

function bearer(token: string): Record<string, string> {
  return { authorization: `Bearer ${token}` }
}

beforeAll(async () => {
  await prepareDatabase()
  app = await buildTestApp()
})

afterAll(async () => {
  await db.delete(users).where(like(users.email, `%${TEST_EMAIL_DOMAIN}`))
  await app.close()
  await closeTestDatabase()
})

describe('/sessions owner isolation', () => {
  it("never exposes one user's sessions or events to another user", async () => {
    const alice = await register('alice')
    const bob = await register('bob')

    const created = await app.inject({
      method: 'POST',
      url: '/sessions',
      headers: bearer(alice),
      payload: { title: 'Alice private session', providerKind: 'openai', model: 'gpt-4o-mini' },
    })
    expect(created.statusCode).toBe(201)
    const sessionId = created.json().session.id as string

    // Owner sees the session; the other user does not.
    const aliceList = await app.inject({ method: 'GET', url: '/sessions', headers: bearer(alice) })
    expect(aliceList.json().sessions).toHaveLength(1)

    const bobList = await app.inject({ method: 'GET', url: '/sessions', headers: bearer(bob) })
    expect(bobList.json().sessions).toHaveLength(0)

    // Every direct route refuses the other user with a plain 404, so session
    // existence itself is not leaked.
    for (const req of [
      { method: 'GET', url: `/sessions/${sessionId}` },
      { method: 'GET', url: `/sessions/${sessionId}/events` },
      { method: 'PATCH', url: `/sessions/${sessionId}`, payload: { title: 'stolen' } },
      { method: 'DELETE', url: `/sessions/${sessionId}` },
    ] as const) {
      const response = await app.inject({ ...req, headers: bearer(bob) })
      expect(response.statusCode, `${req.method} ${req.url}`).toBe(404)
    }

    // The owner can still append and read events; the other user cannot.
    const appended = await app.inject({
      method: 'POST',
      url: `/sessions/${sessionId}/events`,
      headers: bearer(alice),
      payload: { type: 'user/message', payload: { text: 'secret' } },
    })
    expect(appended.statusCode).toBe(201)
    expect(appended.json().event.seq).toBe(0)

    const deniedAppend = await app.inject({
      method: 'POST',
      url: `/sessions/${sessionId}/events`,
      headers: bearer(bob),
      payload: { type: 'user/message', payload: { text: 'intrusion' } },
    })
    expect(deniedAppend.statusCode).toBe(404)

    const events = await app.inject({
      method: 'GET',
      url: `/sessions/${sessionId}/events`,
      headers: bearer(alice),
    })
    expect(events.json().events).toHaveLength(1)
    expect(events.json().events[0].payload).toEqual({ text: 'secret' })
  })

  it('rejects unauthenticated access', async () => {
    const response = await app.inject({ method: 'GET', url: '/sessions' })
    expect(response.statusCode).toBe(401)
  })
})

describe('/sessions soft delete', () => {
  it('hides deleted sessions, keeps the row, and removes only managed workspaces', async () => {
    const token = await register('soft-delete')

    const first = await app.inject({
      method: 'POST',
      url: '/sessions',
      headers: bearer(token),
      payload: { title: '批次一' },
    })
    expect(first.statusCode).toBe(201)
    const firstSession = first.json().session
    expect(typeof firstSession.workspaceDir).toBe('string')
    expect(existsSync(firstSession.workspaceDir as string)).toBe(true)

    const second = await app.inject({
      method: 'POST',
      url: '/sessions',
      headers: bearer(token),
      payload: { title: '批次二' },
    })
    expect(second.statusCode).toBe(201)
    const secondSession = second.json().session
    expect(existsSync(secondSession.workspaceDir as string)).toBe(true)

    // An id the caller does not own is ignored rather than reported.
    const batch = await app.inject({
      method: 'POST',
      url: '/sessions/batch-delete',
      headers: bearer(token),
      payload: { ids: [firstSession.id, secondSession.id, randomUUID()] },
    })
    expect(batch.statusCode).toBe(200)
    expect(batch.json().deleted).toBe(2)

    const list = await app.inject({
      method: 'GET',
      url: '/sessions',
      headers: bearer(token),
    })
    expect(list.json().sessions).toHaveLength(0)

    const detail = await app.inject({
      method: 'GET',
      url: `/sessions/${firstSession.id as string}`,
      headers: bearer(token),
    })
    expect(detail.statusCode).toBe(404)
    expect(existsSync(firstSession.workspaceDir as string)).toBe(false)
    expect(existsSync(secondSession.workspaceDir as string)).toBe(false)

    const [row] = await db
      .select({ deletedAt: holaSessions.deletedAt })
      .from(holaSessions)
      .where(eq(holaSessions.id, firstSession.id as string))
      .limit(1)
    expect(row?.deletedAt).not.toBeNull()
  })

  it('persists a per-session provider and model override', async () => {
    const token = await register('session-model')
    const created = await app.inject({
      method: 'POST',
      url: '/sessions',
      headers: bearer(token),
      payload: { title: '模型会话' },
    })
    expect(created.statusCode).toBe(201)
    const sessionId = created.json().session.id as string

    const patched = await app.inject({
      method: 'PATCH',
      url: `/sessions/${sessionId}`,
      headers: bearer(token),
      payload: { providerKind: 'deepseek', model: 'deepseek-chat' },
    })
    expect(patched.statusCode).toBe(200)
    expect(patched.json().session.providerKind).toBe('deepseek')
    expect(patched.json().session.model).toBe('deepseek-chat')

    const cleared = await app.inject({
      method: 'PATCH',
      url: `/sessions/${sessionId}`,
      headers: bearer(token),
      payload: { providerKind: null, model: null },
    })
    expect(cleared.statusCode).toBe(200)
    expect(cleared.json().session.providerKind).toBeNull()
    expect(cleared.json().session.model).toBeNull()
  })

  it('persists per-session reasoning effort, context and output overrides', async () => {
    const token = await register('session-params')
    const created = await app.inject({
      method: 'POST',
      url: '/sessions',
      headers: bearer(token),
      payload: { title: '参数会话' },
    })
    expect(created.statusCode).toBe(201)
    const sessionId = created.json().session.id as string

    const patched = await app.inject({
      method: 'PATCH',
      url: `/sessions/${sessionId}`,
      headers: bearer(token),
      payload: {
        reasoningEffort: 'high',
        contextWindow: 65536,
        maxOutput: 4096,
      },
    })
    expect(patched.statusCode).toBe(200)
    expect(patched.json().session).toMatchObject({
      reasoningEffort: 'high',
      contextWindow: 65536,
      maxOutput: 4096,
    })

    const cleared = await app.inject({
      method: 'PATCH',
      url: `/sessions/${sessionId}`,
      headers: bearer(token),
      payload: { reasoningEffort: null, contextWindow: null, maxOutput: null },
    })
    expect(cleared.statusCode).toBe(200)
    expect(cleared.json().session).toMatchObject({
      reasoningEffort: null,
      contextWindow: null,
      maxOutput: null,
    })

    const invalid = await app.inject({
      method: 'PATCH',
      url: `/sessions/${sessionId}`,
      headers: bearer(token),
      payload: { reasoningEffort: 'extreme' },
    })
    expect(invalid.statusCode).toBe(400)
  })

  it('soft deletes through DELETE without touching a user-provided directory', async () => {
    const token = await register('soft-delete-single')
    const created = await app.inject({
      method: 'POST',
      url: '/sessions',
      headers: bearer(token),
      payload: { title: '项目会话', workspaceDir: '/tmp' },
    })
    expect(created.statusCode).toBe(201)
    const session = created.json().session

    const removed = await app.inject({
      method: 'DELETE',
      url: `/sessions/${session.id as string}`,
      headers: bearer(token),
    })
    expect(removed.statusCode).toBe(204)
    expect(existsSync('/tmp')).toBe(true)

    const [row] = await db
      .select({ deletedAt: holaSessions.deletedAt })
      .from(holaSessions)
      .where(eq(holaSessions.id, session.id as string))
      .limit(1)
    expect(row?.deletedAt).not.toBeNull()
  })
})
