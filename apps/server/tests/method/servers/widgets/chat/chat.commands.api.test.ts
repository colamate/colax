/**
 * @name chat.commands.api.test.ts
 * @description 自动化测试：GET /openbot/chat/commands
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { inArray } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { db } from '../../../../../src/servers/common/database/client.js'
import { users } from '../../../../../src/servers/common/database/schema.js'
import { buildTestApp, closeTestDatabase, prepareDatabase } from '../../../../support/database.js'

const PREFIX = `v030-chat-commands-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

let app: FastifyInstance
let token: string
const ownerIds: string[] = []

beforeAll(async () => {
  await prepareDatabase()
  app = await buildTestApp()
  const registered = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: {
      email: `${PREFIX}@colax.regress.v030.test`,
      password: 'password-123',
      displayName: '命令目录回归',
    },
  })
  expect(registered.statusCode).toBe(201)
  const body = registered.json()
  ownerIds.push(body.user.id)
  token = body.tokens.accessToken
})

afterAll(async () => {
  if (ownerIds.length > 0) {
    await db.delete(users).where(inArray(users.id, ownerIds))
  }
  await app.close()
  await closeTestDatabase()
})

describe('GET /openbot/chat/commands', () => {
  it('需要登录，未携带令牌返回 401', async () => {
    const response = await app.inject({ method: 'GET', url: '/openbot/chat/commands' })
    expect(response.statusCode).toBe(401)
  })

  it('已登录返回 Host 命令目录', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/openbot/chat/commands',
      headers: { authorization: `Bearer ${token}` },
    })
    expect(response.statusCode).toBe(200)
    const names = (response.json().commands as Array<{ name: string }>).map((item) => item.name)
    expect(names).toEqual(['goal', 'plan', 'feedback', 'compact', 'permission', 'export'])
  })
})
