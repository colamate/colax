import { like } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { db } from '../../db/client.js'
import { users } from '../../db/schema.js'
import { buildTestApp, closeTestDatabase, prepareDatabase } from '../../test-support/database.js'

const TEST_EMAIL_DOMAIN = '@colax.hosts.test'
let app: FastifyInstance

beforeAll(async () => {
  await prepareDatabase()
  app = await buildTestApp()
})

afterAll(async () => {
  await db.delete(users).where(like(users.email, `%${TEST_EMAIL_DOMAIN}`))
  await app.close()
  await closeTestDatabase()
})

describe('/hosts/ensure', () => {
  it('requires authentication', async () => {
    const response = await app.inject({ method: 'POST', url: '/hosts/ensure' })
    expect(response.statusCode).toBe(401)
  })

  it('reports that the process launcher is disabled in tests', async () => {
    const registered = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        email: `hosts-${Date.now()}${TEST_EMAIL_DOMAIN}`,
        password: 'password-123',
        displayName: 'Hosts',
      },
    })
    const token = registered.json().tokens.accessToken as string

    const response = await app.inject({
      method: 'POST',
      url: '/hosts/ensure',
      headers: { authorization: `Bearer ${token}` },
    })
    expect(response.statusCode).toBe(503)
    expect(response.json().error.code).toBe('HOST_LAUNCHER_DISABLED')
  })
})
