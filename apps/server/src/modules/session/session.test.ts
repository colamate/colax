import { like } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { db } from '../../db/client.js'
import { users } from '../../db/schema.js'
import { buildTestApp, closeTestDatabase, prepareDatabase } from '../../test-support/database.js'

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
