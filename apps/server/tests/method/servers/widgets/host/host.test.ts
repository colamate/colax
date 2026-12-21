/**
 * @name host.test.ts
 * @description 自动化测试：/hosts/ensure
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { like } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { db } from '../../../../../src/servers/common/database/client.js'
import { users } from '../../../../../src/servers/common/database/schema.js'
import { buildTestApp, closeTestDatabase, prepareDatabase } from '../../../../support/database.js'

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

function authCookie(userId: string, accessToken: string): string {
  return `colax.auth.v1=${encodeURIComponent(
    JSON.stringify({ email: 'route@test', userId, accessToken, refreshToken: 'refresh' }),
  )}`
}

async function registerRouteUser(): Promise<{ userId: string; token: string }> {
  const registered = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: {
      email: `route-${Date.now()}${TEST_EMAIL_DOMAIN}`,
      password: 'password-123',
      displayName: 'Route',
    },
  })
  const body = registered.json()
  return { userId: body.user.id as string, token: body.tokens.accessToken as string }
}

describe('/hosts/route', () => {
  it('rejects requests without the shared auth cookie', async () => {
    const response = await app.inject({ method: 'GET', url: '/hosts/route' })
    expect(response.statusCode).toBe(401)
  })

  it('rejects a cookie whose token does not belong to the claimed user', async () => {
    const { userId, token } = await registerRouteUser()
    const response = await app.inject({
      method: 'GET',
      url: '/hosts/route',
      headers: { cookie: authCookie(`other-${userId}`, token) },
    })
    expect(response.statusCode).toBe(401)
    expect(response.json().error.code).toBe('INVALID_TOKEN')
  })

  it('accepts a valid cookie and asks the launcher for the Host port', async () => {
    const { userId, token } = await registerRouteUser()
    const response = await app.inject({
      method: 'GET',
      url: '/hosts/route',
      headers: { cookie: authCookie(userId, token) },
    })

    // Reaching the launcher proves the cookie authenticated the request.
    expect(response.statusCode).toBe(503)
    expect(response.json().error.code).toBe('HOST_LAUNCHER_DISABLED')
  })
})
