/**
 * @name chat.feedback.api.test.ts
 * @description 自动化测试：消息反馈接口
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

const PREFIX = `v038-chat-feedback-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

let app: FastifyInstance
let token: string
let otherToken: string
let sessionId: string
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
      email: `${PREFIX}-${tag}@colax.regress.v038.test`,
      password: 'password-123',
      displayName: `反馈回归 ${tag}`,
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
  const created = await app.inject({
    method: 'POST',
    url: '/sessions',
    headers: bearer(),
    payload: { title: '消息反馈回归' },
  })
  expect(created.statusCode).toBe(201)
  sessionId = created.json().session.id as string
  sessionIds.push(sessionId)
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

describe('消息反馈接口', () => {
  it('未登录 401、他人会话 404、非法参数 400', async () => {
    const anonymous = await app.inject({
      method: 'GET',
      url: `/openbot/chat/sessions/${sessionId}/feedback`,
    })
    expect(anonymous.statusCode).toBe(401)
    const other = await app.inject({
      method: 'POST',
      url: `/openbot/chat/sessions/${sessionId}/feedback`,
      headers: bearer(otherToken),
      payload: { rating: 'like' },
    })
    expect(other.statusCode).toBe(404)
    const invalid = await app.inject({
      method: 'POST',
      url: `/openbot/chat/sessions/${sessionId}/feedback`,
      headers: bearer(),
      payload: { rating: 'neutral' },
    })
    expect(invalid.statusCode).toBe(400)
    const tooLong = await app.inject({
      method: 'POST',
      url: `/openbot/chat/sessions/${sessionId}/feedback`,
      headers: bearer(),
      payload: { rating: 'like', note: 'x'.repeat(1001) },
    })
    expect(tooLong.statusCode).toBe(400)
  })

  it('记录反馈、读取列表且不进入聊天历史', async () => {
    const submitted = await app.inject({
      method: 'POST',
      url: `/openbot/chat/sessions/${sessionId}/feedback`,
      headers: bearer(),
      payload: {
        messageId: 42,
        rating: 'like',
        category: '回答准确',
        note: '很有帮助',
      },
    })
    expect(submitted.statusCode).toBe(201)
    expect(submitted.json().feedback).toMatchObject({
      rating: 'like',
      messageId: 42,
      category: '回答准确',
      note: '很有帮助',
    })

    const listed = await app.inject({
      method: 'GET',
      url: `/openbot/chat/sessions/${sessionId}/feedback`,
      headers: bearer(),
    })
    expect(listed.statusCode).toBe(200)
    expect(listed.json().feedback).toHaveLength(1)

    const history = await app.inject({
      method: 'GET',
      url: `/openbot/chat/sessions/${sessionId}/messages`,
      headers: bearer(),
    })
    expect(history.statusCode).toBe(200)
    expect(history.json().messages).toEqual([])
  })
})
