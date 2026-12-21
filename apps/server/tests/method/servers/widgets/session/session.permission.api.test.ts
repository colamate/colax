/**
 * @name session.permission.api.test.ts
 * @description 自动化测试：会话权限预设接口
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { inArray } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { db } from '../../../../../src/servers/common/database/client.js'
import { holaSessions, users } from '../../../../../src/servers/common/database/schema.js'
import { buildTestApp, closeTestDatabase, prepareDatabase } from '../../../../support/database.js'

const PREFIX = `v034-session-permission-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

let app: FastifyInstance
let token: string
let otherToken: string
const ownerIds: string[] = []
const sessionIds: string[] = []

function bearer(value = token): Record<string, string> {
  return { authorization: `Bearer ${value}` }
}

async function register(tag: string): Promise<string> {
  const response = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: {
      email: `${PREFIX}-${tag}@colax.regress.v034.test`,
      password: 'password-123',
      displayName: `权限回归 ${tag}`,
    },
  })
  expect(response.statusCode).toBe(201)
  const body = response.json()
  ownerIds.push(body.user.id)
  return body.tokens.accessToken as string
}

beforeAll(async () => {
  await prepareDatabase()
  app = await buildTestApp()
  token = await register('owner')
  otherToken = await register('other')
})

afterAll(async () => {
  for (const id of sessionIds) {
    await app.inject({ method: 'DELETE', url: `/sessions/${id}`, headers: bearer() })
  }
  if (ownerIds.length > 0) {
    await db.delete(holaSessions).where(inArray(holaSessions.ownerId, ownerIds))
    await db.delete(users).where(inArray(users.id, ownerIds))
  }
  await app.close()
  await closeTestDatabase()
})

describe('会话权限预设接口', () => {
  it('创建时写入默认权限，PATCH 可切换，非法值 400，他人会话 404', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/sessions',
      headers: bearer(),
      payload: { title: '权限预设回归', permissionPreset: 'read-only' },
    })
    expect(created.statusCode).toBe(201)
    const sessionId = created.json().session.id as string
    sessionIds.push(sessionId)
    expect(created.json().session.permissionPreset).toBe('read-only')

    const patched = await app.inject({
      method: 'PATCH',
      url: `/sessions/${sessionId}`,
      headers: bearer(),
      payload: { permissionPreset: 'workspace-write' },
    })
    expect(patched.statusCode).toBe(200)
    expect(patched.json().session.permissionPreset).toBe('workspace-write')

    const invalid = await app.inject({
      method: 'PATCH',
      url: `/sessions/${sessionId}`,
      headers: bearer(),
      payload: { permissionPreset: 'root' },
    })
    expect(invalid.statusCode).toBe(400)

    const other = await app.inject({
      method: 'PATCH',
      url: `/sessions/${sessionId}`,
      headers: bearer(otherToken),
      payload: { permissionPreset: 'full-access' },
    })
    expect(other.statusCode).toBe(404)
  })
})
